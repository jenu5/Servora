CREATE TABLE sanremo_orders (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), model TEXT NOT NULL,
 variant TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 999),
 notes TEXT NOT NULL, delivery_day TEXT NOT NULL, updated TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1, ordered_at TEXT NOT NULL DEFAULT ''
);
