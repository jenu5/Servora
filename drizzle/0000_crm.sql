CREATE TABLE customers (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL, email TEXT NOT NULL,
 phone TEXT NOT NULL, address TEXT NOT NULL, notes TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX customer_email_idx ON customers(email);
--> statement-breakpoint
CREATE TABLE machines (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), brand TEXT NOT NULL,
 model TEXT NOT NULL, serial TEXT NOT NULL UNIQUE, location TEXT NOT NULL, installed TEXT NOT NULL,
 service_due TEXT NOT NULL, warranty TEXT NOT NULL, notes TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE staff (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
 role TEXT NOT NULL, region TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE inbox (
 id TEXT PRIMARY KEY, external_id TEXT NOT NULL UNIQUE, sender TEXT NOT NULL,
 subject TEXT NOT NULL, body TEXT NOT NULL, received TEXT NOT NULL, category TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE jobs (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL, priority TEXT NOT NULL,
 customer_id TEXT REFERENCES customers(id), machine_id TEXT REFERENCES machines(id),
 staff_id TEXT REFERENCES staff(id), mail_id TEXT UNIQUE REFERENCES inbox(id),
 address TEXT NOT NULL, phone TEXT NOT NULL, detail TEXT NOT NULL, start TEXT NOT NULL,
 duration INTEGER NOT NULL, report TEXT NOT NULL, minutes INTEGER NOT NULL, parts TEXT NOT NULL,
 created TEXT NOT NULL, calendar_id TEXT NOT NULL DEFAULT '', calendar_user TEXT NOT NULL DEFAULT '',
 calendar_state TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE documents (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL, customer_id TEXT NOT NULL REFERENCES customers(id),
 job_id TEXT REFERENCES jobs(id), source_id TEXT UNIQUE REFERENCES documents(id), customer_name TEXT NOT NULL,
 address TEXT NOT NULL, lines TEXT NOT NULL, vat INTEGER NOT NULL, created TEXT NOT NULL
);
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN review_state TEXT NOT NULL DEFAULT 'Entwurf';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN review_note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE stock (
 id TEXT PRIMARY KEY, sku TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
 purchase INTEGER NOT NULL, sale INTEGER NOT NULL, quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity>=0),
 minimum INTEGER NOT NULL, location TEXT NOT NULL, supplier TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE stock_moves (
 id TEXT PRIMARY KEY, stock_id TEXT NOT NULL REFERENCES stock(id), job_id TEXT REFERENCES jobs(id),
 delta INTEGER NOT NULL, reason TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(stock_id,job_id)
);
--> statement-breakpoint
CREATE TRIGGER apply_stock_move AFTER INSERT ON stock_moves BEGIN
 UPDATE stock SET quantity=quantity+NEW.delta WHERE id=NEW.stock_id;
END;
--> statement-breakpoint
CREATE TABLE job_parts (
 job_id TEXT NOT NULL REFERENCES jobs(id), stock_id TEXT NOT NULL REFERENCES stock(id),
 qty INTEGER NOT NULL CHECK(qty>0), label TEXT NOT NULL, price INTEGER NOT NULL, PRIMARY KEY(job_id,stock_id)
);
--> statement-breakpoint
CREATE TABLE photos (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id), caption TEXT NOT NULL,
 data TEXT NOT NULL, created TEXT NOT NULL
);
--> statement-breakpoint
ALTER TABLE customers ADD COLUMN bexio_id TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX customers_bexio_id ON customers(bexio_id);
--> statement-breakpoint
CREATE TABLE time_entries (
 id TEXT PRIMARY KEY, employee TEXT NOT NULL, customer_id TEXT REFERENCES customers(id),
 job_id TEXT REFERENCES jobs(id), activity TEXT NOT NULL, start TEXT NOT NULL, end TEXT
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_running_clock ON time_entries(employee) WHERE end IS NULL;
