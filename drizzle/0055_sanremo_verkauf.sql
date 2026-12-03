CREATE TABLE sanremo_units(id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES sanremo_orders(id), unit INTEGER NOT NULL, warehouse_serial TEXT NOT NULL DEFAULT '',prepared_at TEXT NOT NULL DEFAULT '',ordered_at TEXT NOT NULL DEFAULT '',UNIQUE(order_id,unit));
--> statement-breakpoint
CREATE UNIQUE INDEX sr_unit_serial ON sanremo_units(warehouse_serial COLLATE NOCASE) WHERE warehouse_serial<>'';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN sanremo_unit_id TEXT REFERENCES sanremo_units(id);
--> statement-breakpoint
CREATE UNIQUE INDEX sr_unit_quote ON documents(sanremo_unit_id,machine_order_revision) WHERE kind='Offerte';
--> statement-breakpoint
INSERT OR IGNORE INTO sanremo_units(id,order_id,unit,ordered_at) SELECT 'sr-'||o.id||'-'||n,o.id,n,o.ordered_at FROM sanremo_orders o JOIN (WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<999) SELECT n FROM seq) ON n<=o.quantity;
--> statement-breakpoint
CREATE TRIGGER sr_units_create AFTER INSERT ON sanremo_orders BEGIN INSERT OR IGNORE INTO sanremo_units(id,order_id,unit,ordered_at) SELECT 'sr-'||o.id||'-'||n,o.id,n,o.ordered_at FROM sanremo_orders o JOIN (WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<999) SELECT n FROM seq) ON n<=o.quantity WHERE o.id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER sr_units_resize AFTER UPDATE OF quantity ON sanremo_orders BEGIN DELETE FROM sanremo_units WHERE order_id=NEW.id AND unit>NEW.quantity; INSERT OR IGNORE INTO sanremo_units(id,order_id,unit,ordered_at) SELECT 'sr-'||o.id||'-'||n,o.id,n,o.ordered_at FROM sanremo_orders o JOIN (WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<999) SELECT n FROM seq) ON n<=o.quantity WHERE o.id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER sr_lock_quote BEFORE UPDATE OF customer_id,quantity,model,variant,notes,delivery_day ON sanremo_orders WHEN EXISTS(SELECT 1 FROM documents d JOIN sanremo_units u ON u.id=d.sanremo_unit_id WHERE u.order_id=OLD.id AND d.kind='Offerte') BEGIN SELECT RAISE(ABORT,'Bestellung ist bereits mit einer Maschinenofferte verbunden'); END;
--> statement-breakpoint
CREATE VIEW sales_orders AS SELECT id,family,customer_id,payload,revision,updated,warehouse_serial,prepared_at,advice_version,ordered_at,NULL parent FROM machine_orders UNION ALL SELECT u.id,'Sanremo',o.customer_id,json_object('model',o.model,'variant',o.variant,'notes',o.notes,'unit',u.unit,'C15','SR-'||o.id||' / '||u.unit),1,o.updated,u.warehouse_serial,u.prepared_at,'Sanremo',u.ordered_at,o.id FROM sanremo_units u JOIN sanremo_orders o ON o.id=u.order_id;
--> statement-breakpoint
CREATE TRIGGER sr_companion AFTER INSERT ON documents WHEN NEW.sanremo_unit_id IS NOT NULL AND NEW.kind='Offerte' AND NEW.companion_template IS NOT NULL BEGIN INSERT INTO documents(id,kind,status,customer_id,machine_id,customer_name,address,lines,vat,abo_snapshot,sale_abo_parent,created,offer_until) VALUES(lower(hex(randomblob(16))),'Offerte','Entwurf',NEW.customer_id,NEW.machine_id,NEW.customer_name,NEW.address,json_extract(NEW.companion_template,'$.lines'),810,json_extract(NEW.companion_template,'$.snapshot'),NEW.id,NEW.created,NEW.offer_until); END;
--> statement-breakpoint
CREATE TRIGGER sr_serial_guard BEFORE UPDATE ON jobs WHEN NEW.sale_quote IS NOT NULL AND EXISTS(SELECT 1 FROM documents d JOIN sanremo_units u ON u.id=d.sanremo_unit_id WHERE d.id=NEW.sale_quote AND u.warehouse_serial<>'' AND (NEW.install_serial<>u.warehouse_serial COLLATE NOCASE OR NEW.machine_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM machines m WHERE m.id=NEW.machine_id AND m.customer_id=NEW.customer_id AND trim(m.serial)=u.warehouse_serial COLLATE NOCASE))) BEGIN SELECT RAISE(ABORT,'Seriennummer stimmt nicht mit der Aufbereitung überein'); END;
--> statement-breakpoint
CREATE TRIGGER sr_cross_serial_sanremo_units BEFORE UPDATE OF warehouse_serial ON sanremo_units WHEN NEW.warehouse_serial<>'' AND EXISTS(SELECT 1 FROM machine_orders WHERE warehouse_serial=NEW.warehouse_serial COLLATE NOCASE) BEGIN SELECT RAISE(ABORT,'Seriennummer bereits erfasst'); END;
--> statement-breakpoint
CREATE TRIGGER sr_cross_serial_machine_orders BEFORE UPDATE OF warehouse_serial ON machine_orders WHEN NEW.warehouse_serial<>'' AND EXISTS(SELECT 1 FROM sanremo_units WHERE warehouse_serial=NEW.warehouse_serial COLLATE NOCASE) BEGIN SELECT RAISE(ABORT,'Seriennummer bereits erfasst'); END;
