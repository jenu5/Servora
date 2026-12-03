ALTER TABLE machine_orders ADD COLUMN advice_version TEXT;
--> statement-breakpoint
ALTER TABLE machine_orders ADD COLUMN ordered_at TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX order_from_advice ON machine_orders(customer_id,advice_version) WHERE advice_version IS NOT NULL;
