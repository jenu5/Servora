ALTER TABLE documents ADD COLUMN postage_service TEXT;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN postage_weight INTEGER;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN postage_gross INTEGER;
--> statement-breakpoint
CREATE VIEW shipment_billing_lines AS
 SELECT d.id AS slip, CAST(i.key AS INTEGER) AS pos, json_extract(i.value,'$.label') AS label,
 json_extract(i.value,'$.qty') AS qty, coalesce(json_extract(i.value,'$.bill_price'),s.sale) AS price
 FROM documents d JOIN json_each(d.lines) i
 LEFT JOIN stock s ON s.sku || ' – ' || s.name = json_extract(i.value,'$.label') COLLATE NOCASE
 WHERE d.kind='Lieferschein'
 UNION ALL
 SELECT id,1000,'Porto · ' || coalesce(postage_service,delivery_method),1,CAST(round(postage_gross*1000.0/1081) AS INTEGER)
 FROM documents WHERE kind='Lieferschein' AND postage_gross>0;
--> statement-breakpoint
CREATE TRIGGER create_dispatch_invoice_insert AFTER INSERT ON documents
 WHEN NEW.kind='Lieferschein' AND NEW.status IN ('Versendet','Übergeben')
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
CREATE TRIGGER create_dispatch_invoice_update AFTER UPDATE OF status ON documents
 WHEN NEW.kind='Lieferschein' AND NEW.status IN ('Versendet','Übergeben') AND OLD.status='Entwurf'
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
CREATE TRIGGER billed_delivery_locked BEFORE UPDATE ON documents
 WHEN OLD.kind='Lieferschein' AND EXISTS(SELECT 1 FROM documents WHERE source_id=OLD.id AND kind='Rechnung')
 BEGIN SELECT RAISE(ABORT,'PKS_BILLED_DELIVERY'); END;
