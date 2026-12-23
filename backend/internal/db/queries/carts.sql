-- name: GetCart :one
SELECT user_id, restaurant_id, updated_at
FROM carts
WHERE user_id = $1;

-- name: UpsertCart :exec
INSERT INTO carts (user_id, restaurant_id, updated_at)
VALUES ($1, $2, NOW())
ON CONFLICT (user_id) DO UPDATE SET
    restaurant_id = EXCLUDED.restaurant_id,
    updated_at = NOW();

-- name: ClearCartItems :exec
DELETE FROM cart_items WHERE user_id = $1;

-- name: DeleteCart :exec
DELETE FROM carts WHERE user_id = $1;

-- name: GetCartItem :one
SELECT user_id, dish_id, quantity
FROM cart_items
WHERE user_id = $1 AND dish_id = $2;

-- name: ListCartItemsWithDishes :many
SELECT
    ci.user_id,
    ci.dish_id,
    ci.quantity,
    d.restaurant_id,
    d.name,
    d.veg_type,
    d.jain_friendly,
    d.spice_level,
    d.allergens,
    d.price,
    d.prep_minutes,
    d.rating
FROM cart_items ci
JOIN dishes d ON d.id = ci.dish_id
WHERE ci.user_id = $1
ORDER BY ci.dish_id ASC;

-- name: UpsertCartItem :exec
INSERT INTO cart_items (user_id, dish_id, quantity)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, dish_id) DO UPDATE SET
    quantity = EXCLUDED.quantity;

-- name: DeleteCartItem :exec
DELETE FROM cart_items
WHERE user_id = $1 AND dish_id = $2;

-- name: CreateOrderConfirmation :one
INSERT INTO order_confirmations (
    id, user_id, restaurant_id, cart_hash, total_inr,
    requires_high_value_confirm, expires_at
) VALUES (
    $1, $2, $3, $4, $5, $6, $7
)
RETURNING id, user_id, restaurant_id, cart_hash, total_inr,
          requires_high_value_confirm, expires_at, consumed_at;

-- name: GetOrderConfirmationForUpdate :one
SELECT id, user_id, restaurant_id, cart_hash, total_inr,
       requires_high_value_confirm, expires_at, consumed_at
FROM order_confirmations
WHERE id = $1
FOR UPDATE;

-- name: ConsumeOrderConfirmation :exec
UPDATE order_confirmations
SET consumed_at = NOW()
WHERE id = $1;
