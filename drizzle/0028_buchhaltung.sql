ALTER TABLE documents ADD COLUMN service_from TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN service_until TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN offer_until TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TRIGGER document_service_dates AFTER INSERT ON documents
WHEN NEW.kind IN ('Rechnung','Gutschrift') AND NEW.service_from=''
BEGIN
 UPDATE documents SET service_from=coalesce((SELECT nullif(service_from,'') FROM documents WHERE id=NEW.source_id),(SELECT nullif(contract_start,'') FROM documents WHERE id=NEW.source_id AND kind='Abovertrag'),(SELECT nullif(service_date,'') FROM jobs WHERE id=NEW.job_id),''),
 service_until=coalesce((SELECT nullif(service_until,'') FROM documents WHERE id=NEW.source_id),(SELECT nullif(contract_end,'') FROM documents WHERE id=NEW.source_id AND kind='Abovertrag'),'') WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TABLE accounting_revisions(id INTEGER PRIMARY KEY,document_id TEXT NOT NULL,recorded_at TEXT NOT NULL,prior_document TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX accounting_revisions_by_doc ON accounting_revisions(document_id,id);
--> statement-breakpoint
CREATE TRIGGER record_issued_revision BEFORE UPDATE ON documents
WHEN OLD.kind IN ('Rechnung','Offerte','Gutschrift') AND OLD.status<>'Entwurf' AND (
 OLD.kind IS NOT NEW.kind OR
 OLD.status IS NOT NEW.status OR
 OLD.customer_id IS NOT NEW.customer_id OR
 OLD.machine_id IS NOT NEW.machine_id OR
 OLD.job_id IS NOT NEW.job_id OR
 OLD.source_id IS NOT NEW.source_id OR
 OLD.customer_name IS NOT NEW.customer_name OR
 OLD.address IS NOT NEW.address OR
 OLD.lines IS NOT NEW.lines OR
 OLD.vat IS NOT NEW.vat OR
 OLD.discount_mode IS NOT NEW.discount_mode OR
 OLD.discount_value IS NOT NEW.discount_value OR
 OLD.discount_cents IS NOT NEW.discount_cents OR
 OLD.created IS NOT NEW.created OR
 OLD.invoice_date IS NOT NEW.invoice_date OR
 OLD.payment_days IS NOT NEW.payment_days OR
 OLD.paid_cents IS NOT NEW.paid_cents OR
 OLD.paid_on IS NOT NEW.paid_on OR
 OLD.service_from IS NOT NEW.service_from OR
 OLD.service_until IS NOT NEW.service_until OR
 OLD.offer_until IS NOT NEW.offer_until OR
 OLD.abo_snapshot IS NOT NEW.abo_snapshot OR
 OLD.contract_start IS NOT NEW.contract_start OR
 OLD.contract_end IS NOT NEW.contract_end
) BEGIN
 INSERT INTO accounting_revisions(document_id,recorded_at,prior_document) VALUES(OLD.id,strftime('%Y-%m-%dT%H:%M:%fZ','now'),json_object(
 'id',OLD.id,
 'kind',OLD.kind,
 'status',OLD.status,
 'customer_id',OLD.customer_id,
 'machine_id',OLD.machine_id,
 'job_id',OLD.job_id,
 'source_id',OLD.source_id,
 'customer_name',OLD.customer_name,
 'address',OLD.address,
 'lines',OLD.lines,
 'vat',OLD.vat,
 'discount_mode',OLD.discount_mode,
 'discount_value',OLD.discount_value,
 'discount_cents',OLD.discount_cents,
 'created',OLD.created,
 'invoice_date',OLD.invoice_date,
 'payment_days',OLD.payment_days,
 'paid_cents',OLD.paid_cents,
 'paid_on',OLD.paid_on,
 'service_from',OLD.service_from,
 'service_until',OLD.service_until,
 'offer_until',OLD.offer_until,
 'abo_snapshot',OLD.abo_snapshot,
 'contract_start',OLD.contract_start,
 'contract_end',OLD.contract_end
 ));
END;
