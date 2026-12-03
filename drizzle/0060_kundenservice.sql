CREATE TABLE cs_sites(id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), name TEXT NOT NULL, address TEXT NOT NULL, access_note TEXT NOT NULL, delivery_note TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX cs_sites_customer ON cs_sites(customer_id);
--> statement-breakpoint
CREATE TABLE cs_contacts(id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), site_id TEXT REFERENCES cs_sites(id), name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE cs_machine_site(machine_id TEXT PRIMARY KEY REFERENCES machines(id) ON DELETE CASCADE, site_id TEXT NOT NULL REFERENCES cs_sites(id));
--> statement-breakpoint
CREATE TABLE cs_history(id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), machine_id TEXT REFERENCES machines(id), channel TEXT NOT NULL, note TEXT NOT NULL, employee TEXT NOT NULL, created TEXT NOT NULL, owner TEXT NOT NULL, due TEXT NOT NULL, done TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE INDEX cs_history_customer ON cs_history(customer_id,created);
--> statement-breakpoint
CREATE TABLE cs_quotes(document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE, days INTEGER NOT NULL DEFAULT 7 CHECK(days BETWEEN 1 AND 365), sent TEXT NOT NULL DEFAULT '', due TEXT NOT NULL DEFAULT '', done TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE VIEW cs_swiss_day AS SELECT date('now', CASE WHEN datetime('now')>=datetime(date('now','start of year','+3 months','-7 days','weekday 0'),'+1 hour') AND datetime('now')<datetime(date('now','start of year','+10 months','-7 days','weekday 0'),'+1 hour') THEN '+2 hours' ELSE '+1 hour' END) AS today;
--> statement-breakpoint
INSERT INTO cs_quotes(document_id,sent,due) SELECT id,day,date(day,'+7 days') FROM (SELECT d.id,coalesce(date((SELECT max(created) FROM document_emails WHERE document_id=d.id AND state='accepted')),date(d.created),(SELECT today FROM cs_swiss_day)) AS day FROM documents d WHERE kind='Offerte' AND status='Versendet');
--> statement-breakpoint
CREATE TRIGGER cs_quote_insert AFTER INSERT ON documents WHEN NEW.kind='Offerte' AND NEW.status='Versendet' BEGIN
 INSERT INTO cs_quotes(document_id,sent,due) VALUES(NEW.id,(SELECT today FROM cs_swiss_day),date((SELECT today FROM cs_swiss_day),'+7 days'));
END;
--> statement-breakpoint
CREATE TRIGGER cs_quote_send AFTER UPDATE OF status ON documents WHEN NEW.kind='Offerte' AND NEW.status='Versendet' AND OLD.status<>NEW.status BEGIN
 INSERT INTO cs_quotes(document_id,sent,due) VALUES(NEW.id,(SELECT today FROM cs_swiss_day),date((SELECT today FROM cs_swiss_day),'+7 days')) ON CONFLICT(document_id) DO UPDATE SET sent=excluded.sent,due=date(excluded.sent,'+'||cs_quotes.days||' days'),done='';
END;
--> statement-breakpoint
CREATE TABLE cs_qr(machine_id TEXT PRIMARY KEY REFERENCES machines(id) ON DELETE CASCADE, customer_id TEXT NOT NULL REFERENCES customers(id), token TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TRIGGER cs_machine_transfer AFTER UPDATE OF customer_id ON machines WHEN NEW.customer_id<>OLD.customer_id BEGIN
 DELETE FROM cs_qr WHERE machine_id=NEW.id;
 DELETE FROM cs_machine_site WHERE machine_id=NEW.id;
END;
--> statement-breakpoint
CREATE TABLE cs_submissions(machine_id TEXT NOT NULL REFERENCES machines(id), nonce TEXT NOT NULL, job_id TEXT NOT NULL UNIQUE REFERENCES jobs(id), created TEXT NOT NULL, PRIMARY KEY(machine_id,nonce));
--> statement-breakpoint
CREATE INDEX cs_submission_rate ON cs_submissions(machine_id,created);
--> statement-breakpoint
CREATE TRIGGER cs_public_limit BEFORE INSERT ON cs_submissions WHEN (SELECT count(*) FROM cs_submissions WHERE machine_id=NEW.machine_id AND created>strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour'))>=8 BEGIN SELECT RAISE(ABORT,'CS_LIMIT'); END;
--> statement-breakpoint
CREATE TABLE cs_integrations(id TEXT PRIMARY KEY, kind TEXT NOT NULL, outcome TEXT NOT NULL, detail TEXT NOT NULL, created TEXT NOT NULL, retry TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE INDEX cs_integration_latest ON cs_integrations(kind,created);
