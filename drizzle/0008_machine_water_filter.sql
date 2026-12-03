ALTER TABLE machines ADD COLUMN filter_model TEXT NOT NULL DEFAULT '' CHECK(filter_model IN ('','C300','C500','C1100'));
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN total_hardness REAL CHECK(total_hardness IS NULL OR total_hardness>=0);
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN carbonate_hardness REAL CHECK(carbonate_hardness IS NULL OR carbonate_hardness>=0);
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN filter_bypass INTEGER CHECK(filter_bypass IS NULL OR filter_bypass IN (10,20,30,40,50,60,70,80,90));
--> statement-breakpoint
ALTER TABLE machines ADD COLUMN filter_capacity INTEGER CHECK(filter_capacity IS NULL OR filter_capacity>=0);
