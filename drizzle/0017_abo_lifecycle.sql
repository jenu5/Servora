ALTER TABLE documents ADD COLUMN cancelled_on TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN ends_on TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE documents SET ends_on=contract_end WHERE kind='Abovertrag' AND status='Gekündigt';
--> statement-breakpoint
INSERT INTO documents(id,kind,status,customer_id,machine_id,source_id,customer_name,address,lines,vat,discount_mode,discount_value,discount_cents,created)
SELECT lower(hex(randomblob(16))),'Rechnung','Entwurf',customer_id,machine_id,id,customer_name,address,lines,vat,discount_mode,discount_value,discount_cents,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM documents AS d
WHERE kind='Abovertrag' AND (status='Aktiv' OR accepted_at<>'') AND NOT EXISTS(SELECT 1 FROM documents AS r WHERE r.source_id=d.id)
ON CONFLICT(source_id) DO NOTHING;
--> statement-breakpoint
-- In Zurich, summer time starts and ends at 01:00 UTC on the last Sunday
-- of March and October. A cancelled contract covers its final local day.
CREATE VIEW reserved_abo_machines AS
WITH zurich AS (
 SELECT date('now',CASE WHEN datetime('now') >= datetime('now','start of year','+3 months','-7 days','weekday 0','+1 hour')
                         AND datetime('now') < datetime('now','start of year','+10 months','-7 days','weekday 0','+1 hour')
                        THEN '+2 hours' ELSE '+1 hour' END) AS today
)
SELECT id,machine_id FROM documents,zurich
WHERE kind='Abovertrag' AND (status='Aktiv' OR (status='Gekündigt' AND ends_on>=today));
--> statement-breakpoint
CREATE TRIGGER prevent_second_abo_insert BEFORE INSERT ON documents
WHEN NEW.kind='Abovertrag' AND EXISTS(SELECT 1 FROM reserved_abo_machines WHERE machine_id=NEW.machine_id)
BEGIN SELECT RAISE(ABORT,'PKS_ABO_EXISTS'); END;
--> statement-breakpoint
CREATE TRIGGER prevent_second_abo_acceptance BEFORE UPDATE ON documents
WHEN NEW.kind='Abovertrag' AND NEW.status='Aktiv' AND OLD.status<>'Aktiv' AND EXISTS(SELECT 1 FROM reserved_abo_machines WHERE machine_id=NEW.machine_id AND id<>NEW.id)
BEGIN SELECT RAISE(ABORT,'PKS_ABO_EXISTS'); END;
