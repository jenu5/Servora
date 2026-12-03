ALTER TABLE vehicle_stock ADD COLUMN target_quantity INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE vehicle_stock SET target_quantity=quantity;
--> statement-breakpoint
ALTER TABLE vehicle_moves ADD COLUMN booking_key TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX vehicle_booking_key ON vehicle_moves(booking_key);
