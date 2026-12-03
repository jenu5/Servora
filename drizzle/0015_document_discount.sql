ALTER TABLE documents ADD COLUMN discount_mode TEXT NOT NULL DEFAULT 'Prozent';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN discount_value REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;
