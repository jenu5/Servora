ALTER TABLE jobs ADD COLUMN customer_wishes TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN general_notes TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN pikett INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE photos ADD COLUMN category TEXT NOT NULL DEFAULT 'Sonstiges';
--> statement-breakpoint
ALTER TABLE inbox ADD COLUMN channel TEXT NOT NULL DEFAULT 'Info-E-Mail';
--> statement-breakpoint
CREATE TABLE duty_shifts (
 id TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id),
 start TEXT NOT NULL, end TEXT NOT NULL, notes TEXT NOT NULL
);
