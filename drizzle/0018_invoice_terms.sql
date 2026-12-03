ALTER TABLE documents ADD COLUMN invoice_date TEXT;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN payment_days INTEGER NOT NULL DEFAULT 30 CHECK(payment_days BETWEEN 10 AND 30);
--> statement-breakpoint
UPDATE documents SET invoice_date=date(created,CASE WHEN datetime(created)>=datetime(created,'start of year','+3 months','-7 days','weekday 0','+1 hour') AND datetime(created)<datetime(created,'start of year','+10 months','-7 days','weekday 0','+1 hour') THEN '+2 hours' ELSE '+1 hour' END) WHERE kind='Rechnung';
--> statement-breakpoint
CREATE TABLE invoice_reminders(invoice_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,available_on TEXT NOT NULL);
--> statement-breakpoint
INSERT INTO invoice_reminders(invoice_id,available_on) SELECT id,date(invoice_date,'+'||(payment_days+1)||' days') FROM documents WHERE kind='Rechnung' AND status='Offen' AND invoice_date IS NOT NULL 
 ON CONFLICT(invoice_id) DO UPDATE SET available_on=excluded.available_on;
--> statement-breakpoint
CREATE TRIGGER invoice_terms_insert AFTER INSERT ON documents WHEN NEW.kind='Rechnung' BEGIN UPDATE documents SET invoice_date=COALESCE(NEW.invoice_date,date(NEW.created,CASE WHEN datetime(NEW.created)>=datetime(NEW.created,'start of year','+3 months','-7 days','weekday 0','+1 hour') AND datetime(NEW.created)<datetime(NEW.created,'start of year','+10 months','-7 days','weekday 0','+1 hour') THEN '+2 hours' ELSE '+1 hour' END)) WHERE id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER invoice_reminder_update AFTER UPDATE OF status,invoice_date,payment_days ON documents WHEN NEW.kind='Rechnung' BEGIN INSERT INTO invoice_reminders(invoice_id,available_on) SELECT id,date(invoice_date,'+'||(payment_days+1)||' days') FROM documents WHERE kind='Rechnung' AND status='Offen' AND invoice_date IS NOT NULL AND id=NEW.id
 ON CONFLICT(invoice_id) DO UPDATE SET available_on=excluded.available_on; END;
