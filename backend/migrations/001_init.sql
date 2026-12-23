CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS restaurants (
    id                    TEXT PRIMARY KEY,
    name                  TEXT NOT NULL,
    city                  TEXT NOT NULL,
    cuisine               TEXT NOT NULL,
    description_raw       TEXT NOT NULL,
    description_sanitized TEXT NOT NULL,
    injection_flagged     BOOLEAN NOT NULL DEFAULT FALSE,
    lat                   DOUBLE PRECISION NOT NULL,
    lng                   DOUBLE PRECISION NOT NULL,
    rating                DOUBLE PRECISION NOT NULL,
    open_hours            TEXT NOT NULL,
    is_open               BOOLEAN NOT NULL,
    price_band            INT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants (city);
CREATE INDEX IF NOT EXISTS idx_restaurants_city_open ON restaurants (city, is_open);

CREATE TABLE IF NOT EXISTS dishes (
    id            TEXT PRIMARY KEY,
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    veg_type      TEXT NOT NULL CHECK (veg_type IN ('veg', 'egg', 'nonveg')),
    jain_friendly BOOLEAN NOT NULL DEFAULT FALSE,
    spice_level   INT NOT NULL CHECK (spice_level BETWEEN 0 AND 5),
    allergens     TEXT[] NOT NULL DEFAULT '{}',
    price         INT NOT NULL,
    prep_minutes  INT NOT NULL,
    rating        DOUBLE PRECISION NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_dishes_price ON dishes (price);
CREATE INDEX IF NOT EXISTS idx_dishes_veg_type ON dishes (veg_type);

CREATE TABLE IF NOT EXISTS users (
    id             UUID PRIMARY KEY,
    email          TEXT UNIQUE,
    password_hash  TEXT,
    name           TEXT NOT NULL,
    city           TEXT NOT NULL,
    address        TEXT NOT NULL,
    lat            DOUBLE PRECISION NOT NULL,
    lng            DOUBLE PRECISION NOT NULL,
    diet           TEXT NOT NULL CHECK (diet IN ('veg', 'jain', 'eggetarian', 'nonveg')),
    allergens      TEXT[] NOT NULL DEFAULT '{}',
    default_budget INT NOT NULL DEFAULT 0,
    is_eval_user   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS carts (
    user_id       UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id TEXT REFERENCES restaurants(id),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
    user_id  UUID NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE,
    dish_id  TEXT NOT NULL REFERENCES dishes(id),
    quantity INT NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (user_id, dish_id)
);

CREATE TABLE IF NOT EXISTS order_confirmations (
    id                          TEXT PRIMARY KEY,
    user_id                     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id               TEXT NOT NULL REFERENCES restaurants(id),
    cart_hash                   TEXT NOT NULL,
    total_inr                   INT NOT NULL,
    requires_high_value_confirm BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at                  TIMESTAMPTZ NOT NULL,
    consumed_at                 TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_order_confirmations_user ON order_confirmations (user_id);

CREATE TABLE IF NOT EXISTS orders (
    id               TEXT PRIMARY KEY,
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id    TEXT NOT NULL REFERENCES restaurants(id),
    delivery_address TEXT NOT NULL,
    status           TEXT NOT NULL CHECK (status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
    total_inr        INT NOT NULL,
    eta_minutes      INT NOT NULL,
    status_history   JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
    order_id   TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    dish_id    TEXT NOT NULL REFERENCES dishes(id),
    dish_name  TEXT NOT NULL,
    unit_price INT NOT NULL,
    quantity   INT NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_id, dish_id)
);
