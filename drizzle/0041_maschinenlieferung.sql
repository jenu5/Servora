ALTER TABLE jobs ADD COLUMN sale_quote TEXT REFERENCES documents(id);
--> statement-breakpoint
CREATE UNIQUE INDEX installation_quote ON jobs(sale_quote) WHERE sale_quote IS NOT NULL;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN delivery_quote TEXT REFERENCES documents(id);
--> statement-breakpoint
CREATE UNIQUE INDEX machine_delivery_quote ON documents(delivery_quote) WHERE delivery_quote IS NOT NULL;
--> statement-breakpoint
DROP TRIGGER create_dispatch_invoice_insert;
--> statement-breakpoint
CREATE TRIGGER create_dispatch_invoice_insert AFTER INSERT ON documents
 WHEN NEW.delivery_quote IS NULL AND NEW.kind='Lieferschein' AND NEW.status IN ('Versendet','Übergeben')
 BEGIN
 SELECT CASE WHEN NEW.delivery_method IN ('Post','Kurier') AND NEW.postage_gross IS NULL THEN RAISE(ABORT,'PKS_MISSING_POSTAGE') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=NEW.id AND price IS NULL) THEN RAISE(ABORT,'PKS_MISSING_SALE_PRICE') END;
 INSERT INTO documents(id,kind,status,customer_id,machine_id,source_id,customer_name,address,lines,vat,created)
 SELECT lower(hex(randomblob(16))),'Rechnung','Entwurf',NEW.customer_id,NEW.machine_id,NEW.id,NEW.customer_name,
 (SELECT address FROM customers WHERE id=NEW.customer_id),
 (SELECT json_group_array(json_object('label',label,'qty',qty,'price',price)) FROM
 (SELECT label,qty,price FROM shipment_billing_lines WHERE slip=NEW.id ORDER BY pos)),810,strftime('%Y-%m-%dT%H:%M:%fZ','now');
 END;
--> statement-breakpoint
DROP TRIGGER create_dispatch_invoice_update;
--> statement-breakpoint
CREATE TRIGGER create_dispatch_invoice_update AFTER UPDATE OF status ON documents
 WHEN NEW.delivery_quote IS NULL AND NEW.kind='Lieferschein' AND NEW.status IN ('Versendet','Übergeben') AND OLD.status='Entwurf'
 BEGIN
 SELECT CASE WHEN NEW.delivery_method IN ('Post','Kurier') AND NEW.postage_gross IS NULL THEN RAISE(ABORT,'PKS_MISSING_POSTAGE') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=NEW.id AND price IS NULL) THEN RAISE(ABORT,'PKS_MISSING_SALE_PRICE') END;
 INSERT INTO documents(id,kind,status,customer_id,machine_id,source_id,customer_name,address,lines,vat,created)
 SELECT lower(hex(randomblob(16))),'Rechnung','Entwurf',NEW.customer_id,NEW.machine_id,NEW.id,NEW.customer_name,
 (SELECT address FROM customers WHERE id=NEW.customer_id),
 (SELECT json_group_array(json_object('label',label,'qty',qty,'price',price)) FROM
 (SELECT label,qty,price FROM shipment_billing_lines WHERE slip=NEW.id ORDER BY pos)),810,strftime('%Y-%m-%dT%H:%M:%fZ','now');
 END;
--> statement-breakpoint
DROP VIEW missing_delivery_drafts;
--> statement-breakpoint
CREATE VIEW missing_delivery_drafts AS
 SELECT d.id AS source_id,d.customer_id,d.machine_id,d.customer_name,c.address,
 (SELECT json_group_array(json_object('label',label,'qty',qty,'price',price)) FROM
 (SELECT label,qty,price FROM shipment_billing_lines WHERE slip=d.id ORDER BY pos)) AS lines
 FROM documents d JOIN customers c ON c.id=d.customer_id
 WHERE d.delivery_quote IS NULL AND d.kind='Lieferschein' AND d.status IN ('Versendet','Übergeben')
 AND NOT EXISTS(SELECT 1 FROM documents i WHERE i.source_id=d.id)
 AND (d.delivery_method NOT IN ('Post','Kurier') OR d.postage_gross IS NOT NULL)
 AND EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=d.id AND pos=0)
 AND NOT EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=d.id AND price IS NULL);
--> statement-breakpoint
CREATE TRIGGER machine_invoice_requires_report BEFORE INSERT ON documents
 WHEN NEW.kind='Rechnung' AND EXISTS(SELECT 1 FROM documents WHERE id=NEW.source_id AND kind='Offerte' AND machine_order_id IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM jobs j JOIN documents slip ON slip.delivery_quote=j.sale_quote WHERE j.sale_quote=NEW.source_id AND j.id=NEW.job_id AND j.review_state='Freigegeben' AND slip.status='Übergeben')
 BEGIN SELECT RAISE(ABORT,'PKS_INSTALLATION_PENDING'); END;
