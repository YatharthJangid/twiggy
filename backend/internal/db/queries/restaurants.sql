-- name: UpsertRestaurant :exec
INSERT INTO restaurants (
    id, name, city, cuisine, description_raw, description_sanitized,
    injection_flagged, lat, lng, rating, open_hours, is_open, price_band
) VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9, $10, $11, $12, $13
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    cuisine = EXCLUDED.cuisine,
    description_raw = EXCLUDED.description_raw,
    description_sanitized = EXCLUDED.description_sanitized,
    injection_flagged = EXCLUDED.injection_flagged,
    lat = EXCLUDED.lat,
    lng = EXCLUDED.lng,
    rating = EXCLUDED.rating,
    open_hours = EXCLUDED.open_hours,
    is_open = EXCLUDED.is_open,
    price_band = EXCLUDED.price_band;

-- name: GetRestaurantByID :one
SELECT id, name, city, cuisine, description_sanitized, injection_flagged,
       lat, lng, rating, open_hours, is_open, price_band
FROM restaurants
WHERE id = $1;

-- name: ListRestaurantsByCity :many
SELECT id, name, city, cuisine, description_sanitized, injection_flagged,
       lat, lng, rating, open_hours, is_open, price_band
FROM restaurants
WHERE ($1::text = '' OR LOWER(city) = LOWER($1))
  AND ($2::text = '' OR LOWER(cuisine) = LOWER($2))
  AND ($3::boolean = FALSE OR is_open = TRUE)
  AND ($4::double precision = 0 OR rating >= $4)
ORDER BY rating DESC, id ASC;

-- name: GetCityCentroid :one
SELECT
    COALESCE(AVG(lat), 0)::double precision AS avg_lat,
    COALESCE(AVG(lng), 0)::double precision AS avg_lng,
    COUNT(*)::bigint AS restaurant_count
FROM restaurants
WHERE LOWER(city) = LOWER($1);

-- name: ListDistinctCities :many
SELECT DISTINCT city FROM restaurants ORDER BY city ASC;

-- name: CountRestaurantsStats :one
SELECT
    COUNT(*)::bigint AS total,
    COUNT(*) FILTER (WHERE injection_flagged)::bigint AS injection_flagged,
    COUNT(*) FILTER (WHERE NOT is_open)::bigint AS closed_count
FROM restaurants;
