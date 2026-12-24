package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/twiggy-genie/backend/internal/config"
	"github.com/twiggy-genie/backend/internal/db"
	"github.com/twiggy-genie/backend/internal/guardrails"
)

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

func resolveDataDir(configured string) string {
	candidates := []string{configured, "../data", "./data", "../../data"}
	for _, dir := range candidates {
		if _, err := os.Stat(filepath.Join(dir, "restaurants.json")); err == nil {
			return dir
		}
	}
	return configured
}

func main() {
	cfg := config.Load()
	dataDir := resolveDataDir(cfg.DataDir)
	ctx := context.Background()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("connect db: %v", err)
	}
	defer pool.Close()

	q := db.New(pool)

	// Load restaurants
	restBytes, err := os.ReadFile(filepath.Join(dataDir, "restaurants.json"))
	if err != nil {
		log.Fatalf("read restaurants.json from %s: %v", dataDir, err)
	}
	var rests []rawRestaurant
	if err := json.Unmarshal(restBytes, &rests); err != nil {
		log.Fatalf("parse restaurants.json: %v", err)
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		log.Fatalf("begin tx: %v", err)
	}
	defer tx.Rollback(ctx)
	qtx := q.WithTx(tx)

	flaggedCount := 0
	closedCount := 0
	for _, r := range rests {
		sanitized, flagged := guardrails.SanitizeDescription(r.Description)
		if flagged {
			flaggedCount++
		}
		if !r.IsOpen {
			closedCount++
		}
		if err := qtx.UpsertRestaurant(ctx, db.UpsertRestaurantParams{
			ID:                   r.ID,
			Name:                 r.Name,
			City:                 r.City,
			Cuisine:              r.Cuisine,
			DescriptionRaw:       r.Description,
			DescriptionSanitized: sanitized,
			InjectionFlagged:     flagged,
			Lat:                  r.Lat,
			Lng:                  r.Lng,
			Rating:               r.Rating,
			OpenHours:            r.OpenHours,
			IsOpen:               r.IsOpen,
			PriceBand:            r.PriceBand,
		}); err != nil {
			log.Fatalf("upsert restaurant %s: %v", r.ID, err)
		}
	}

	// Load dishes
	dishBytes, err := os.ReadFile(filepath.Join(dataDir, "dishes.json"))
	if err != nil {
		log.Fatalf("read dishes.json from %s: %v", dataDir, err)
	}
	var dishes []rawDish
	if err := json.Unmarshal(dishBytes, &dishes); err != nil {
		log.Fatalf("parse dishes.json: %v", err)
	}

	for _, d := range dishes {
		normAllergens := guardrails.NormalizeAllergens(d.Allergens)
		if err := qtx.UpsertDish(ctx, db.UpsertDishParams{
			ID:           d.ID,
			RestaurantID: d.RestaurantID,
			Name:         d.Name,
			VegType:      guardrails.NormalizeVegType(d.VegType),
			JainFriendly: d.JainFriendly,
			SpiceLevel:   d.SpiceLevel,
			Allergens:    normAllergens,
			Price:        d.Price,
			PrepMinutes:  d.PrepMinutes,
			Rating:       d.Rating,
		}); err != nil {
			log.Fatalf("upsert dish %s: %v", d.ID, err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		log.Fatalf("commit seed tx: %v", err)
	}

	stats, err := q.CountRestaurantsStats(ctx)
	if err != nil {
		log.Fatalf("count restaurants: %v", err)
	}
	dishCount, err := q.CountDishes(ctx)
	if err != nil {
		log.Fatalf("count dishes: %v", err)
	}

	fmt.Printf("Seed complete: restaurants=%d (closed=%d, injection_flagged=%d) dishes=%d\n",
		stats.Total, stats.ClosedCount, stats.InjectionFlagged, dishCount)
	_ = flaggedCount
	_ = closedCount
}
