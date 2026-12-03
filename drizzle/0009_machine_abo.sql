ALTER TABLE machines ADD COLUMN abo_family TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN abo_variant TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN abo_mode TEXT NOT NULL DEFAULT 'Standard' CHECK(abo_mode IN ('Standard','Vollservice'));
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN abo_addons TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN abo_annual_price INTEGER CHECK(abo_annual_price IS NULL OR abo_annual_price>=0);
