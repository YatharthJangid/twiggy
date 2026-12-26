CREATE TABLE IF NOT EXISTS group_carts (
    code          TEXT PRIMARY KEY,
    host_user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
    city          TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'LOCKED', 'ORDERED', 'CLOSED')),
    order_id      TEXT REFERENCES orders(id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_group_carts_host ON group_carts (host_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS group_cart_items (
    id               UUID PRIMARY KEY,
    group_code       TEXT NOT NULL REFERENCES group_carts(code) ON DELETE CASCADE,
    participant_name TEXT NOT NULL,
    dish_id          TEXT NOT NULL REFERENCES dishes(id),
    quantity         INT NOT NULL CHECK (quantity > 0),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_group_cart_items_unique
    ON group_cart_items (group_code, LOWER(participant_name), dish_id);

CREATE INDEX IF NOT EXISTS idx_group_cart_items_group ON group_cart_items (group_code);
