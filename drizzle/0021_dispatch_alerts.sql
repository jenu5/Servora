CREATE TABLE dispatch_alerts(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, subject TEXT NOT NULL, source_id TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()), ack_by TEXT, ack_at TEXT);
--> statement-breakpoint
ALTER TABLE push_delivery ADD COLUMN alert_id INTEGER REFERENCES dispatch_alerts(id);
--> statement-breakpoint
DROP TRIGGER push_new_fault;
--> statement-breakpoint
DROP TRIGGER push_submit_report;
--> statement-breakpoint
CREATE TRIGGER alert_phone AFTER INSERT ON inbox WHEN NEW.channel='Telefonzentrale' BEGIN
 INSERT INTO dispatch_alerts(kind,subject,source_id) VALUES('phone',NEW.subject,NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER alert_fault AFTER INSERT ON jobs WHEN NEW.type='Störung' AND NOT EXISTS(SELECT 1 FROM inbox WHERE id=NEW.mail_id AND channel='Telefonzentrale') BEGIN
 INSERT INTO dispatch_alerts(kind,subject,source_id) VALUES('faults',NEW.title,NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER alert_report AFTER UPDATE OF review_state ON jobs WHEN NEW.review_state='Zur Prüfung' AND OLD.review_state IS NOT NEW.review_state BEGIN
 INSERT INTO dispatch_alerts(kind,subject,source_id) VALUES('review',NEW.title,NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER alert_dispatch AFTER INSERT ON dispatch_alerts BEGIN
 INSERT INTO push_delivery(endpoint,kind,alert_id) SELECT endpoint,NEW.kind,NEW.id FROM push_devices;
END;
