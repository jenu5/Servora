CREATE TABLE portfolio_files(id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id),machine_id TEXT REFERENCES machines(id),category TEXT NOT NULL CHECK(category IN ('Arbeitsrapport','Offerte','Rechnung','Abo-Dokument','Foto','Sonstiges')),filename TEXT NOT NULL,content_type TEXT NOT NULL,data TEXT NOT NULL,created TEXT NOT NULL,employee TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX portfolio_customer ON portfolio_files(customer_id,machine_id,category);
