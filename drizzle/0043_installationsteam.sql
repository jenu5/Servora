ALTER TABLE jobs ADD COLUMN second_staff_id TEXT REFERENCES staff(id);
--> statement-breakpoint
DROP TRIGGER block_overlap_add;
--> statement-breakpoint
CREATE TRIGGER block_overlap_add BEFORE INSERT ON jobs WHEN NEW.staff_id IS NOT NULL AND NEW.start<>'' AND NEW.status NOT IN ('Abgesagt','Erledigt') AND EXISTS(SELECT 1 FROM jobs j WHERE j.id<>NEW.id AND (j.staff_id IN (NEW.staff_id,NEW.second_staff_id) OR j.second_staff_id IN (NEW.staff_id,NEW.second_staff_id)) AND j.start<>'' AND j.status NOT IN ('Abgesagt','Erledigt') AND datetime(j.start)<datetime(NEW.start,'+'||NEW.duration||' minutes') AND datetime(NEW.start)<datetime(j.start,'+'||j.duration||' minutes')) BEGIN SELECT RAISE(ABORT,'SERVORA_OVERLAP'); END;
--> statement-breakpoint
DROP TRIGGER block_overlap_edit;
--> statement-breakpoint
CREATE TRIGGER block_overlap_edit BEFORE UPDATE OF start,staff_id,second_staff_id,duration,status ON jobs WHEN NEW.staff_id IS NOT NULL AND NEW.start<>'' AND NEW.status NOT IN ('Abgesagt','Erledigt') AND EXISTS(SELECT 1 FROM jobs j WHERE j.id<>NEW.id AND (j.staff_id IN (NEW.staff_id,NEW.second_staff_id) OR j.second_staff_id IN (NEW.staff_id,NEW.second_staff_id)) AND j.start<>'' AND j.status NOT IN ('Abgesagt','Erledigt') AND datetime(j.start)<datetime(NEW.start,'+'||NEW.duration||' minutes') AND datetime(NEW.start)<datetime(j.start,'+'||j.duration||' minutes')) AND (OLD.start<>NEW.start OR OLD.staff_id IS NOT NEW.staff_id OR OLD.second_staff_id IS NOT NEW.second_staff_id OR OLD.duration<>NEW.duration OR OLD.status IN ('Abgesagt','Erledigt')) BEGIN SELECT RAISE(ABORT,'SERVORA_OVERLAP'); END;
--> statement-breakpoint
CREATE TRIGGER second_assigned_urgent AFTER UPDATE OF second_staff_id,priority ON jobs WHEN NEW.second_staff_id IS NOT NULL AND NEW.priority='Dringend' AND (OLD.second_staff_id IS NOT NEW.second_staff_id OR OLD.priority<>NEW.priority) BEGIN
 INSERT INTO push_delivery(endpoint,kind,job_id) SELECT endpoint,'assigned',NEW.id FROM push_devices WHERE lower(email)=(SELECT lower(email) FROM staff WHERE id=NEW.second_staff_id);
END;
--> statement-breakpoint
CREATE TRIGGER new_second_assigned_urgent AFTER INSERT ON jobs WHEN NEW.second_staff_id IS NOT NULL AND NEW.priority='Dringend' BEGIN
 INSERT INTO push_delivery(endpoint,kind,job_id) SELECT endpoint,'assigned',NEW.id FROM push_devices WHERE lower(email)=(SELECT lower(email) FROM staff WHERE id=NEW.second_staff_id);
END;
--> statement-breakpoint
ALTER TABLE staff ADD COLUMN home_address TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE staff ADD COLUMN current_place TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE staff ADD COLUMN place_updated TEXT;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN report_started TEXT;
--> statement-breakpoint
UPDATE jobs SET report_started=COALESCE(NULLIF(completed_at,''),created) WHERE report<>'' OR minutes>0 OR parts<>'' OR customer_wishes<>'' OR general_notes<>'' OR paper_report<>'{}' OR review_state<>'Entwurf' OR EXISTS(SELECT 1 FROM job_parts WHERE job_id=jobs.id) OR EXISTS(SELECT 1 FROM photos WHERE job_id=jobs.id) OR EXISTS(SELECT 1 FROM report_signatures WHERE job_id=jobs.id);
