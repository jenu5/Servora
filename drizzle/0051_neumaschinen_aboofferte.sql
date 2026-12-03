ALTER TABLE documents ADD COLUMN companion_template TEXT;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN sale_abo_parent TEXT REFERENCES documents(id);
--> statement-breakpoint
CREATE UNIQUE INDEX companion_sale_quote ON documents(sale_abo_parent) WHERE sale_abo_parent IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER companion_insert AFTER INSERT ON documents
 WHEN NEW.kind='Offerte' AND NEW.machine_order_id IS NOT NULL AND NEW.companion_template IS NOT NULL AND NOT EXISTS(SELECT 1 FROM documents WHERE sale_abo_parent=NEW.id)
 BEGIN
 INSERT INTO documents(id,kind,status,customer_id,machine_id,customer_name,address,lines,vat,abo_snapshot,sale_abo_parent,created,offer_until)
 VALUES(lower(hex(randomblob(16))),'Offerte','Entwurf',NEW.customer_id,NEW.machine_id,NEW.customer_name,NEW.address,json_extract(NEW.companion_template,'$.lines'),810,json_extract(NEW.companion_template,'$.snapshot'),NEW.id,NEW.created,NEW.offer_until);
 END;
--> statement-breakpoint
CREATE TRIGGER companion_update AFTER UPDATE OF companion_template ON documents
 WHEN NEW.kind='Offerte' AND NEW.machine_order_id IS NOT NULL AND NEW.companion_template IS NOT NULL AND NOT EXISTS(SELECT 1 FROM documents WHERE sale_abo_parent=NEW.id)
 BEGIN
 INSERT INTO documents(id,kind,status,customer_id,machine_id,customer_name,address,lines,vat,abo_snapshot,sale_abo_parent,created,offer_until)
 VALUES(lower(hex(randomblob(16))),'Offerte','Entwurf',NEW.customer_id,NEW.machine_id,NEW.customer_name,NEW.address,json_extract(NEW.companion_template,'$.lines'),810,json_extract(NEW.companion_template,'$.snapshot'),NEW.id,NEW.created,NEW.offer_until);
 END;
--> statement-breakpoint
CREATE TRIGGER companion_installed AFTER UPDATE OF machine_id ON jobs WHEN NEW.sale_quote IS NOT NULL AND NEW.machine_id IS NOT NULL BEGIN
 UPDATE documents SET machine_id=NEW.machine_id WHERE sale_abo_parent=NEW.sale_quote AND machine_id IS NULL;
 END;
