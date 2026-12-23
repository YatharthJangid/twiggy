-- name: UpsertDish :exec
INSERT INTO dishes (
    id, restaurant_id, name, veg_type, jain_friendly,
    spice_level, allergens, price, prep_minutes, rating
) VALUES (
    $1, $2, $3, $4, $5,
    $6, $7, $8, $9, $10
)
ON CONFLICT (id) DO UPDATE SET
    restaurant_id = EXCLUDED.restaurant_id,
    name = EXCLUDED.name,
    veg_type = EXCLUDED.veg_type,
    jain_friendly = EXCLUDED.jain_friendly,
    spice_level = EXCLUDED.spice_level,
    allergens = EXCLUDED.allergens,
    price = EXCLUDED.price,
    prep_minutes = EXCLUDED.prep_minutes,
    rating = EXCLUDED.rating;

-- name: GetDishByID :one
SELECT id, restaurant_id, name, veg_type, jain_friendly,
       spice_level, allergens, price, prep_minutes, rating
FROM dishes
WHERE id = $1;

-- name: ListDishesByRestaurant :many
SELECT id, restaurant_id, name, veg_type, jain_friendly,
       spice_level, allergens, price, prep_minutes, rating
FROM dishes
WHERE restaurant_id = $1
ORDER BY id ASC;

-- name: ListDishesByRestaurants :many
SELECT id, restaurant_id, name, veg_type, jain_friendly,
       spice_level, allergens, price, prep_minutes, rating
FROM dishes
WHERE restaurant_id = ANY($1::text[])
ORDER BY restaurant_id ASC, id ASC;

-- name: CountDishes :one
SELECT COUNT(*)::bigint FROM dishes;
