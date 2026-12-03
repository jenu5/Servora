CREATE TABLE push_identity (id INTEGER PRIMARY KEY, jwk TEXT NOT NULL, public_key TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE push_devices (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, auth TEXT NOT NULL, p256dh TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE push_delivery (id INTEGER PRIMARY KEY AUTOINCREMENT, endpoint TEXT NOT NULL REFERENCES push_devices(endpoint) ON DELETE CASCADE, kind TEXT NOT NULL, lease INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT (unixepoch()));
--> statement-breakpoint
CREATE TRIGGER push_new_fault AFTER INSERT ON jobs WHEN NEW.type='Störung' BEGIN
 INSERT INTO push_delivery(endpoint,kind) SELECT endpoint,'faults' FROM push_devices;
END;
--> statement-breakpoint
CREATE TRIGGER push_submit_report AFTER UPDATE OF review_state ON jobs WHEN NEW.review_state='Zur Prüfung' AND OLD.review_state IS NOT NEW.review_state BEGIN
 INSERT INTO push_delivery(endpoint,kind) SELECT endpoint,'review' FROM push_devices;
END;
