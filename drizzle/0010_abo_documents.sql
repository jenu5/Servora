ALTER TABLE documents ADD COLUMN abo_snapshot TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN contract_start TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN contract_end TEXT NOT NULL DEFAULT '';
