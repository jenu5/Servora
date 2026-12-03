ALTER TABLE documents ADD COLUMN machine_order_id TEXT REFERENCES machine_orders(id);
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN machine_order_revision INTEGER;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN order_snapshot TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX documents_machine_order_quote ON documents(machine_order_id,machine_order_revision) WHERE kind='Offerte';
