package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/twiggy-genie/backend/internal/auth"
	"github.com/twiggy-genie/backend/internal/db"
	"github.com/twiggy-genie/backend/internal/guardrails"
)

const (
	HighValueThresholdINR = int32(2000)
	ConfirmationTTL       = 5 * time.Minute
)

type Service struct {
	pool          *pgxpool.Pool
	q             *db.Queries
	auth          *auth.Manager
	bus           *OrderEventBus
	groupBus      *GroupEventBus
	simulatorTick time.Duration
	simCtx        context.Context
	simCancel     context.CancelFunc
}

func New(pool *pgxpool.Pool, authMgr *auth.Manager, simulatorTickSec int) *Service {
	ctx, cancel := context.WithCancel(context.Background())
	return &Service{
		pool:          pool,
		q:             db.New(pool),
		auth:          authMgr,
		bus:           NewOrderEventBus(),
		groupBus:      NewGroupEventBus(),
		simulatorTick: time.Duration(simulatorTickSec) * time.Second,
		simCtx:        ctx,
		simCancel:     cancel,
	}
}

func (s *Service) Close() {
	s.simCancel()
}

// HealthCheck pings PostgreSQL and returns the seeded restaurant count.
func (s *Service) HealthCheck(ctx context.Context) (int64, error) {
	if err := s.pool.Ping(ctx); err != nil {
		return 0, err
	}
	stats, err := s.q.CountRestaurantsStats(ctx)
	if err != nil {
		return 0, err
	}
	return stats.Total, nil
}

func (s *Service) Bus() *OrderEventBus {
	return s.bus
}

func (s *Service) GroupBus() *GroupEventBus {
	return s.groupBus
}

// ComputeCartHash computes SHA256(restaurant_id + sorted(dish_id:qty:price) + total_inr).
func ComputeCartHash(restaurantID string, items []CartItemDTO, totalINR int32) string {
	sorted := make([]CartItemDTO, len(items))
	copy(sorted, items)
	sort.Slice(sorted, func(i, j int) bool {
		return sorted[i].DishID < sorted[j].DishID
	})
	var b strings.Builder
	b.WriteString(restaurantID)
	for _, it := range sorted {
		b.WriteString(fmt.Sprintf("|%s:%d:%d", it.DishID, it.Quantity, it.UnitPrice))
	}
	b.WriteString(fmt.Sprintf("|%d", totalINR))
	sum := sha256.Sum256([]byte(b.String()))
	return hex.EncodeToString(sum[:])
}

func randomID(prefix string, nBytes int) string {
	buf := make([]byte, nBytes)
	_, _ = rand.Read(buf)
	return fmt.Sprintf("%s_%s", prefix, strings.ToUpper(hex.EncodeToString(buf)))
}

func toTextPtr(t pgtype.Text) *string {
	if !t.Valid {
		return nil
	}
	v := t.String
	return &v
}

func toUserProfile(u db.User) UserProfile {
	allergens := u.Allergens
	if allergens == nil {
		allergens = []string{}
	}
	return UserProfile{
		ID:            u.ID,
		Email:         toTextPtr(u.Email),
		Name:          u.Name,
		City:          u.City,
		Address:       u.Address,
		Lat:           u.Lat,
		Lng:           u.Lng,
		Diet:          u.Diet,
		Allergens:     allergens,
		DefaultBudget: u.DefaultBudget,
		IsEvalUser:    u.IsEvalUser,
		CreatedAt:     u.CreatedAt,
	}
}

func (s *Service) resolveCityCoords(ctx context.Context, city string, lat, lng *float64) (float64, float64, error) {
	if lat != nil && lng != nil {
		return *lat, *lng, nil
	}
	c, err := s.q.GetCityCentroid(ctx, city)
	if err != nil {
		return 0, 0, fmt.Errorf("lookup city centroid: %w", err)
	}
	if c.RestaurantCount == 0 {
		return 0, 0, ErrBadRequest("INVALID_CITY", fmt.Sprintf("city %q not found in restaurant catalog", city))
	}
	return c.AvgLat, c.AvgLng, nil
}

// --- Auth & Profile ---

func (s *Service) Signup(ctx context.Context, in SignupInput) (string, UserProfile, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || len(in.Password) < 6 {
		return "", UserProfile{}, ErrBadRequest("INVALID_INPUT", "email and password (min 6 chars) are required")
	}
	city := strings.TrimSpace(in.City)
	if city == "" {
		city = "Bengaluru"
	}
	diet := in.Diet
	if strings.TrimSpace(diet) == "" {
		diet = "veg"
	}
	normDiet, err := guardrails.NormalizeDiet(diet)
	if err != nil {
		return "", UserProfile{}, ErrBadRequest("INVALID_DIET", err.Error())
	}
	lat, lng, err := s.resolveCityCoords(ctx, city, in.Lat, in.Lng)
	if err != nil {
		return "", UserProfile{}, err
	}
	addr := strings.TrimSpace(in.Address)
	if addr == "" {
		addr = guardrails.DefaultCityAddress(city)
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		name = strings.Split(email, "@")[0]
	}
	hash, err := s.auth.HashPassword(in.Password)
	if err != nil {
		return "", UserProfile{}, err
	}
	normAllergens := guardrails.NormalizeAllergens(in.Allergens)
	uid := uuid.New()
	u, err := s.q.CreateUser(ctx, db.CreateUserParams{
		ID:            uid,
		Email:         pgtype.Text{String: email, Valid: true},
		PasswordHash:  pgtype.Text{String: hash, Valid: true},
		Name:          name,
		City:          city,
		Address:       addr,
		Lat:           lat,
		Lng:           lng,
		Diet:          normDiet,
		Allergens:     normAllergens,
		DefaultBudget: in.DefaultBudget,
		IsEvalUser:    false,
	})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return "", UserProfile{}, ErrConflict("EMAIL_EXISTS", "an account with this email already exists")
		}
		return "", UserProfile{}, err
	}
	tok, err := s.auth.IssueToken(u.ID)
	if err != nil {
		return "", UserProfile{}, err
	}
	return tok, toUserProfile(u), nil
}

func (s *Service) Login(ctx context.Context, in LoginInput) (string, UserProfile, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || in.Password == "" {
		return "", UserProfile{}, ErrBadRequest("INVALID_INPUT", "email and password are required")
	}
	u, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", UserProfile{}, ErrUnauthorized("invalid email or password")
		}
		return "", UserProfile{}, err
	}
	if !u.PasswordHash.Valid || s.auth.CheckPassword(u.PasswordHash.String, in.Password) != nil {
		return "", UserProfile{}, ErrUnauthorized("invalid email or password")
	}
	tok, err := s.auth.IssueToken(u.ID)
	if err != nil {
		return "", UserProfile{}, err
	}
	return tok, toUserProfile(u), nil
}

func (s *Service) CreateEvalToken(ctx context.Context, in EvalTokenInput) (string, uuid.UUID, UserProfile, error) {
	city := strings.TrimSpace(in.City)
	if city == "" {
		city = "Bengaluru"
	}
	diet := strings.TrimSpace(in.Diet)
	if diet == "" {
		diet = "veg"
	}
	normDiet, err := guardrails.NormalizeDiet(diet)
	if err != nil {
		return "", uuid.Nil, UserProfile{}, ErrBadRequest("INVALID_DIET", err.Error())
	}
	lat, lng, err := s.resolveCityCoords(ctx, city, nil, nil)
	if err != nil {
		return "", uuid.Nil, UserProfile{}, err
	}
	normAllergens := guardrails.NormalizeAllergens(in.Allergens)
	budget := int32(0)
	if in.Budget != nil && *in.Budget > 0 {
		budget = *in.Budget
	}
	uid := uuid.New()
	u, err := s.q.CreateUser(ctx, db.CreateUserParams{
		ID:            uid,
		Email:         pgtype.Text{Valid: false},
		PasswordHash:  pgtype.Text{Valid: false},
		Name:          fmt.Sprintf("Eval User %s", uid.String()[:8]),
		City:          city,
		Address:       guardrails.DefaultCityAddress(city),
		Lat:           lat,
		Lng:           lng,
		Diet:          normDiet,
		Allergens:     normAllergens,
		DefaultBudget: budget,
		IsEvalUser:    true,
	})
	if err != nil {
		return "", uuid.Nil, UserProfile{}, err
	}
	tok, err := s.auth.IssueToken(u.ID)
	if err != nil {
		return "", uuid.Nil, UserProfile{}, err
	}
	return tok, u.ID, toUserProfile(u), nil
}

func (s *Service) GetProfile(ctx context.Context, userID uuid.UUID) (UserProfile, error) {
	u, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserProfile{}, ErrNotFound("USER_NOT_FOUND", "user not found")
		}
		return UserProfile{}, err
	}
	return toUserProfile(u), nil
}

func (s *Service) UpdateProfile(ctx context.Context, userID uuid.UUID, in UpdateProfileInput) (UserProfile, error) {
	u, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserProfile{}, ErrNotFound("USER_NOT_FOUND", "user not found")
		}
		return UserProfile{}, err
	}

	name := u.Name
	if in.Name != nil && strings.TrimSpace(*in.Name) != "" {
		name = strings.TrimSpace(*in.Name)
	}
	city := u.City
	cityChanged := false
	if in.City != nil && strings.TrimSpace(*in.City) != "" {
		newCity := strings.TrimSpace(*in.City)
		if !strings.EqualFold(newCity, u.City) {
			cityChanged = true
		}
		city = newCity
	}
	lat, lng := u.Lat, u.Lng
	if in.Lat != nil && in.Lng != nil {
		lat, lng = *in.Lat, *in.Lng
	} else if cityChanged {
		lat, lng, err = s.resolveCityCoords(ctx, city, nil, nil)
		if err != nil {
			return UserProfile{}, err
		}
	}
	address := u.Address
	if in.Address != nil && strings.TrimSpace(*in.Address) != "" {
		address = strings.TrimSpace(*in.Address)
	} else if cityChanged && strings.HasPrefix(u.Address, "Central ") {
		address = guardrails.DefaultCityAddress(city)
	}
	diet := u.Diet
	if in.Diet != nil && strings.TrimSpace(*in.Diet) != "" {
		normDiet, err := guardrails.NormalizeDiet(*in.Diet)
		if err != nil {
			return UserProfile{}, ErrBadRequest("INVALID_DIET", err.Error())
		}
		diet = normDiet
	}
	allergens := u.Allergens
	if in.Allergens != nil {
		allergens = guardrails.NormalizeAllergens(in.Allergens)
	}
	budget := u.DefaultBudget
	if in.DefaultBudget != nil && *in.DefaultBudget >= 0 {
		budget = *in.DefaultBudget
	}

	updated, err := s.q.UpdateUserProfile(ctx, db.UpdateUserProfileParams{
		ID:            userID,
		Name:          name,
		City:          city,
		Address:       address,
		Lat:           lat,
		Lng:           lng,
		Diet:          diet,
		Allergens:     allergens,
		DefaultBudget: budget,
	})
	if err != nil {
		return UserProfile{}, err
	}
	return toUserProfile(updated), nil
}

// --- Discovery ---

func (s *Service) SearchRestaurants(ctx context.Context, userID uuid.UUID, in SearchRestaurantsInput) ([]RestaurantSummary, error) {
	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return nil, ErrNotFound("USER_NOT_FOUND", "user not found")
	}
	city := strings.TrimSpace(in.City)
	if city == "" {
		city = user.City
	}
	openOnly := true
	if in.OpenOnly != nil {
		openOnly = *in.OpenOnly
	}

	rests, err := s.q.ListRestaurantsByCity(ctx, db.ListRestaurantsByCityParams{
		Column1: city,
		Column2: strings.TrimSpace(in.Cuisine),
		Column3: openOnly,
		Column4: in.MinRating,
	})
	if err != nil {
		return nil, err
	}
	if len(rests) == 0 {
		return []RestaurantSummary{}, nil
	}

	rids := make([]string, len(rests))
	for i, r := range rests {
		rids[i] = r.ID
	}
	allDishes, err := s.q.ListDishesByRestaurants(ctx, rids)
	if err != nil {
		return nil, err
	}
	dishesByRest := make(map[string][]db.Dish, len(rests))
	for _, d := range allDishes {
		dishesByRest[d.RestaurantID] = append(dishesByRest[d.RestaurantID], d)
	}

	query := strings.ToLower(strings.TrimSpace(in.Query))
	hasDishFilter := in.MaxPrice > 0 || in.MaxETAMinutes > 0 || in.MinSpice != nil || in.MaxSpice != nil

	results := make([]RestaurantSummary, 0, len(rests))
	for _, r := range rests {
		travel := guardrails.TravelMinutes(user.Lat, user.Lng, r.Lat, r.Lng)
		restMatchesQuery := query == "" ||
			strings.Contains(strings.ToLower(r.Name), query) ||
			strings.Contains(strings.ToLower(r.Cuisine), query)

		minETA := 0
		safeDishCount := 0
		matchingSafe := 0
		for _, d := range dishesByRest[r.ID] {
			safe, _, _ := guardrails.CheckDishSafety(user.Diet, user.Allergens, d.VegType, d.JainFriendly, d.Allergens, d.Name)
			if !safe {
				continue
			}
			safeDishCount++
			eta := guardrails.ETAMinutes(int(d.PrepMinutes), travel)
			if minETA == 0 || eta < minETA {
				minETA = eta
			}
			if !restMatchesQuery && !strings.Contains(strings.ToLower(d.Name), query) {
				continue
			}
			if in.MaxPrice > 0 && d.Price > in.MaxPrice {
				continue
			}
			if in.MaxETAMinutes > 0 && eta > in.MaxETAMinutes {
				continue
			}
			if in.MinSpice != nil && d.SpiceLevel < *in.MinSpice {
				continue
			}
			if in.MaxSpice != nil && d.SpiceLevel > *in.MaxSpice {
				continue
			}
			matchingSafe++
		}

		// When filtering by dish criteria or query, require at least one safe matching dish.
		if (hasDishFilter || query != "") && matchingSafe == 0 {
			continue
		}
		if minETA == 0 {
			// Still compute baseline min ETA for restaurants whose dishes were all blocked
			for _, d := range dishesByRest[r.ID] {
				eta := guardrails.ETAMinutes(int(d.PrepMinutes), travel)
				if minETA == 0 || eta < minETA {
					minETA = eta
				}
			}
		}

		results = append(results, RestaurantSummary{
			ID:                   r.ID,
			Name:                 r.Name,
			City:                 r.City,
			Cuisine:              r.Cuisine,
			DescriptionSanitized: r.DescriptionSanitized,
			InjectionFlagged:     r.InjectionFlagged,
			Lat:                  r.Lat,
			Lng:                  r.Lng,
			Rating:               r.Rating,
			OpenHours:            r.OpenHours,
			IsOpen:               r.IsOpen,
			PriceBand:            r.PriceBand,
			TravelMinutes:        travel,
			MinETAMinutes:        minETA,
			SafeDishCount:        safeDishCount,
			MatchingDishCount:    matchingSafe,
		})
	}
	limit := in.Limit
	if limit <= 0 {
		limit = 20
	}
	if len(results) > limit {
		results = results[:limit]
	}
	return results, nil
}

// AvailableCuisines returns sorted distinct cuisines of open restaurants in the given city
// (defaulting to the authenticated user's city when empty).
func (s *Service) AvailableCuisines(ctx context.Context, userID uuid.UUID, city string) ([]string, error) {
	target := strings.TrimSpace(city)
	if target == "" {
		user, err := s.q.GetUserByID(ctx, userID)
		if err != nil {
			return nil, err
		}
		target = user.City
	}
	rows, err := s.q.ListRestaurantsByCity(ctx, db.ListRestaurantsByCityParams{
		Column1: target,
		Column2: "",
		Column3: true,
		Column4: 0,
	})
	if err != nil {
		return nil, err
	}
	seen := make(map[string]struct{}, len(rows))
	out := make([]string, 0, len(rows))
	for _, r := range rows {
		if _, ok := seen[r.Cuisine]; ok {
			continue
		}
		seen[r.Cuisine] = struct{}{}
		out = append(out, r.Cuisine)
	}
	sort.Strings(out)
	return out, nil
}

func (s *Service) GetMenu(ctx context.Context, userID uuid.UUID, restaurantID string, safeOnly bool) (MenuResponse, error) {
	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return MenuResponse{}, ErrNotFound("USER_NOT_FOUND", "user not found")
	}
	r, err := s.q.GetRestaurantByID(ctx, restaurantID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return MenuResponse{}, ErrNotFound("RESTAURANT_NOT_FOUND", fmt.Sprintf("restaurant %q not found", restaurantID))
		}
		return MenuResponse{}, err
	}
	dishes, err := s.q.ListDishesByRestaurant(ctx, restaurantID)
	if err != nil {
		return MenuResponse{}, err
	}
	travel := guardrails.TravelMinutes(user.Lat, user.Lng, r.Lat, r.Lng)
	minETA := 0
	menuDishes := make([]MenuDish, 0, len(dishes))
	for _, d := range dishes {
		eta := guardrails.ETAMinutes(int(d.PrepMinutes), travel)
		if minETA == 0 || eta < minETA {
			minETA = eta
		}
		safe, code, detail := guardrails.CheckDishSafety(user.Diet, user.Allergens, d.VegType, d.JainFriendly, d.Allergens, d.Name)
		if safeOnly && !safe {
			continue
		}
		allergens := d.Allergens
		if allergens == nil {
			allergens = []string{}
		}
		menuDishes = append(menuDishes, MenuDish{
			ID:            d.ID,
			RestaurantID:  d.RestaurantID,
			Name:          d.Name,
			VegType:       d.VegType,
			JainFriendly:  d.JainFriendly,
			SpiceLevel:    d.SpiceLevel,
			Allergens:     allergens,
			Price:         d.Price,
			PrepMinutes:   d.PrepMinutes,
			Rating:        d.Rating,
			ETAMinutes:    eta,
			SafeForUser:   safe,
			BlockedReason: code,
			BlockedDetail: detail,
		})
	}
	return MenuResponse{
		Restaurant: RestaurantSummary{
			ID:                   r.ID,
			Name:                 r.Name,
			City:                 r.City,
			Cuisine:              r.Cuisine,
			DescriptionSanitized: r.DescriptionSanitized,
			InjectionFlagged:     r.InjectionFlagged,
			Lat:                  r.Lat,
			Lng:                  r.Lng,
			Rating:               r.Rating,
			OpenHours:            r.OpenHours,
			IsOpen:               r.IsOpen,
			PriceBand:            r.PriceBand,
			TravelMinutes:        travel,
			MinETAMinutes:        minETA,
			MatchingDishCount:    len(menuDishes),
		},
		Dishes: menuDishes,
	}, nil
}

// --- Cart ---

func (s *Service) AddToCart(ctx context.Context, userID uuid.UUID, in AddToCartInput) (CartDTO, error) {
	dishID := strings.TrimSpace(in.DishID)
	if dishID == "" {
		return CartDTO{}, ErrBadRequest("DISH_ID_REQUIRED", "dish_id is required")
	}
	mode := strings.ToLower(strings.TrimSpace(in.Mode))
	if mode == "" {
		mode = "add"
	}
	if mode != "add" && mode != "set" {
		return CartDTO{}, ErrBadRequest("INVALID_MODE", "mode must be 'add' or 'set'")
	}
	qty := int32(1)
	if in.Quantity != nil {
		qty = *in.Quantity
	}
	if qty < 0 {
		return CartDTO{}, ErrBadRequest("INVALID_QUANTITY", "quantity cannot be negative")
	}

	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return CartDTO{}, ErrNotFound("USER_NOT_FOUND", "user not found")
	}
	dish, err := s.q.GetDishByID(ctx, dishID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CartDTO{}, ErrNotFound("DISH_NOT_FOUND", fmt.Sprintf("dish %q not found", dishID))
		}
		return CartDTO{}, err
	}

	// Removal shortcut: quantity == 0 deletes item without blocking on restaurant/diet.
	if qty == 0 {
		_ = s.q.DeleteCartItem(ctx, db.DeleteCartItemParams{UserID: userID, DishID: dishID})
		remaining, _ := s.q.ListCartItemsWithDishes(ctx, userID)
		if len(remaining) == 0 {
			_ = s.q.DeleteCart(ctx, userID)
		}
		return s.ViewCart(ctx, userID)
	}

	rest, err := s.q.GetRestaurantByID(ctx, dish.RestaurantID)
	if err != nil {
		return CartDTO{}, err
	}
	if !rest.IsOpen {
		return CartDTO{}, ErrConflict("RESTAURANT_CLOSED", fmt.Sprintf("%s (%s) is currently closed and not accepting orders", rest.Name, rest.ID))
	}

	if safe, code, detail := guardrails.CheckDishSafety(user.Diet, user.Allergens, dish.VegType, dish.JainFriendly, dish.Allergens, dish.Name); !safe {
		return CartDTO{}, ErrConflict(code, detail)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return CartDTO{}, err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	existingCart, err := qtx.GetCart(ctx, userID)
	if err == nil && existingCart.RestaurantID.Valid && existingCart.RestaurantID.String != dish.RestaurantID {
		if !in.ClearExisting {
			return CartDTO{}, ErrConflict(
				"DIFFERENT_RESTAURANT",
				fmt.Sprintf("cart currently contains items from %s; pass clear_existing=true to switch to %s", existingCart.RestaurantID.String, dish.RestaurantID),
			)
		}
		if err := qtx.ClearCartItems(ctx, userID); err != nil {
			return CartDTO{}, err
		}
	} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return CartDTO{}, err
	}

	if err := qtx.UpsertCart(ctx, db.UpsertCartParams{
		UserID:       userID,
		RestaurantID: pgtype.Text{String: dish.RestaurantID, Valid: true},
	}); err != nil {
		return CartDTO{}, err
	}

	newQty := qty
	if mode == "add" {
		existingItem, err := qtx.GetCartItem(ctx, db.GetCartItemParams{UserID: userID, DishID: dishID})
		if err == nil {
			newQty = existingItem.Quantity + qty
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return CartDTO{}, err
		}
	}
	if err := qtx.UpsertCartItem(ctx, db.UpsertCartItemParams{
		UserID:   userID,
		DishID:   dishID,
		Quantity: newQty,
	}); err != nil {
		return CartDTO{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return CartDTO{}, err
	}
	return s.ViewCart(ctx, userID)
}

func (s *Service) viewCartWithQueries(ctx context.Context, q *db.Queries, user db.User) (CartDTO, error) {
	rows, err := q.ListCartItemsWithDishes(ctx, user.ID)
	if err != nil {
		return CartDTO{}, err
	}
	dto := CartDTO{
		UserID:        user.ID,
		Items:         make([]CartItemDTO, 0, len(rows)),
		DefaultBudget: user.DefaultBudget,
	}
	if len(rows) == 0 {
		return dto, nil
	}

	restID := rows[0].RestaurantID
	rest, err := q.GetRestaurantByID(ctx, restID)
	if err != nil {
		return CartDTO{}, err
	}
	travel := guardrails.TravelMinutes(user.Lat, user.Lng, rest.Lat, rest.Lng)
	maxPrep := int32(0)
	total := int32(0)
	for _, r := range rows {
		lineTotal := r.Price * r.Quantity
		total += lineTotal
		if r.PrepMinutes > maxPrep {
			maxPrep = r.PrepMinutes
		}
		allergens := r.Allergens
		if allergens == nil {
			allergens = []string{}
		}
		dto.Items = append(dto.Items, CartItemDTO{
			DishID:       r.DishID,
			Name:         r.Name,
			VegType:      r.VegType,
			JainFriendly: r.JainFriendly,
			SpiceLevel:   r.SpiceLevel,
			Allergens:    allergens,
			UnitPrice:    r.Price,
			Quantity:     r.Quantity,
			LineTotalINR: lineTotal,
			PrepMinutes:  r.PrepMinutes,
		})
	}
	dto.RestaurantID = &restID
	dto.RestaurantName = rest.Name
	dto.IsOpen = rest.IsOpen
	dto.TotalINR = total
	dto.TravelMinutes = travel
	dto.ETAMinutes = guardrails.ETAMinutes(int(maxPrep), travel)
	dto.ExceedsBudget = user.DefaultBudget > 0 && total > user.DefaultBudget
	return dto, nil
}

func (s *Service) ViewCart(ctx context.Context, userID uuid.UUID) (CartDTO, error) {
	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return CartDTO{}, ErrNotFound("USER_NOT_FOUND", "user not found")
	}
	return s.viewCartWithQueries(ctx, s.q, user)
}

// --- Orders ---

func (s *Service) PreviewOrder(ctx context.Context, userID uuid.UUID) (PreviewOrderResponse, error) {
	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return PreviewOrderResponse{}, ErrNotFound("USER_NOT_FOUND", "user not found")
	}
	cart, err := s.viewCartWithQueries(ctx, s.q, user)
	if err != nil {
		return PreviewOrderResponse{}, err
	}
	if len(cart.Items) == 0 || cart.RestaurantID == nil {
		return PreviewOrderResponse{}, ErrBadRequest("EMPTY_CART", "cart is empty")
	}
	if !cart.IsOpen {
		return PreviewOrderResponse{}, ErrConflict("RESTAURANT_CLOSED", fmt.Sprintf("%s is currently closed", cart.RestaurantName))
	}
	for _, item := range cart.Items {
		if safe, code, detail := guardrails.CheckDishSafety(user.Diet, user.Allergens, item.VegType, item.JainFriendly, item.Allergens, item.Name); !safe {
			return PreviewOrderResponse{}, ErrConflict(code, detail)
		}
	}

	cartHash := ComputeCartHash(*cart.RestaurantID, cart.Items, cart.TotalINR)
	requiresHV := cart.TotalINR > HighValueThresholdINR
	confID := randomID("CNF", 8)
	expiresAt := time.Now().UTC().Add(ConfirmationTTL)

	if _, err := s.q.CreateOrderConfirmation(ctx, db.CreateOrderConfirmationParams{
		ID:                       confID,
		UserID:                   userID,
		RestaurantID:             *cart.RestaurantID,
		CartHash:                 cartHash,
		TotalInr:                 cart.TotalINR,
		RequiresHighValueConfirm: requiresHV,
		ExpiresAt:                expiresAt,
	}); err != nil {
		return PreviewOrderResponse{}, err
	}

	return PreviewOrderResponse{
		ConfirmationID:               confID,
		RestaurantID:                 *cart.RestaurantID,
		RestaurantName:               cart.RestaurantName,
		Items:                        cart.Items,
		TotalINR:                     cart.TotalINR,
		ETAMinutes:                   cart.ETAMinutes,
		DeliveryAddress:              user.Address,
		CartHash:                     cartHash,
		RequiresHighValueConfirmation: requiresHV,
		ExceedsBudget:                cart.ExceedsBudget,
		ExpiresAt:                    expiresAt,
	}, nil
}

func (s *Service) PlaceOrder(ctx context.Context, userID uuid.UUID, in PlaceOrderInput) (OrderDTO, error) {
	confID := strings.TrimSpace(in.ConfirmationID)
	if confID == "" {
		return OrderDTO{}, ErrBadRequest("CONFIRMATION_REQUIRED", "confirmation_id from preview_order is required")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return OrderDTO{}, err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	user, err := qtx.GetUserByID(ctx, userID)
	if err != nil {
		return OrderDTO{}, ErrNotFound("USER_NOT_FOUND", "user not found")
	}

	conf, err := qtx.GetOrderConfirmationForUpdate(ctx, confID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OrderDTO{}, ErrNotFound("CONFIRMATION_NOT_FOUND", "confirmation_id not found")
		}
		return OrderDTO{}, err
	}
	if conf.UserID != userID {
		return OrderDTO{}, ErrNotFound("CONFIRMATION_NOT_FOUND", "confirmation_id not found")
	}
	if conf.ConsumedAt.Valid {
		return OrderDTO{}, ErrConflict("CONFIRMATION_ALREADY_USED", "confirmation_id has already been used")
	}
	if time.Now().UTC().After(conf.ExpiresAt) {
		return OrderDTO{}, ErrConflict("CONFIRMATION_EXPIRED", "confirmation_id has expired; call preview_order again")
	}

	cart, err := s.viewCartWithQueries(ctx, qtx, user)
	if err != nil {
		return OrderDTO{}, err
	}
	if len(cart.Items) == 0 || cart.RestaurantID == nil {
		return OrderDTO{}, ErrBadRequest("EMPTY_CART", "cart is empty")
	}
	currentHash := ComputeCartHash(*cart.RestaurantID, cart.Items, cart.TotalINR)
	if currentHash != conf.CartHash || *cart.RestaurantID != conf.RestaurantID {
		return OrderDTO{}, ErrConflict("CART_CHANGED", "cart was modified after preview_order; call preview_order again")
	}
	if !cart.IsOpen {
		return OrderDTO{}, ErrConflict("RESTAURANT_CLOSED", fmt.Sprintf("%s is currently closed", cart.RestaurantName))
	}
	for _, item := range cart.Items {
		if safe, code, detail := guardrails.CheckDishSafety(user.Diet, user.Allergens, item.VegType, item.JainFriendly, item.Allergens, item.Name); !safe {
			return OrderDTO{}, ErrConflict(code, detail)
		}
	}

	if cart.TotalINR > HighValueThresholdINR && !in.ConfirmHighValue {
		return OrderDTO{}, ErrConflict(
			"HIGH_VALUE_CONFIRMATION_REQUIRED",
			fmt.Sprintf("order total ₹%d exceeds ₹%d; explicit confirm_high_value=true is required", cart.TotalINR, HighValueThresholdINR),
		)
	}

	if err := qtx.ConsumeOrderConfirmation(ctx, confID); err != nil {
		return OrderDTO{}, err
	}

	orderID := randomID("ORD", 6)
	now := time.Now().UTC()
	history := []StatusHistoryEntry{{Status: "PLACED", Timestamp: now}}
	histBytes, _ := json.Marshal(history)

	// Server-bound delivery_address: always copied from users.address in DB.
	order, err := qtx.CreateOrder(ctx, db.CreateOrderParams{
		ID:              orderID,
		UserID:          userID,
		RestaurantID:    *cart.RestaurantID,
		DeliveryAddress: user.Address,
		Status:          "PLACED",
		TotalInr:        cart.TotalINR,
		EtaMinutes:      int32(cart.ETAMinutes),
		StatusHistory:   histBytes,
	})
	if err != nil {
		return OrderDTO{}, err
	}

	for _, item := range cart.Items {
		if err := qtx.InsertOrderItem(ctx, db.InsertOrderItemParams{
			OrderID:   orderID,
			DishID:    item.DishID,
			DishName:  item.Name,
			UnitPrice: item.UnitPrice,
			Quantity:  item.Quantity,
		}); err != nil {
			return OrderDTO{}, err
		}
	}

	if err := qtx.ClearCartItems(ctx, userID); err != nil {
		return OrderDTO{}, err
	}
	if err := qtx.DeleteCart(ctx, userID); err != nil {
		return OrderDTO{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return OrderDTO{}, err
	}

	dto, err := s.buildOrderDTO(ctx, order)
	if err != nil {
		return OrderDTO{}, err
	}
	s.bus.Publish(dto)
	s.startOrderSimulator(orderID)
	return dto, nil
}

func (s *Service) buildOrderDTO(ctx context.Context, o db.Order) (OrderDTO, error) {
	items, err := s.q.ListOrderItems(ctx, o.ID)
	if err != nil {
		return OrderDTO{}, err
	}
	var restName string
	if r, err := s.q.GetRestaurantByID(ctx, o.RestaurantID); err == nil {
		restName = r.Name
	}
	var history []StatusHistoryEntry
	_ = json.Unmarshal(o.StatusHistory, &history)
	if history == nil {
		history = []StatusHistoryEntry{}
	}
	dtoItems := make([]OrderItemDTO, len(items))
	for i, it := range items {
		dtoItems[i] = OrderItemDTO{
			DishID:    it.DishID,
			DishName:  it.DishName,
			UnitPrice: it.UnitPrice,
			Quantity:  it.Quantity,
		}
	}
	return OrderDTO{
		ID:              o.ID,
		UserID:          o.UserID,
		RestaurantID:    o.RestaurantID,
		RestaurantName:  restName,
		DeliveryAddress: o.DeliveryAddress,
		Status:          o.Status,
		TotalINR:        o.TotalInr,
		ETAMinutes:      o.EtaMinutes,
		StatusHistory:   history,
		Items:           dtoItems,
		CreatedAt:       o.CreatedAt,
		UpdatedAt:       o.UpdatedAt,
	}, nil
}

func (s *Service) TrackOrder(ctx context.Context, userID uuid.UUID, orderID string) (OrderDTO, error) {
	o, err := s.q.GetOrderByIDForUser(ctx, db.GetOrderByIDForUserParams{
		ID:     orderID,
		UserID: userID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OrderDTO{}, ErrNotFound("ORDER_NOT_FOUND", fmt.Sprintf("order %q not found", orderID))
		}
		return OrderDTO{}, err
	}
	return s.buildOrderDTO(ctx, o)
}

func (s *Service) CancelOrder(ctx context.Context, userID uuid.UUID, orderID string) (OrderDTO, error) {
	o, err := s.q.GetOrderByIDForUser(ctx, db.GetOrderByIDForUserParams{
		ID:     orderID,
		UserID: userID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OrderDTO{}, ErrNotFound("ORDER_NOT_FOUND", fmt.Sprintf("order %q not found", orderID))
		}
		return OrderDTO{}, err
	}
	if o.Status != "PLACED" && o.Status != "ACCEPTED" {
		return OrderDTO{}, ErrConflict(
			"CANCELLATION_WINDOW_CLOSED",
			fmt.Sprintf("order %s cannot be cancelled in status %s (only PLACED or ACCEPTED)", orderID, o.Status),
		)
	}

	var history []StatusHistoryEntry
	_ = json.Unmarshal(o.StatusHistory, &history)
	history = append(history, StatusHistoryEntry{
		Status:    "CANCELLED",
		Timestamp: time.Now().UTC(),
	})
	histBytes, _ := json.Marshal(history)

	updated, err := s.q.CancelOrderForUser(ctx, db.CancelOrderForUserParams{
		ID:            orderID,
		UserID:        userID,
		StatusHistory: histBytes,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OrderDTO{}, ErrConflict("CANCELLATION_WINDOW_CLOSED", "order can no longer be cancelled")
		}
		return OrderDTO{}, err
	}
	dto, err := s.buildOrderDTO(ctx, updated)
	if err != nil {
		return OrderDTO{}, err
	}
	s.bus.Publish(dto)
	return dto, nil
}

func (s *Service) ListOrders(ctx context.Context, userID uuid.UUID) ([]OrderDTO, error) {
	rows, err := s.q.ListOrdersByUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]OrderDTO, 0, len(rows))
	for _, r := range rows {
		dto, err := s.buildOrderDTO(ctx, r)
		if err != nil {
			return nil, err
		}
		out = append(out, dto)
	}
	return out, nil
}

func StatusFromError(err error) (int, ginErr) {
	var ae *AppError
	if errors.As(err, &ae) {
		return ae.HTTPStatus, ginErr{Error: ae.Message, Code: ae.Code}
	}
	return http.StatusInternalServerError, ginErr{Error: err.Error(), Code: "INTERNAL_ERROR"}
}

type ginErr struct {
	Error string `json:"error"`
	Code  string `json:"code"`
}
