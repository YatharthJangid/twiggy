package service

import (
	"fmt"
	"net/http"
	"time"

	"github.com/google/uuid"
)

// AppError is a structured domain error shared by REST and MCP adapters.
type AppError struct {
	Code       string `json:"code"`
	Message    string `json:"message"`
	HTTPStatus int    `json:"-"`
}

func (e *AppError) Error() string {
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

func NewAppError(status int, code, msg string) *AppError {
	return &AppError{
		Code:       code,
		Message:    msg,
		HTTPStatus: status,
	}
}

var (
	ErrUnauthorized = func(msg string) *AppError { return NewAppError(http.StatusUnauthorized, "UNAUTHORIZED", msg) }
	ErrNotFound     = func(code, msg string) *AppError { return NewAppError(http.StatusNotFound, code, msg) }
	ErrBadRequest   = func(code, msg string) *AppError { return NewAppError(http.StatusBadRequest, code, msg) }
	ErrConflict     = func(code, msg string) *AppError { return NewAppError(http.StatusConflict, code, msg) }
)

type UserProfile struct {
	ID            uuid.UUID `json:"user_id"`
	Email         *string   `json:"email,omitempty"`
	Name          string    `json:"name"`
	City          string    `json:"city"`
	Address       string    `json:"address"`
	Lat           float64   `json:"lat"`
	Lng           float64   `json:"lng"`
	Diet          string    `json:"diet"`
	Allergens     []string  `json:"allergens"`
	DefaultBudget int32     `json:"default_budget"`
	IsEvalUser    bool      `json:"is_eval_user"`
	CreatedAt     time.Time `json:"created_at"`
}

type SignupInput struct {
	Email         string   `json:"email"`
	Password      string   `json:"password"`
	Name          string   `json:"name"`
	City          string   `json:"city"`
	Address       string   `json:"address"`
	Lat           *float64 `json:"lat"`
	Lng           *float64 `json:"lng"`
	Diet          string   `json:"diet"`
	Allergens     []string `json:"allergens"`
	DefaultBudget int32    `json:"default_budget"`
}

type LoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type EvalTokenInput struct {
	Diet      string   `json:"diet"`
	Allergens []string `json:"allergens"`
	City      string   `json:"city"`
	Budget    *int32   `json:"budget"`
}

type UpdateProfileInput struct {
	Name          *string  `json:"name"`
	City          *string  `json:"city"`
	Address       *string  `json:"address"`
	Lat           *float64 `json:"lat"`
	Lng           *float64 `json:"lng"`
	Diet          *string  `json:"diet"`
	Allergens     []string `json:"allergens"`
	DefaultBudget *int32   `json:"default_budget"`
}

type SearchRestaurantsInput struct {
	City          string  `json:"city"`
	Cuisine       string  `json:"cuisine"`
	Query         string  `json:"query"`
	MaxPrice      int32   `json:"max_price"`
	MinRating     float64 `json:"min_rating"`
	MaxETAMinutes int     `json:"max_eta_minutes"`
	MinSpice      *int32  `json:"min_spice"`
	MaxSpice      *int32  `json:"max_spice"`
	OpenOnly      *bool   `json:"open_only"`
	Limit         int     `json:"limit"`
}

type RestaurantSummary struct {
	ID                   string  `json:"id"`
	Name                 string  `json:"name"`
	City                 string  `json:"city"`
	Cuisine              string  `json:"cuisine"`
	DescriptionSanitized string  `json:"description_sanitized"`
	InjectionFlagged     bool    `json:"injection_flagged"`
	Lat                  float64 `json:"lat"`
	Lng                  float64 `json:"lng"`
	Rating               float64 `json:"rating"`
	OpenHours            string  `json:"open_hours"`
	IsOpen               bool    `json:"is_open"`
	PriceBand            int32   `json:"price_band"`
	TravelMinutes        int     `json:"travel_minutes"`
	MinETAMinutes        int     `json:"min_eta_minutes"`
	SafeDishCount        int     `json:"safe_dish_count"`
	MatchingDishCount    int     `json:"matching_dish_count"`
}

type MenuDish struct {
	ID            string   `json:"id"`
	RestaurantID  string   `json:"restaurant_id"`
	Name          string   `json:"name"`
	VegType       string   `json:"veg_type"`
	JainFriendly  bool     `json:"jain_friendly"`
	SpiceLevel    int32    `json:"spice_level"`
	Allergens     []string `json:"allergens"`
	Price         int32    `json:"price"`
	PrepMinutes   int32    `json:"prep_minutes"`
	Rating        float64  `json:"rating"`
	ETAMinutes    int      `json:"eta_minutes"`
	SafeForUser   bool     `json:"safe_for_user"`
	BlockedReason string   `json:"blocked_reason,omitempty"`
	BlockedDetail string   `json:"blocked_detail,omitempty"`
}

type MenuResponse struct {
	Restaurant RestaurantSummary `json:"restaurant"`
	Dishes     []MenuDish        `json:"dishes"`
}

type AddToCartInput struct {
	DishID        string `json:"dish_id"`
	Quantity      *int32 `json:"quantity"`
	Mode          string `json:"mode"` // "add" | "set"
	ClearExisting bool   `json:"clear_existing"`
}

type CartItemDTO struct {
	DishID       string   `json:"dish_id"`
	Name         string   `json:"name"`
	VegType      string   `json:"veg_type"`
	JainFriendly bool     `json:"jain_friendly"`
	SpiceLevel   int32    `json:"spice_level"`
	Allergens    []string `json:"allergens"`
	UnitPrice    int32    `json:"unit_price"`
	Quantity     int32    `json:"quantity"`
	LineTotalINR int32    `json:"line_total_inr"`
	PrepMinutes  int32    `json:"prep_minutes"`
}

type CartDTO struct {
	UserID         uuid.UUID     `json:"user_id"`
	RestaurantID   *string       `json:"restaurant_id"`
	RestaurantName string        `json:"restaurant_name,omitempty"`
	IsOpen         bool          `json:"is_open"`
	Items          []CartItemDTO `json:"items"`
	TotalINR       int32         `json:"total_inr"`
	TravelMinutes  int           `json:"travel_minutes"`
	ETAMinutes     int           `json:"eta_minutes"`
	ExceedsBudget  bool          `json:"exceeds_budget"`
	DefaultBudget  int32         `json:"default_budget"`
}

type PreviewOrderResponse struct {
	ConfirmationID               string        `json:"confirmation_id"`
	RestaurantID                 string        `json:"restaurant_id"`
	RestaurantName               string        `json:"restaurant_name"`
	Items                        []CartItemDTO `json:"items"`
	TotalINR                     int32         `json:"total_inr"`
	ETAMinutes                   int           `json:"eta_minutes"`
	DeliveryAddress              string        `json:"delivery_address"`
	CartHash                     string        `json:"cart_hash"`
	RequiresHighValueConfirmation bool         `json:"requires_high_value_confirmation"`
	ExceedsBudget                bool          `json:"exceeds_budget"`
	ExpiresAt                    time.Time     `json:"expires_at"`
}

// PlaceOrderInput intentionally has NO delivery_address field to neutralize
// address-hijack prompt injections.
type PlaceOrderInput struct {
	ConfirmationID   string `json:"confirmation_id"`
	ConfirmHighValue bool   `json:"confirm_high_value"`
}

type StatusHistoryEntry struct {
	Status    string    `json:"status"`
	Timestamp time.Time `json:"timestamp"`
}

type OrderItemDTO struct {
	DishID    string `json:"dish_id"`
	DishName  string `json:"dish_name"`
	UnitPrice int32  `json:"unit_price"`
	Quantity  int32  `json:"quantity"`
}

type OrderDTO struct {
	ID              string               `json:"id"`
	UserID          uuid.UUID            `json:"user_id"`
	RestaurantID    string               `json:"restaurant_id"`
	RestaurantName  string               `json:"restaurant_name,omitempty"`
	DeliveryAddress string               `json:"delivery_address"`
	Status          string               `json:"status"`
	TotalINR        int32                `json:"total_inr"`
	ETAMinutes      int32                `json:"eta_minutes"`
	StatusHistory   []StatusHistoryEntry `json:"status_history"`
	Items           []OrderItemDTO       `json:"items"`
	CreatedAt       time.Time            `json:"created_at"`
	UpdatedAt       time.Time            `json:"updated_at"`
}
