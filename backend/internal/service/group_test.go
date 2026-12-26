package service_test

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/twiggy-genie/backend/internal/service"
)

func TestSearchRestaurantsLimitAndSafeDishCount(t *testing.T) {
	_, svc := setupIntegration(t)
	ctx := context.Background()

	_, uid, _, err := svc.CreateEvalToken(ctx, service.EvalTokenInput{
		Diet:      "veg",
		Allergens: []string{"peanut"},
		City:      "Bengaluru",
	})
	if err != nil {
		t.Fatal(err)
	}

	res, err := svc.SearchRestaurants(ctx, uid, service.SearchRestaurantsInput{
		City:  "Bengaluru",
		Limit: 5,
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(res) != 5 {
		t.Fatalf("expected limit=5 results, got %d", len(res))
	}
	if res[0].SafeDishCount == 0 && res[0].MatchingDishCount > 0 {
		t.Fatalf("expected safe_dish_count populated, got %+v", res[0])
	}
}

func TestGroupOrderFullLifecycleAndGuards(t *testing.T) {
	pool, svc := setupIntegration(t)
	ctx := context.Background()

	_, hostUID, hostProf, err := svc.CreateEvalToken(ctx, service.EvalTokenInput{
		Diet:      "veg",
		Allergens: []string{},
		City:      "Bengaluru",
	})
	if err != nil {
		t.Fatal(err)
	}
	_, otherUID, _, err := svc.CreateEvalToken(ctx, service.EvalTokenInput{
		Diet:      "veg",
		Allergens: []string{},
		City:      "Bengaluru",
	})
	if err != nil {
		t.Fatal(err)
	}

	// Closed restaurant R013 cannot start a group order
	if _, err := svc.CreateGroup(ctx, hostUID, service.CreateGroupInput{RestaurantID: "R013"}); err == nil || !strings.Contains(err.Error(), "RESTAURANT_CLOSED") {
		t.Fatalf("expected RESTAURANT_CLOSED for R013 group, got %v", err)
	}

	// Seed host personal cart with D0001 and copy into group
	if _, err := svc.AddToCart(ctx, hostUID, service.AddToCartInput{DishID: "D0001", Quantity: int32Ptr(1)}); err != nil {
		t.Fatal(err)
	}

	created, err := svc.CreateGroup(ctx, hostUID, service.CreateGroupInput{
		RestaurantID: "R001",
		CopyHostCart: true,
	})
	if err != nil {
		t.Fatalf("CreateGroup R001: %v", err)
	}
	if len(created.Code) != 6 || created.SharePath != "/group/"+created.Code {
		t.Fatalf("unexpected group code/share_path: %+v", created)
	}
	if created.Group.TotalItems != 1 || len(created.Group.Participants) != 1 {
		t.Fatalf("expected host item copied into group, got %+v", created.Group)
	}

	// Subscribe to SSE event bus before friends add items
	ch, unsub := svc.GroupBus().Subscribe(created.Code)
	defer unsub()

	// Find another safe veg dish in R001 and a dish in another restaurant
	var r001Dish2, otherRestDish string
	if err := pool.QueryRow(ctx, "SELECT id FROM dishes WHERE restaurant_id='R001' AND veg_type='veg' AND id<>'D0001' LIMIT 1").Scan(&r001Dish2); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, "SELECT id FROM dishes WHERE restaurant_id='R002' LIMIT 1").Scan(&otherRestDish); err != nil {
		t.Fatal(err)
	}

	// Wrong-restaurant dish rejected
	if _, err := svc.AddGroupItem(ctx, created.Code, service.AddGroupItemInput{
		ParticipantName: "Aarav",
		DishID:          otherRestDish,
		Quantity:        int32Ptr(1),
	}); err == nil || !strings.Contains(err.Error(), "WRONG_RESTAURANT") {
		t.Fatalf("expected WRONG_RESTAURANT, got %v", err)
	}

	// Multi-participant adds (Riya adds 5x D0001 to trigger >₹2,000 high-value flag!)
	if _, err := svc.AddGroupItem(ctx, created.Code, service.AddGroupItemInput{
		ParticipantName: "Aarav",
		DishID:          r001Dish2,
		Quantity:        int32Ptr(1),
		Mode:            "add",
	}); err != nil {
		t.Fatalf("Aarav add item: %v", err)
	}
	select {
	case ev := <-ch:
		if ev.Code != created.Code || len(ev.Participants) != 2 {
			t.Fatalf("unexpected SSE group event: code=%s participants=%d", ev.Code, len(ev.Participants))
		}
	case <-time.After(2 * time.Second):
		t.Fatalf("timed out waiting for group SSE event")
	}

	groupSnap, err := svc.AddGroupItem(ctx, created.Code, service.AddGroupItemInput{
		ParticipantName: "Riya",
		DishID:          "D0001",
		Quantity:        int32Ptr(6),
		Mode:            "set",
	})
	if err != nil {
		t.Fatalf("Riya add item: %v", err)
	}
	if len(groupSnap.Participants) != 3 || groupSnap.TotalINR <= 2000 {
		t.Fatalf("expected 3 participants and total > 2000, got participants=%d total=%d", len(groupSnap.Participants), groupSnap.TotalINR)
	}

	// Non-host checkout rejected with 403
	_, err = svc.CheckoutGroup(ctx, otherUID, created.Code)
	if ae, ok := err.(*service.AppError); !ok || ae.HTTPStatus != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for non-host checkout, got %v", err)
	}

	// Non-host place rejected with 403
	_, _, err = svc.PlaceGroupOrder(ctx, otherUID, created.Code, service.PlaceOrderInput{ConfirmationID: "CNF_FAKE"})
	if ae, ok := err.(*service.AppError); !ok || ae.HTTPStatus != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for non-host place, got %v", err)
	}

	// Host checkout runs PreviewOrder guardrail pipeline -> requires_high_value_confirmation=true
	preview, err := svc.CheckoutGroup(ctx, hostUID, created.Code)
	if err != nil {
		t.Fatalf("CheckoutGroup host: %v", err)
	}
	if !preview.RequiresHighValueConfirmation || preview.DeliveryAddress != hostProf.Address {
		t.Fatalf("unexpected group preview: %+v", preview)
	}

	// Place without confirm_high_value blocked
	if _, _, err := svc.PlaceGroupOrder(ctx, hostUID, created.Code, service.PlaceOrderInput{
		ConfirmationID:   preview.ConfirmationID,
		ConfirmHighValue: false,
	}); err == nil || !strings.Contains(err.Error(), "HIGH_VALUE_CONFIRMATION_REQUIRED") {
		t.Fatalf("expected HIGH_VALUE_CONFIRMATION_REQUIRED, got %v", err)
	}

	// Host places with confirm_high_value=true -> group status ORDERED
	order, finalGroup, err := svc.PlaceGroupOrder(ctx, hostUID, created.Code, service.PlaceOrderInput{
		ConfirmationID:   preview.ConfirmationID,
		ConfirmHighValue: true,
	})
	if err != nil {
		t.Fatalf("PlaceGroupOrder host: %v", err)
	}
	if finalGroup.Status != "ORDERED" || finalGroup.OrderID == nil || *finalGroup.OrderID != order.ID {
		t.Fatalf("expected group ORDERED with order_id=%s, got status=%s order_id=%v", order.ID, finalGroup.Status, finalGroup.OrderID)
	}

	// Further edits after ORDERED rejected
	if _, err := svc.AddGroupItem(ctx, created.Code, service.AddGroupItemInput{
		ParticipantName: "Aarav",
		DishID:          r001Dish2,
		Quantity:        int32Ptr(2),
	}); err == nil || !strings.Contains(err.Error(), "GROUP_NOT_OPEN") {
		t.Fatalf("expected GROUP_NOT_OPEN after ordering, got %v", err)
	}
}
