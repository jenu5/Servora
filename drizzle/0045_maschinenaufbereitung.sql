ALTER TABLE machine_orders ADD COLUMN warehouse_serial TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE machine_orders ADD COLUMN prepared_at TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX warehouse_machine_serial ON machine_orders(warehouse_serial COLLATE NOCASE) WHERE warehouse_serial<>'';
--> statement-breakpoint
CREATE TRIGGER installation_supply_note AFTER UPDATE OF machine_id ON jobs WHEN NEW.sale_quote IS NOT NULL AND NEW.machine_id IS NOT NULL
BEGIN
 UPDATE documents SET machine_id=NEW.machine_id WHERE delivery_quote=NEW.sale_quote AND machine_id IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER warehouse_install_identity BEFORE UPDATE ON jobs WHEN NEW.sale_quote IS NOT NULL AND EXISTS(
 SELECT 1 FROM documents d JOIN machine_orders o ON o.id=d.machine_order_id WHERE d.id=NEW.sale_quote AND o.warehouse_serial<>'' AND (
 (NEW.install_serial<>o.warehouse_serial COLLATE NOCASE) OR (NEW.machine_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM machines m WHERE m.id=NEW.machine_id AND m.customer_id=NEW.customer_id AND trim(m.serial)=o.warehouse_serial COLLATE NOCASE))))
BEGIN SELECT RAISE(ABORT,'Seriennummer stimmt nicht mit der Maschinenaufbereitung überein.'); END;
