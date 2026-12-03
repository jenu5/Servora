ALTER TABLE documents ADD COLUMN accepted_at TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN accepted_via TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE document_emails ADD COLUMN acceptance_code TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX document_email_acceptance_code ON document_emails(acceptance_code);
--> statement-breakpoint
CREATE TRIGGER invoice_accepted_contract AFTER UPDATE ON documents
WHEN NEW.kind='Abovertrag' AND NEW.status='Aktiv' AND (NEW.accepted_at<>'' OR OLD.status<>'Aktiv') AND OLD.accepted_at=''
BEGIN
 UPDATE documents SET accepted_at=CASE WHEN NEW.accepted_at='' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NEW.accepted_at END,
 accepted_via=CASE WHEN NEW.accepted_via='' THEN 'Manuell' ELSE NEW.accepted_via END WHERE id=NEW.id;
 INSERT INTO documents(id,kind,status,customer_id,machine_id,source_id,customer_name,address,lines,vat,discount_mode,discount_value,discount_cents,created)
 VALUES(lower(hex(randomblob(16))),'Rechnung','Entwurf',NEW.customer_id,NEW.machine_id,NEW.id,NEW.customer_name,NEW.address,NEW.lines,NEW.vat,NEW.discount_mode,NEW.discount_value,NEW.discount_cents,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
 ON CONFLICT(source_id) DO NOTHING;
END;
--> statement-breakpoint
CREATE TRIGGER invalidate_changed_abo_reply AFTER UPDATE ON documents
WHEN NEW.kind='Abovertrag' AND (OLD.contract_start<>NEW.contract_start OR OLD.contract_end<>NEW.contract_end OR OLD.discount_value<>NEW.discount_value OR OLD.discount_mode<>NEW.discount_mode OR OLD.vat<>NEW.vat OR OLD.lines<>NEW.lines OR OLD.customer_id<>NEW.customer_id OR OLD.machine_id IS NOT NEW.machine_id OR OLD.abo_snapshot<>NEW.abo_snapshot)
BEGIN
 UPDATE document_emails SET acceptance_code=NULL WHERE document_id=NEW.id;
END;
