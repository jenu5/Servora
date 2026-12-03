CREATE TABLE delivery_tracking(slip_id TEXT PRIMARY KEY REFERENCES documents(id),carrier TEXT NOT NULL CHECK(carrier IN ('Post','DHL','Planzer')),number TEXT NOT NULL);
--> statement-breakpoint
CREATE VIEW missing_delivery_drafts AS
 SELECT d.id AS source_id,d.customer_id,d.machine_id,d.customer_name,c.address,
 (SELECT json_group_array(json_object('label',label,'qty',qty,'price',price)) FROM
 (SELECT label,qty,price FROM shipment_billing_lines WHERE slip=d.id ORDER BY pos)) AS lines
 FROM documents d JOIN customers c ON c.id=d.customer_id
 WHERE d.kind='Lieferschein' AND d.status IN ('Versendet','Übergeben')
 AND NOT EXISTS(SELECT 1 FROM documents i WHERE i.source_id=d.id)
 AND (d.delivery_method NOT IN ('Post','Kurier') OR d.postage_gross IS NOT NULL)
 AND EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=d.id AND pos=0)
 AND NOT EXISTS(SELECT 1 FROM shipment_billing_lines WHERE slip=d.id AND price IS NULL);
--> statement-breakpoint
INSERT INTO documents(id,kind,status,customer_id,machine_id,source_id,customer_name,address,lines,vat,created)
 SELECT lower(hex(randomblob(16))),'Rechnung','Entwurf',customer_id,machine_id,source_id,customer_name,address,lines,810,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM missing_delivery_drafts;
