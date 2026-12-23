-- name: CreateOrder :one
INSERT INTO orders (
    id, user_id, restaurant_id, delivery_address, status,
    total_inr, eta_minutes, status_history, created_at, updated_at
) VALUES (
    $1, $2, $3, $4, $5,
    $6, $7, $8, NOW(), NOW()
)
RETURNING id, user_id, restaurant_id, delivery_address, status,
          total_inr, eta_minutes, status_history, created_at, updated_at;

-- name: InsertOrderItem :exec
INSERT INTO order_items (order_id, dish_id, dish_name, unit_price, quantity)
VALUES ($1, $2, $3, $4, $5);

-- name: GetOrderByIDForUser :one
SELECT id, user_id, restaurant_id, delivery_address, status,
       total_inr, eta_minutes, status_history, created_at, updated_at
FROM orders
WHERE id = $1 AND user_id = $2;

-- name: GetOrderByID :one
SELECT id, user_id, restaurant_id, delivery_address, status,
       total_inr, eta_minutes, status_history, created_at, updated_at
FROM orders
WHERE id = $1;

-- name: ListOrdersByUser :many
SELECT id, user_id, restaurant_id, delivery_address, status,
       total_inr, eta_minutes, status_history, created_at, updated_at
FROM orders
WHERE user_id = $1
ORDER BY created_at DESC;

-- name: ListOrderItems :many
SELECT order_id, dish_id, dish_name, unit_price, quantity
FROM order_items
WHERE order_id = $1
ORDER BY dish_id ASC;

-- name: UpdateOrderStatus :one
UPDATE orders
SET status = $2,
    status_history = $3,
    updated_at = NOW()
WHERE id = $1
RETURNING id, user_id, restaurant_id, delivery_address, status,
          total_inr, eta_minutes, status_history, created_at, updated_at;

-- name: CancelOrderForUser :one
UPDATE orders
SET status = 'CANCELLED',
    status_history = $3,
    updated_at = NOW()
WHERE id = $1 AND user_id = $2 AND status IN ('PLACED', 'ACCEPTED')
RETURNING id, user_id, restaurant_id, delivery_address, status,
          total_inr, eta_minutes, status_history, created_at, updated_at;
