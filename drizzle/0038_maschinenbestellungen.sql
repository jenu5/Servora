CREATE TABLE machine_orders (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL CHECK(family IN ('BW4','BW4c')),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  payload TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX machine_orders_customer ON machine_orders(customer_id,updated);
