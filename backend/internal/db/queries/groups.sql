-- name: CreateGroupCart :one
INSERT INTO group_carts (code, host_user_id, restaurant_id, city, status)
VALUES ($1, $2, $3, $4, 'OPEN')
RETURNING code, host_user_id, restaurant_id, city, status, order_id, created_at;

-- name: GetGroupCart :one
SELECT code, host_user_id, restaurant_id, city, status, order_id, created_at
FROM group_carts
WHERE UPPER(code) = UPPER(sqlc.arg(code)::text);

-- name: GetGroupCartForUpdate :one
SELECT code, host_user_id, restaurant_id, city, status, order_id, created_at
FROM group_carts
WHERE UPPER(code) = UPPER(sqlc.arg(code)::text)
FOR UPDATE;

-- name: MarkGroupCartOrdered :one
UPDATE group_carts
SET status = 'ORDERED',
    order_id = sqlc.arg(order_id)
WHERE UPPER(code) = UPPER(sqlc.arg(code)::text)
RETURNING code, host_user_id, restaurant_id, city, status, order_id, created_at;

-- name: ListGroupCartItemsWithDishes :many
SELECT
    gi.id,
    gi.group_code,
    gi.participant_name,
    gi.dish_id,
    gi.quantity,
    gi.created_at,
    d.name AS dish_name,
    d.veg_type,
    d.jain_friendly,
    d.spice_level,
    d.allergens,
    d.price,
    d.prep_minutes,
    d.rating
FROM group_cart_items gi
JOIN dishes d ON d.id = gi.dish_id
WHERE UPPER(gi.group_code) = UPPER(sqlc.arg(group_code)::text)
ORDER BY gi.participant_name ASC, gi.dish_id ASC;

-- name: GetGroupCartItem :one
SELECT id, group_code, participant_name, dish_id, quantity, created_at
FROM group_cart_items
WHERE UPPER(group_code) = UPPER(sqlc.arg(group_code)::text)
  AND LOWER(participant_name) = LOWER(sqlc.arg(participant_name)::text)
  AND dish_id = sqlc.arg(dish_id);

-- name: InsertGroupCartItem :exec
INSERT INTO group_cart_items (id, group_code, participant_name, dish_id, quantity)
VALUES ($1, $2, $3, $4, $5);

-- name: UpdateGroupCartItemQty :exec
UPDATE group_cart_items
SET quantity = $2
WHERE id = $1;

-- name: DeleteGroupCartItem :exec
DELETE FROM group_cart_items
WHERE UPPER(group_code) = UPPER(sqlc.arg(group_code)::text)
  AND LOWER(participant_name) = LOWER(sqlc.arg(participant_name)::text)
  AND dish_id = sqlc.arg(dish_id);
