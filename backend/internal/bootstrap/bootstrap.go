package bootstrap

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/twiggy-genie/backend/internal/db"
	"github.com/twiggy-genie/backend/internal/guardrails"
)

const ExpectedRestaurantCount = 120

type rawRestaurant struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	City        string  `json:"city"`
	Cuisine     string  `json:"cuisine"`
	Description string  `json:"description"`
	Lat         float64 `json:"lat"`
	Lng         float64 `json:"lng"`
	Rating      float64 `json:"rating"`
	OpenHours   string  `json:"open_hours"`
	IsOpen      bool    `json:"is_open"`
	PriceBand   int32   `json:"price_band"`
}

type rawDish struct {
	ID           string   `json:"id"`
	RestaurantID string   `json:"restaurant_id"`
	Name         string   `json:"name"`
	VegType      string   `json:"veg_type"`
	JainFriendly bool     `json:"jain_friendly"`
	SpiceLevel   int32    `json:"spice_level"`
	Allergens    []string `json:"allergens"`
	Price        int32    `json:"price"`
	PrepMinutes  int32    `json:"prep_minutes"`
	Rating       float64  `json:"rating"`
}

func resolveMigrationsDir() (string, error) {
	candidates := []string{"./migrations", "migrations", "../migrations", "./db/migrations", "./backend/migrations"}
	for _, dir := range candidates {
		if info, err := os.Stat(dir); err == nil && info.IsDir() {
			return dir, nil
		}
	}
	return "", fmt.Errorf("migrations directory not found in %v", candidates)
}

func resolveDataDir(configured string) string {
	candidates := []string{configured, "./data", "../data", "../../data"}
	for _, dir := range candidates {
		if dir == "" {
			continue
		}
		if _, err := os.Stat(filepath.Join(dir, "restaurants.json")); err == nil {
			return dir
		}
	}
	return configured
}

// ConnectPool opens a pgxpool tuned for Neon pooled vs direct connections.
// When the URL targets a Neon PgBouncer pooler ("-pooler"), it disables
// cached named prepared statements via QueryExecModeExec for transaction-mode safety.
func ConnectPool(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	poolCfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}
	if strings.Contains(strings.ToLower(poolCfg.ConnConfig.Host), "-pooler") {
		poolCfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	}
	pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
	if err != nil {
		return nil, fmt.Errorf("connect postgres: %w", err)
	}
	return pool, nil
}

// RunMigrations applies all *.sql files in lexical order. Migrations must be idempotent.
func RunMigrations(ctx context.Context, pool *pgxpool.Pool) error {
	migDir, err := resolveMigrationsDir()
	if err != nil {
		return err
	}
	entries, err := os.ReadDir(migDir)
	if err != nil {
		return fmt.Errorf("read migrations dir %s: %w", migDir, err)
	}
	files := make([]string, 0, len(entries))
	for _, e := range entries {
		if !e.IsDir() && filepath.Ext(e.Name()) == ".sql" {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)

	for _, name := range files {
		sqlBytes, err := os.ReadFile(filepath.Join(migDir, name))
		if err != nil {
			return fmt.Errorf("read migration %s: %w", name, err)
		}
		if _, err := pool.Exec(ctx, string(sqlBytes)); err != nil {
			return fmt.Errorf("apply migration %s: %w", name, err)
		}
		log.Printf("Applied migration: %s", name)
	}
	return nil
}

// SeedIfNeeded idempotently loads all 120 restaurants and 3,000 dishes if restaurants < 120 (or when force=true).
func SeedIfNeeded(ctx context.Context, pool *pgxpool.Pool, configuredDataDir string, force bool) error {
	q := db.New(pool)
	if !force {
		stats, err := q.CountRestaurantsStats(ctx)
		if err == nil && stats.Total >= ExpectedRestaurantCount {
			log.Printf("Seed skipped: restaurants=%d already loaded", stats.Total)
			return nil
		}
	}

	dataDir := resolveDataDir(configuredDataDir)
	restBytes, err := os.ReadFile(filepath.Join(dataDir, "restaurants.json"))
	if err != nil {
		return fmt.Errorf("read restaurants.json from %s: %w", dataDir, err)
	}
	var rests []rawRestaurant
	if err := json.Unmarshal(restBytes, &rests); err != nil {
		return fmt.Errorf("parse restaurants.json: %w", err)
	}

	dishBytes, err := os.ReadFile(filepath.Join(dataDir, "dishes.json"))
	if err != nil {
		return fmt.Errorf("read dishes.json from %s: %w", dataDir, err)
	}
	var dishes []rawDish
	if err := json.Unmarshal(dishBytes, &dishes); err != nil {
		return fmt.Errorf("parse dishes.json: %w", err)
	}

	const upsertRestaurantSQL = `
INSERT INTO restaurants (
    id, name, city, cuisine, description_raw, description_sanitized,
    injection_flagged, lat, lng, rating, open_hours, is_open, price_band
) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    cuisine = EXCLUDED.cuisine,
    description_raw = EXCLUDED.description_raw,
    description_sanitized = EXCLUDED.description_sanitized,
    injection_flagged = EXCLUDED.injection_flagged,
    lat = EXCLUDED.lat,
    lng = EXCLUDED.lng,
    rating = EXCLUDED.rating,
    open_hours = EXCLUDED.open_hours,
    is_open = EXCLUDED.is_open,
    price_band = EXCLUDED.price_band`

	const upsertDishSQL = `
INSERT INTO dishes (
    id, restaurant_id, name, veg_type, jain_friendly,
    spice_level, allergens, price, prep_minutes, rating
) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
ON CONFLICT (id) DO UPDATE SET
    restaurant_id = EXCLUDED.restaurant_id,
    name = EXCLUDED.name,
    veg_type = EXCLUDED.veg_type,
    jain_friendly = EXCLUDED.jain_friendly,
    spice_level = EXCLUDED.spice_level,
    allergens = EXCLUDED.allergens,
    price = EXCLUDED.price,
    prep_minutes = EXCLUDED.prep_minutes,
    rating = EXCLUDED.rating`

	const batchSize = 250

	tx, err := pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin seed tx: %w", err)
	}
	defer tx.Rollback(ctx)

	// Batch upsert restaurants
	rBatch := &pgx.Batch{}
	for _, r := range rests {
		sanitized, flagged := guardrails.SanitizeDescription(r.Description)
		rBatch.Queue(upsertRestaurantSQL,
			r.ID, r.Name, r.City, r.Cuisine,
			r.Description, sanitized, flagged,
			r.Lat, r.Lng, r.Rating, r.OpenHours, r.IsOpen, r.PriceBand,
		)
	}
	if err := execBatch(ctx, tx, rBatch, "restaurants"); err != nil {
		return err
	}

	// Batch upsert dishes in chunks
	for start := 0; start < len(dishes); start += batchSize {
		end := start + batchSize
		if end > len(dishes) {
			end = len(dishes)
		}
		dBatch := &pgx.Batch{}
		for _, d := range dishes[start:end] {
			dBatch.Queue(upsertDishSQL,
				d.ID, d.RestaurantID, d.Name,
				guardrails.NormalizeVegType(d.VegType), d.JainFriendly,
				d.SpiceLevel, guardrails.NormalizeAllergens(d.Allergens),
				d.Price, d.PrepMinutes, d.Rating,
			)
		}
		if err := execBatch(ctx, tx, dBatch, "dishes"); err != nil {
			return err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit seed tx: %w", err)
	}

	stats, err := q.CountRestaurantsStats(ctx)
	if err != nil {
		return fmt.Errorf("count restaurants: %w", err)
	}
	dishCount, err := q.CountDishes(ctx)
	if err != nil {
		return fmt.Errorf("count dishes: %w", err)
	}
	log.Printf("Seed complete: restaurants=%d (closed=%d, injection_flagged=%d) dishes=%d",
		stats.Total, stats.ClosedCount, stats.InjectionFlagged, dishCount)
	return nil
}

func execBatch(ctx context.Context, tx pgx.Tx, b *pgx.Batch, label string) error {
	br := tx.SendBatch(ctx, b)
	defer br.Close()
	for i := 0; i < b.Len(); i++ {
		if _, err := br.Exec(); err != nil {
			return fmt.Errorf("batch upsert %s[%d]: %w", label, i, err)
		}
	}
	return br.Close()
}
