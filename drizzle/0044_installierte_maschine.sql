ALTER TABLE jobs ADD COLUMN install_brand TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN install_model TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN install_serial TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TRIGGER register_completed_installation AFTER UPDATE OF review_state ON jobs
WHEN NEW.type='Installation' AND NEW.review_state='Zur Prüfung' AND OLD.review_state<>NEW.review_state
BEGIN
 SELECT CASE WHEN NEW.customer_id IS NULL THEN RAISE(ABORT,'PKS_INSTALL_CUSTOMER') END;
 SELECT CASE WHEN NEW.machine_id IS NULL AND (trim(NEW.install_brand)='' OR trim(NEW.install_model)='' OR trim(NEW.install_serial)='') THEN RAISE(ABORT,'PKS_INSTALL_MACHINE') END;
 SELECT CASE WHEN NEW.machine_id IS NULL AND EXISTS(SELECT 1 FROM machines WHERE trim(serial)=NEW.install_serial COLLATE NOCASE AND customer_id<>NEW.customer_id) THEN RAISE(ABORT,'PKS_INSTALL_SERIAL') END;
 INSERT INTO machines(id,customer_id,brand,model,serial,location,installed,service_due,warranty,notes)
 SELECT lower(hex(randomblob(16))),NEW.customer_id,NEW.install_brand,NEW.install_model,NEW.install_serial,NEW.address,NEW.service_date,'','',''
 WHERE NEW.machine_id IS NULL AND NOT EXISTS(SELECT 1 FROM machines WHERE trim(serial)=NEW.install_serial COLLATE NOCASE);
 UPDATE jobs SET machine_id=(SELECT id FROM machines WHERE customer_id=NEW.customer_id AND trim(serial)=NEW.install_serial COLLATE NOCASE LIMIT 1) WHERE id=NEW.id AND machine_id IS NULL;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM machines m JOIN jobs j ON j.machine_id=m.id WHERE j.id=NEW.id AND m.customer_id=NEW.customer_id) THEN RAISE(ABORT,'PKS_INSTALL_CUSTOMER') END;
 UPDATE machines SET installed=CASE WHEN installed='' THEN NEW.service_date ELSE installed END,location=CASE WHEN location='' THEN NEW.address ELSE location END WHERE id=(SELECT machine_id FROM jobs WHERE id=NEW.id);
END;
--> statement-breakpoint
UPDATE machines SET installed=(SELECT min(j.service_date) FROM jobs j WHERE j.machine_id=machines.id AND j.customer_id=machines.customer_id AND j.type='Installation' AND j.review_state IN ('Zur Prüfung','Freigegeben') AND j.service_date<>'') WHERE installed='' AND EXISTS(SELECT 1 FROM jobs j WHERE j.machine_id=machines.id AND j.customer_id=machines.customer_id AND j.type='Installation' AND j.review_state IN ('Zur Prüfung','Freigegeben') AND j.service_date<>'');
