CREATE TABLE report_signatures(job_id TEXT PRIMARY KEY REFERENCES jobs(id),image TEXT NOT NULL);
--> statement-breakpoint
ALTER TABLE stock ADD COLUMN barcode TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE service_audit(id INTEGER PRIMARY KEY,job_id TEXT,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,old_status TEXT,new_status TEXT,old_staff TEXT,new_staff TEXT);
--> statement-breakpoint
CREATE TRIGGER audit_job AFTER UPDATE ON jobs WHEN NEW.review_state<>OLD.review_state OR NEW.staff_id IS NOT OLD.staff_id OR NEW.start<>OLD.start BEGIN
 INSERT INTO service_audit(job_id,old_status,new_status,old_staff,new_staff) VALUES(NEW.id,OLD.review_state,NEW.review_state,OLD.staff_id,NEW.staff_id);
END;

--> statement-breakpoint
ALTER TABLE staff ADD COLUMN skills TEXT NOT NULL DEFAULT '';

--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN internal_cost INTEGER;

--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN cost_material INTEGER;

--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;

--> statement-breakpoint
ALTER TABLE documents ADD COLUMN paid_cents INTEGER NOT NULL DEFAULT 0;

--> statement-breakpoint
CREATE TABLE purchase_requests(id TEXT PRIMARY KEY,stock_id TEXT NOT NULL REFERENCES stock(id),qty INTEGER NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,approved_by TEXT);

--> statement-breakpoint
CREATE UNIQUE INDEX one_pending_purchase ON purchase_requests(stock_id) WHERE status='Vorgeschlagen';

--> statement-breakpoint
CREATE TRIGGER bump_job_revision AFTER UPDATE ON jobs WHEN NEW.rev=OLD.rev BEGIN UPDATE jobs SET rev=rev+1 WHERE id=NEW.id; END;

--> statement-breakpoint
CREATE TRIGGER capture_material_cost AFTER UPDATE OF review_state ON jobs WHEN NEW.review_state='Freigegeben' AND OLD.review_state<>'Freigegeben' BEGIN UPDATE jobs SET cost_material=(SELECT coalesce(sum(p.qty*s.purchase),0) FROM job_parts p JOIN stock s ON s.id=p.stock_id WHERE job_id=NEW.id) WHERE id=NEW.id; END;

--> statement-breakpoint
CREATE TRIGGER block_overlap_add BEFORE INSERT ON jobs WHEN NEW.staff_id IS NOT NULL AND NEW.start<>'' AND NEW.status NOT IN ('Abgesagt','Erledigt') AND EXISTS(SELECT 1 FROM jobs j WHERE j.id<>NEW.id AND j.staff_id=NEW.staff_id AND j.start<>'' AND j.status NOT IN ('Abgesagt','Erledigt') AND datetime(j.start)<datetime(NEW.start,'+'||NEW.duration||' minutes') AND datetime(NEW.start)<datetime(j.start,'+'||j.duration||' minutes')) BEGIN SELECT RAISE(ABORT,'SERVORA_OVERLAP'); END;

--> statement-breakpoint
CREATE TRIGGER block_overlap_edit BEFORE UPDATE OF start,staff_id,duration,status ON jobs WHEN NEW.staff_id IS NOT NULL AND NEW.start<>'' AND NEW.status NOT IN ('Abgesagt','Erledigt') AND EXISTS(SELECT 1 FROM jobs j WHERE j.id<>NEW.id AND j.staff_id=NEW.staff_id AND j.start<>'' AND j.status NOT IN ('Abgesagt','Erledigt') AND datetime(j.start)<datetime(NEW.start,'+'||NEW.duration||' minutes') AND datetime(NEW.start)<datetime(j.start,'+'||j.duration||' minutes')) AND (OLD.start<>NEW.start OR OLD.staff_id IS NOT NEW.staff_id OR OLD.duration<>NEW.duration OR OLD.status IN ('Abgesagt','Erledigt')) BEGIN SELECT RAISE(ABORT,'SERVORA_OVERLAP'); END;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN last_sync TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN intake_note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN intake_state TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE repair_manuals(id TEXT PRIMARY KEY,brand TEXT NOT NULL,model TEXT NOT NULL,title TEXT NOT NULL,content TEXT NOT NULL);

--> statement-breakpoint
ALTER TABLE stock ADD COLUMN part_class TEXT NOT NULL DEFAULT 'Ungeprüft';
--> statement-breakpoint
ALTER TABLE job_parts ADD COLUMN part_class TEXT NOT NULL DEFAULT 'Ungeprüft';
--> statement-breakpoint
ALTER TABLE vehicle_stock ADD COLUMN minimum INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE push_delivery ADD COLUMN job_id TEXT REFERENCES jobs(id);
--> statement-breakpoint
CREATE TRIGGER assigned_urgent AFTER UPDATE OF staff_id,priority ON jobs WHEN NEW.staff_id IS NOT NULL AND NEW.priority='Dringend' AND (OLD.staff_id IS NOT NEW.staff_id OR OLD.priority<>NEW.priority) BEGIN
 INSERT INTO push_delivery(endpoint,kind,job_id) SELECT endpoint,'assigned',NEW.id FROM push_devices WHERE lower(email)=(SELECT lower(email) FROM staff WHERE id=NEW.staff_id);
END;
--> statement-breakpoint
CREATE TRIGGER new_assigned_urgent AFTER INSERT ON jobs WHEN NEW.staff_id IS NOT NULL AND NEW.priority='Dringend' BEGIN
 INSERT INTO push_delivery(endpoint,kind,job_id) SELECT endpoint,'assigned',NEW.id FROM push_devices WHERE lower(email)=(SELECT lower(email) FROM staff WHERE id=NEW.staff_id);
END;
