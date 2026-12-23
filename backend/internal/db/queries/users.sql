-- name: CreateUser :one
INSERT INTO users (
    id, email, password_hash, name, city, address,
    lat, lng, diet, allergens, default_budget, is_eval_user
) VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9, $10, $11, $12
)
RETURNING id, email, password_hash, name, city, address,
          lat, lng, diet, allergens, default_budget, is_eval_user, created_at;

-- name: GetUserByID :one
SELECT id, email, password_hash, name, city, address,
       lat, lng, diet, allergens, default_budget, is_eval_user, created_at
FROM users
WHERE id = $1;

-- name: GetUserByEmail :one
SELECT id, email, password_hash, name, city, address,
       lat, lng, diet, allergens, default_budget, is_eval_user, created_at
FROM users
WHERE LOWER(email) = LOWER($1);

-- name: UpdateUserProfile :one
UPDATE users
SET name = $2,
    city = $3,
    address = $4,
    lat = $5,
    lng = $6,
    diet = $7,
    allergens = $8,
    default_budget = $9
WHERE id = $1
RETURNING id, email, password_hash, name, city, address,
          lat, lng, diet, allergens, default_budget, is_eval_user, created_at;
