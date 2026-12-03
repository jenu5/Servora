DROP TRIGGER create_dispatch_invoice_insert;
--> statement-breakpoint
CREATE TRIGGER create_dispatch_invoice_insert AFTER INSERT ON documents
 WHEN NEW.delivery_quote IS NULL AND NEW.kind='Lieferschein' AND NEW.status IN ('Versendet','Übergeben')
 BEGIN
 SELECT CASE WHEN NEW.delivery_method IN ('Post','Kurier') AND NEW.postage_gross IS NULL THEN RAISE(ABORT,'PKS_MISSING_POSTAGE') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=NEW.id AND price IS NULL) THEN RAISE(ABORT,'PKS_MISSING_SALE_PRICE') END;
 INSERT INTO documents(id,kind,status,customer_id,machine_id,source_id,customer_name,address,lines,vat,discount_mode,discount_value,discount_cents,created)
 SELECT lower(hex(randomblob(16))),'Rechnung','Entwurf',NEW.customer_id,NEW.machine_id,NEW.id,NEW.customer_name,
 (SELECT address FROM customers WHERE id=NEW.customer_id),
 (SELECT json_group_array(json_object('label',label,'qty',qty,'price',price)) FROM
 (SELECT label,qty,price FROM shipment_billing_lines WHERE slip=NEW.id ORDER BY pos)),coalesce(NEW.shop_vat,810),NEW.discount_mode,NEW.discount_value,NEW.discount_cents,strftime('%Y-%m-%dT%H:%M:%fZ','now');
 END;
--> statement-breakpoint
DROP TRIGGER create_dispatch_invoice_update;
--> statement-breakpoint
CREATE TRIGGER create_dispatch_invoice_update AFTER UPDATE OF status ON documents
 WHEN NEW.delivery_quote IS NULL AND NEW.kind='Lieferschein' AND NEW.status IN ('Versendet','Übergeben') AND OLD.status='Entwurf'
 BEGIN
 SELECT CASE WHEN NEW.delivery_method IN ('Post','Kurier') AND NEW.postage_gross IS NULL THEN RAISE(ABORT,'PKS_MISSING_POSTAGE') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=NEW.id AND price IS NULL) THEN RAISE(ABORT,'PKS_MISSING_SALE_PRICE') END;
 INSERT INTO documents(id,kind,status,customer_id,machine_id,source_id,customer_name,address,lines,vat,discount_mode,discount_value,discount_cents,created)
 SELECT lower(hex(randomblob(16))),'Rechnung','Entwurf',NEW.customer_id,NEW.machine_id,NEW.id,NEW.customer_name,
 (SELECT address FROM customers WHERE id=NEW.customer_id),
 (SELECT json_group_array(json_object('label',label,'qty',qty,'price',price)) FROM
 (SELECT label,qty,price FROM shipment_billing_lines WHERE slip=NEW.id ORDER BY pos)),coalesce(NEW.shop_vat,810),NEW.discount_mode,NEW.discount_value,NEW.discount_cents,strftime('%Y-%m-%dT%H:%M:%fZ','now');
 END;
--> statement-breakpoint
CREATE TRIGGER lock_dispatched_offer BEFORE UPDATE OF status,customer_id,machine_id,job_id,lines,discount_mode,discount_value,discount_cents,vat,shop_vat ON documents
 WHEN OLD.kind='Offerte' AND EXISTS(SELECT 1 FROM documents s WHERE s.source_id=OLD.id AND s.kind='Lieferschein')
 BEGIN SELECT RAISE(ABORT,'PKS_OFFER_DISPATCHED'); END;
--> statement-breakpoint
CREATE TRIGGER require_offer_delivery_address BEFORE UPDATE OF status ON documents
 WHEN NEW.kind='Lieferschein' AND NEW.source_id IS NOT NULL AND NEW.status IN ('Versendet','Übergeben') AND trim(NEW.address)=''
 BEGIN SELECT RAISE(ABORT,'PKS_SHIPPING_ADDRESS'); END;
