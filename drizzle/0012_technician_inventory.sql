CREATE TABLE access_requests_new(user_id TEXT PRIMARY KEY,email TEXT NOT NULL,name TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','approved','blocked')),role TEXT NOT NULL CHECK(role IN ('Technik','Disposition','Administrator')),staff_id TEXT REFERENCES staff(id),created TEXT NOT NULL,updated TEXT NOT NULL);
--> statement-breakpoint
INSERT INTO access_requests_new SELECT * FROM access_requests;
--> statement-breakpoint
DROP TABLE access_requests;
--> statement-breakpoint
ALTER TABLE access_requests_new RENAME TO access_requests;
--> statement-breakpoint
CREATE UNIQUE INDEX access_request_staff ON access_requests(staff_id) WHERE status='approved' AND staff_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX access_requests_invitation_email ON access_requests(lower(email)) WHERE user_id LIKE 'invite:%';
--> statement-breakpoint
ALTER TABLE time_entries ADD COLUMN description TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE job_parts ADD COLUMN inventory_source TEXT NOT NULL DEFAULT 'central' CHECK(inventory_source IN ('central','vehicle'));
--> statement-breakpoint
ALTER TABLE job_parts ADD COLUMN inventory_staff_id TEXT REFERENCES staff(id);
--> statement-breakpoint
CREATE TABLE vehicle_stock(staff_id TEXT NOT NULL REFERENCES staff(id),stock_id TEXT NOT NULL REFERENCES stock(id),quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity>=0),PRIMARY KEY(staff_id,stock_id));
--> statement-breakpoint
CREATE TABLE vehicle_moves(id TEXT PRIMARY KEY,staff_id TEXT NOT NULL REFERENCES staff(id),stock_id TEXT NOT NULL REFERENCES stock(id),job_id TEXT REFERENCES jobs(id),delta INTEGER NOT NULL,reason TEXT NOT NULL,employee TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(staff_id,stock_id,job_id));
--> statement-breakpoint
CREATE TRIGGER apply_vehicle_move AFTER INSERT ON vehicle_moves BEGIN
 UPDATE vehicle_stock SET quantity=quantity+NEW.delta WHERE staff_id=NEW.staff_id AND stock_id=NEW.stock_id;
END;
--> statement-breakpoint
CREATE TRIGGER validate_vehicle_part_insert BEFORE INSERT ON job_parts WHEN NEW.inventory_source='vehicle' BEGIN
 SELECT CASE WHEN NEW.inventory_staff_id IS NULL OR NEW.qty>COALESCE((SELECT quantity FROM vehicle_stock WHERE staff_id=NEW.inventory_staff_id AND stock_id=NEW.stock_id),0)-COALESCE((SELECT sum(p.qty) FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE p.inventory_source='vehicle' AND p.inventory_staff_id=NEW.inventory_staff_id AND p.stock_id=NEW.stock_id AND p.job_id<>NEW.job_id AND j.review_state<>'Freigegeben'),0) THEN RAISE(ABORT,'CHECK constraint failed: insufficient vehicle stock') END;
END;
--> statement-breakpoint
CREATE TRIGGER validate_vehicle_part_update BEFORE UPDATE ON job_parts WHEN NEW.inventory_source='vehicle' BEGIN
 SELECT CASE WHEN NEW.inventory_staff_id IS NULL OR NEW.qty>COALESCE((SELECT quantity FROM vehicle_stock WHERE staff_id=NEW.inventory_staff_id AND stock_id=NEW.stock_id),0)-COALESCE((SELECT sum(p.qty) FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE p.inventory_source='vehicle' AND p.inventory_staff_id=NEW.inventory_staff_id AND p.stock_id=NEW.stock_id AND p.job_id<>NEW.job_id AND j.review_state<>'Freigegeben'),0) THEN RAISE(ABORT,'CHECK constraint failed: insufficient vehicle stock') END;
END;
--> statement-breakpoint
CREATE TRIGGER validate_vehicle_move BEFORE INSERT ON vehicle_moves BEGIN
 SELECT CASE WHEN COALESCE((SELECT quantity FROM vehicle_stock WHERE staff_id=NEW.staff_id AND stock_id=NEW.stock_id),0)+NEW.delta<COALESCE((SELECT sum(p.qty) FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE p.inventory_source='vehicle' AND p.inventory_staff_id=NEW.staff_id AND p.stock_id=NEW.stock_id AND p.job_id<>COALESCE(NEW.job_id,'') AND j.review_state<>'Freigegeben'),0) THEN RAISE(ABORT,'CHECK constraint failed: vehicle reservations') END;
END;
