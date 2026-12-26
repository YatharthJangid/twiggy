package service

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/twiggy-genie/backend/internal/db"
	"github.com/twiggy-genie/backend/internal/guardrails"
)

// --- Group SSE Event Bus ---

type GroupEventBus struct {
	mu   sync.RWMutex
	subs map[string]map[chan GroupDTO]struct{}
}

func NewGroupEventBus() *GroupEventBus {
	return &GroupEventBus{
		subs: make(map[string]map[chan GroupDTO]struct{}),
	}
}

func (b *GroupEventBus) Subscribe(code string) (chan GroupDTO, func()) {
	key := strings.ToUpper(strings.TrimSpace(code))
	ch := make(chan GroupDTO, 8)
	b.mu.Lock()
	if _, ok := b.subs[key]; !ok {
		b.subs[key] = make(map[chan GroupDTO]struct{})
	}
	b.subs[key][ch] = struct{}{}
	b.mu.Unlock()

	return ch, func() {
		b.mu.Lock()
		if set, ok := b.subs[key]; ok {
			if _, exists := set[ch]; exists {
				delete(set, ch)
				close(ch)
			}
			if len(set) == 0 {
				delete(b.subs, key)
			}
		}
		b.mu.Unlock()
	}
}

func (b *GroupEventBus) Publish(group GroupDTO) {
	key := strings.ToUpper(strings.TrimSpace(group.Code))
	b.mu.RLock()
	for ch := range b.subs[key] {
		select {
		case ch <- group:
		default:
		}
	}
	b.mu.RUnlock()
}

// --- Group DTOs ---

type CreateGroupInput struct {
	RestaurantID   string `json:"restaurant_id"`
	CopyHostCart   bool   `json:"copy_host_cart"`
}

type CreateGroupResponse struct {
	Code      string   `json:"code"`
	SharePath string   `json:"share_path"`
	Group     GroupDTO `json:"group"`
}

type AddGroupItemInput struct {
	ParticipantName string `json:"participant_name"`
	DishID          string `json:"dish_id"`
	Quantity        *int32 `json:"quantity"`
	Mode            string `json:"mode"` // "add" | "set"
}

type GroupItemDTO struct {
	ID           uuid.UUID `json:"id"`
	DishID       string    `json:"dish_id"`
	DishName     string    `json:"dish_name"`
	VegType      string    `json:"veg_type"`
	JainFriendly bool      `json:"jain_friendly"`
	SpiceLevel   int32     `json:"spice_level"`
	Allergens    []string  `json:"allergens"`
	UnitPrice    int32     `json:"unit_price"`
	Quantity     int32     `json:"quantity"`
	LineTotalINR int32     `json:"line_total_inr"`
	PrepMinutes  int32     `json:"prep_minutes"`
}

type GroupParticipantDTO struct {
	Name        string         `json:"name"`
	Items       []GroupItemDTO `json:"items"`
	SubtotalINR int32          `json:"subtotal_inr"`
	ItemCount   int32          `json:"item_count"`
}

type GroupMenuDish struct {
	MenuDish
	SafeForHost     bool   `json:"safe_for_host"`
	BlockedAllergen string `json:"blocked_allergen,omitempty"`
}

type GroupDTO struct {
	Code         string                `json:"code"`
	HostUserID   uuid.UUID             `json:"host_user_id"`
	HostName     string                `json:"host_name"`
	HostDiet     string                `json:"host_diet"`
	City         string                `json:"city"`
	Status       string                `json:"status"`
	OrderID      *string               `json:"order_id,omitempty"`
	Restaurant   RestaurantSummary     `json:"restaurant"`
	Menu         []GroupMenuDish       `json:"menu"`
	Participants []GroupParticipantDTO `json:"participants"`
	TotalINR     int32                 `json:"total_inr"`
	TotalItems   int32                 `json:"total_items"`
	ETAMinutes   int                   `json:"eta_minutes"`
	CreatedAt    time.Time             `json:"created_at"`
}

var ErrForbidden = func(code, msg string) *AppError {
	return NewAppError(http.StatusForbidden, code, msg)
}

func generateGroupCode() string {
	const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ"
	const digits = "23456789"
	buf := make([]byte, 6)
	for i := 0; i < 3; i++ {
		n, _ := rand.Int(rand.Reader, big.NewInt(int64(len(letters))))
		buf[i] = letters[n.Int64()]
	}
	for i := 3; i < 6; i++ {
		n, _ := rand.Int(rand.Reader, big.NewInt(int64(len(digits))))
		buf[i] = digits[n.Int64()]
	}
	return string(buf)
}

// CreateGroup creates a shareable group order for an open restaurant.
// Optionally copies the host's current personal cart items under the host's name.
func (s *Service) CreateGroup(ctx context.Context, hostUserID uuid.UUID, in CreateGroupInput) (CreateGroupResponse, error) {
	restID := strings.TrimSpace(in.RestaurantID)
	host, err := s.q.GetUserByID(ctx, hostUserID)
	if err != nil {
		return CreateGroupResponse{}, ErrNotFound("USER_NOT_FOUND", "user not found")
	}

	var hostCartItems []db.ListCartItemsWithDishesRow
	if in.CopyHostCart || restID == "" {
		rows, err := s.q.ListCartItemsWithDishes(ctx, hostUserID)
		if err != nil {
			return CreateGroupResponse{}, err
		}
		if restID == "" && len(rows) > 0 {
			restID = rows[0].RestaurantID
		}
		if in.CopyHostCart && len(rows) > 0 && rows[0].RestaurantID == restID {
			hostCartItems = rows
		}
	}

	if restID == "" {
		return CreateGroupResponse{}, ErrBadRequest("RESTAURANT_ID_REQUIRED", "restaurant_id is required")
	}
	rest, err := s.q.GetRestaurantByID(ctx, restID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CreateGroupResponse{}, ErrNotFound("RESTAURANT_NOT_FOUND", fmt.Sprintf("restaurant %q not found", restID))
		}
		return CreateGroupResponse{}, err
	}
	if !rest.IsOpen {
		return CreateGroupResponse{}, ErrConflict("RESTAURANT_CLOSED", fmt.Sprintf("%s (%s) is currently closed and cannot start a group order", rest.Name, rest.ID))
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return CreateGroupResponse{}, err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	var code string
	for attempt := 0; attempt < 10; attempt++ {
		candidate := generateGroupCode()
		if _, err := qtx.GetGroupCart(ctx, candidate); errors.Is(err, pgx.ErrNoRows) {
			code = candidate
			break
		}
	}
	if code == "" {
		return CreateGroupResponse{}, NewAppError(http.StatusInternalServerError, "CODE_GEN_FAILED", "could not generate unique group code")
	}

	if _, err := qtx.CreateGroupCart(ctx, db.CreateGroupCartParams{
		Code:         code,
		HostUserID:   hostUserID,
		RestaurantID: rest.ID,
		City:         rest.City,
	}); err != nil {
		return CreateGroupResponse{}, err
	}

	hostName := strings.TrimSpace(host.Name)
	if hostName == "" {
		hostName = "Host"
	}
	for _, item := range hostCartItems {
		if err := qtx.InsertGroupCartItem(ctx, db.InsertGroupCartItemParams{
			ID:              uuid.New(),
			GroupCode:       code,
			ParticipantName: hostName,
			DishID:          item.DishID,
			Quantity:        item.Quantity,
		}); err != nil {
			return CreateGroupResponse{}, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return CreateGroupResponse{}, err
	}

	group, err := s.GetGroup(ctx, code)
	if err != nil {
		return CreateGroupResponse{}, err
	}
	return CreateGroupResponse{
		Code:      group.Code,
		SharePath: "/group/" + group.Code,
		Group:     group,
	}, nil
}

// GetGroup returns the public share-code view of a group order including
// restaurant details, sanitized menu, participant subtotals, combined total, and ETA.
func (s *Service) GetGroup(ctx context.Context, rawCode string) (GroupDTO, error) {
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	if code == "" {
		return GroupDTO{}, ErrBadRequest("INVALID_GROUP_CODE", "group code is required")
	}

	gc, err := s.q.GetGroupCart(ctx, code)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return GroupDTO{}, ErrNotFound("GROUP_NOT_FOUND", fmt.Sprintf("group order %q not found", code))
		}
		return GroupDTO{}, err
	}

	host, err := s.q.GetUserByID(ctx, gc.HostUserID)
	if err != nil {
		return GroupDTO{}, err
	}
	rest, err := s.q.GetRestaurantByID(ctx, gc.RestaurantID)
	if err != nil {
		return GroupDTO{}, err
	}
	dishes, err := s.q.ListDishesByRestaurant(ctx, gc.RestaurantID)
	if err != nil {
		return GroupDTO{}, err
	}
	itemRows, err := s.q.ListGroupCartItemsWithDishes(ctx, gc.Code)
	if err != nil {
		return GroupDTO{}, err
	}

	travel := guardrails.TravelMinutes(host.Lat, host.Lng, rest.Lat, rest.Lng)
	minETA := 0
	safeCount := 0
	menu := make([]GroupMenuDish, 0, len(dishes))
	for _, d := range dishes {
		eta := guardrails.ETAMinutes(int(d.PrepMinutes), travel)
		if minETA == 0 || eta < minETA {
			minETA = eta
		}
		safe, codeStr, detail := guardrails.CheckDishSafety(host.Diet, host.Allergens, d.VegType, d.JainFriendly, d.Allergens, d.Name)
		blockedAllergen := ""
		if codeStr == "ALLERGEN_VIOLATION" {
			_, blockedAllergen, _ = guardrails.CheckAllergenSafety(host.Allergens, d.Allergens, d.VegType, d.Name)
		}
		if safe {
			safeCount++
		}
		allergens := d.Allergens
		if allergens == nil {
			allergens = []string{}
		}
		menu = append(menu, GroupMenuDish{
			MenuDish: MenuDish{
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
				BlockedReason: codeStr,
				BlockedDetail: detail,
			},
			SafeForHost:     safe,
			BlockedAllergen: blockedAllergen,
		})
	}

	// Group items by participant (preserving display casing of first entry)
	participantOrder := make([]string, 0)
	participantMap := make(map[string]*GroupParticipantDTO)
	totalINR := int32(0)
	totalItems := int32(0)
	maxPrep := int32(0)

	for _, r := range itemRows {
		key := strings.ToLower(r.ParticipantName)
		p, ok := participantMap[key]
		if !ok {
			p = &GroupParticipantDTO{
				Name:  r.ParticipantName,
				Items: make([]GroupItemDTO, 0),
			}
			participantMap[key] = p
			participantOrder = append(participantOrder, key)
		}
		lineTotal := r.Price * r.Quantity
		allergens := r.Allergens
		if allergens == nil {
			allergens = []string{}
		}
		p.Items = append(p.Items, GroupItemDTO{
			ID:           r.ID,
			DishID:       r.DishID,
			DishName:     r.DishName,
			VegType:      r.VegType,
			JainFriendly: r.JainFriendly,
			SpiceLevel:   r.SpiceLevel,
			Allergens:    allergens,
			UnitPrice:    r.Price,
			Quantity:     r.Quantity,
			LineTotalINR: lineTotal,
			PrepMinutes:  r.PrepMinutes,
		})
		p.SubtotalINR += lineTotal
		p.ItemCount += r.Quantity
		totalINR += lineTotal
		totalItems += r.Quantity
		if r.PrepMinutes > maxPrep {
			maxPrep = r.PrepMinutes
		}
	}

	participants := make([]GroupParticipantDTO, 0, len(participantOrder))
	for _, key := range participantOrder {
		participants = append(participants, *participantMap[key])
	}

	etaMinutes := minETA
	if maxPrep > 0 {
		etaMinutes = guardrails.ETAMinutes(int(maxPrep), travel)
	}

	var orderIDPtr *string
	if gc.OrderID.Valid {
		v := gc.OrderID.String
		orderIDPtr = &v
	}

	return GroupDTO{
		Code:       gc.Code,
		HostUserID: gc.HostUserID,
		HostName:   host.Name,
		HostDiet:   host.Diet,
		City:       gc.City,
		Status:     gc.Status,
		OrderID:    orderIDPtr,
		Restaurant: RestaurantSummary{
			ID:                   rest.ID,
			Name:                 rest.Name,
			City:                 rest.City,
			Cuisine:              rest.Cuisine,
			DescriptionSanitized: rest.DescriptionSanitized,
			InjectionFlagged:     rest.InjectionFlagged,
			Lat:                  rest.Lat,
			Lng:                  rest.Lng,
			Rating:               rest.Rating,
			OpenHours:            rest.OpenHours,
			IsOpen:               rest.IsOpen,
			PriceBand:            rest.PriceBand,
			TravelMinutes:        travel,
			MinETAMinutes:        minETA,
			SafeDishCount:        safeCount,
			MatchingDishCount:    safeCount,
		},
		Menu:         menu,
		Participants: participants,
		TotalINR:     totalINR,
		TotalItems:   totalItems,
		ETAMinutes:   etaMinutes,
		CreatedAt:    gc.CreatedAt,
	}, nil
}

// AddGroupItem lets any participant add, update, or remove a dish in an OPEN group order.
func (s *Service) AddGroupItem(ctx context.Context, rawCode string, in AddGroupItemInput) (GroupDTO, error) {
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	participant := strings.TrimSpace(in.ParticipantName)
	dishID := strings.TrimSpace(in.DishID)
	if participant == "" {
		return GroupDTO{}, ErrBadRequest("PARTICIPANT_NAME_REQUIRED", "participant_name is required")
	}
	if dishID == "" {
		return GroupDTO{}, ErrBadRequest("DISH_ID_REQUIRED", "dish_id is required")
	}
	mode := strings.ToLower(strings.TrimSpace(in.Mode))
	if mode == "" {
		mode = "add"
	}
	if mode != "add" && mode != "set" {
		return GroupDTO{}, ErrBadRequest("INVALID_MODE", "mode must be 'add' or 'set'")
	}
	qty := int32(1)
	if in.Quantity != nil {
		qty = *in.Quantity
	}
	if qty < 0 {
		return GroupDTO{}, ErrBadRequest("INVALID_QUANTITY", "quantity cannot be negative")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return GroupDTO{}, err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	gc, err := qtx.GetGroupCartForUpdate(ctx, code)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return GroupDTO{}, ErrNotFound("GROUP_NOT_FOUND", fmt.Sprintf("group order %q not found", code))
		}
		return GroupDTO{}, err
	}
	if gc.Status != "OPEN" {
		return GroupDTO{}, ErrConflict("GROUP_NOT_OPEN", fmt.Sprintf("group order %s is %s and no longer accepts changes", gc.Code, gc.Status))
	}

	rest, err := qtx.GetRestaurantByID(ctx, gc.RestaurantID)
	if err != nil {
		return GroupDTO{}, err
	}
	if !rest.IsOpen {
		return GroupDTO{}, ErrConflict("RESTAURANT_CLOSED", fmt.Sprintf("%s (%s) is currently closed", rest.Name, rest.ID))
	}

	dish, err := qtx.GetDishByID(ctx, dishID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return GroupDTO{}, ErrNotFound("DISH_NOT_FOUND", fmt.Sprintf("dish %q not found", dishID))
		}
		return GroupDTO{}, err
	}
	if dish.RestaurantID != gc.RestaurantID {
		return GroupDTO{}, ErrConflict("WRONG_RESTAURANT", fmt.Sprintf("dish %s belongs to %s, not group restaurant %s", dishID, dish.RestaurantID, gc.RestaurantID))
	}

	if qty == 0 {
		if err := qtx.DeleteGroupCartItem(ctx, db.DeleteGroupCartItemParams{
			GroupCode:       gc.Code,
			ParticipantName: participant,
			DishID:          dishID,
		}); err != nil {
			return GroupDTO{}, err
		}
	} else {
		existing, err := qtx.GetGroupCartItem(ctx, db.GetGroupCartItemParams{
			GroupCode:       gc.Code,
			ParticipantName: participant,
			DishID:          dishID,
		})
		if err == nil {
			nextQty := qty
			if mode == "add" {
				nextQty = existing.Quantity + qty
			}
			if err := qtx.UpdateGroupCartItemQty(ctx, db.UpdateGroupCartItemQtyParams{
				ID:       existing.ID,
				Quantity: nextQty,
			}); err != nil {
				return GroupDTO{}, err
			}
		} else if errors.Is(err, pgx.ErrNoRows) {
			if err := qtx.InsertGroupCartItem(ctx, db.InsertGroupCartItemParams{
				ID:              uuid.New(),
				GroupCode:       gc.Code,
				ParticipantName: participant,
				DishID:          dishID,
				Quantity:        qty,
			}); err != nil {
				return GroupDTO{}, err
			}
		} else {
			return GroupDTO{}, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return GroupDTO{}, err
	}

	updated, err := s.GetGroup(ctx, gc.Code)
	if err != nil {
		return GroupDTO{}, err
	}
	s.groupBus.Publish(updated)
	return updated, nil
}

// CheckoutGroup copies all group items into the host's active cart (replacing any prior cart)
// and runs the existing PreviewOrder guardrail pipeline (diet/allergens/closed + confirmation_id + >₹2,000 flag).
func (s *Service) CheckoutGroup(ctx context.Context, hostUserID uuid.UUID, rawCode string) (PreviewOrderResponse, error) {
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	gc, err := s.q.GetGroupCart(ctx, code)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PreviewOrderResponse{}, ErrNotFound("GROUP_NOT_FOUND", fmt.Sprintf("group order %q not found", code))
		}
		return PreviewOrderResponse{}, err
	}
	if gc.HostUserID != hostUserID {
		return PreviewOrderResponse{}, ErrForbidden("NOT_GROUP_HOST", "only the group order host can check out this group order")
	}
	if gc.Status != "OPEN" {
		return PreviewOrderResponse{}, ErrConflict("GROUP_NOT_OPEN", fmt.Sprintf("group order %s is already %s", gc.Code, gc.Status))
	}

	rest, err := s.q.GetRestaurantByID(ctx, gc.RestaurantID)
	if err != nil {
		return PreviewOrderResponse{}, err
	}
	if !rest.IsOpen {
		return PreviewOrderResponse{}, ErrConflict("RESTAURANT_CLOSED", fmt.Sprintf("%s (%s) is currently closed", rest.Name, rest.ID))
	}

	host, err := s.q.GetUserByID(ctx, hostUserID)
	if err != nil {
		return PreviewOrderResponse{}, err
	}

	itemRows, err := s.q.ListGroupCartItemsWithDishes(ctx, gc.Code)
	if err != nil {
		return PreviewOrderResponse{}, err
	}
	if len(itemRows) == 0 {
		return PreviewOrderResponse{}, ErrBadRequest("EMPTY_GROUP_CART", "group order has no items yet")
	}

	// Aggregate quantities per dish and validate host safety guardrails before mutating host cart
	aggregated := make(map[string]int32)
	for _, r := range itemRows {
		if safe, errCode, detail := guardrails.CheckDishSafety(host.Diet, host.Allergens, r.VegType, r.JainFriendly, r.Allergens, r.DishName); !safe {
			return PreviewOrderResponse{}, ErrConflict(errCode, fmt.Sprintf("%s (%s): %s", r.DishName, r.ParticipantName, detail))
		}
		aggregated[r.DishID] += r.Quantity
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return PreviewOrderResponse{}, err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	if err := qtx.ClearCartItems(ctx, hostUserID); err != nil {
		return PreviewOrderResponse{}, err
	}
	if err := qtx.UpsertCart(ctx, db.UpsertCartParams{
		UserID:       hostUserID,
		RestaurantID: pgtype.Text{String: gc.RestaurantID, Valid: true},
	}); err != nil {
		return PreviewOrderResponse{}, err
	}
	for dishID, qty := range aggregated {
		if err := qtx.UpsertCartItem(ctx, db.UpsertCartItemParams{
			UserID:   hostUserID,
			DishID:   dishID,
			Quantity: qty,
		}); err != nil {
			return PreviewOrderResponse{}, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return PreviewOrderResponse{}, err
	}

	return s.PreviewOrder(ctx, hostUserID)
}

// PlaceGroupOrder lets the authenticated host finalize the group order using the
// confirmation_id from CheckoutGroup -> PreviewOrder, marks the group ORDERED,
// and broadcasts the updated snapshot to all SSE subscribers.
func (s *Service) PlaceGroupOrder(ctx context.Context, hostUserID uuid.UUID, rawCode string, in PlaceOrderInput) (OrderDTO, GroupDTO, error) {
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	gc, err := s.q.GetGroupCart(ctx, code)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OrderDTO{}, GroupDTO{}, ErrNotFound("GROUP_NOT_FOUND", fmt.Sprintf("group order %q not found", code))
		}
		return OrderDTO{}, GroupDTO{}, err
	}
	if gc.HostUserID != hostUserID {
		return OrderDTO{}, GroupDTO{}, ErrForbidden("NOT_GROUP_HOST", "only the group order host can place this group order")
	}
	if gc.Status != "OPEN" {
		return OrderDTO{}, GroupDTO{}, ErrConflict("GROUP_NOT_OPEN", fmt.Sprintf("group order %s is already %s", gc.Code, gc.Status))
	}

	order, err := s.PlaceOrder(ctx, hostUserID, in)
	if err != nil {
		return OrderDTO{}, GroupDTO{}, err
	}

	if _, err := s.q.MarkGroupCartOrdered(ctx, db.MarkGroupCartOrderedParams{
		Code:    gc.Code,
		OrderID: pgtype.Text{String: order.ID, Valid: true},
	}); err != nil {
		return OrderDTO{}, GroupDTO{}, err
	}

	updatedGroup, err := s.GetGroup(ctx, gc.Code)
	if err != nil {
		return order, GroupDTO{}, err
	}
	s.groupBus.Publish(updatedGroup)
	return order, updatedGroup, nil
}
