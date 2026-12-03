CREATE TABLE sales_opportunities (
 id TEXT PRIMARY KEY, identity_key TEXT NOT NULL UNIQUE, customer_id TEXT REFERENCES customers(id),
 name TEXT NOT NULL, region TEXT NOT NULL DEFAULT '', sector TEXT NOT NULL DEFAULT '',
 website TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL, reason TEXT NOT NULL, campaign TEXT NOT NULL DEFAULT '', referrer TEXT NOT NULL DEFAULT '',
 phase TEXT NOT NULL CHECK(phase IN ('Potenzial','Kontaktiert','Interesse','Offerte','Gewonnen','Verloren')),
 value_cents INTEGER NOT NULL DEFAULT 0 CHECK(value_cents>=0), due TEXT NOT NULL DEFAULT '',
 occasion TEXT NOT NULL DEFAULT '', draft TEXT NOT NULL DEFAULT '', created TEXT NOT NULL,
 won_on TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE INDEX sales_due ON sales_opportunities(phase,due);
--> statement-breakpoint
CREATE TABLE sales_contact_blocks(company_key TEXT PRIMARY KEY);
