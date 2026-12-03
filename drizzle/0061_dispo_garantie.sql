ALTER TABLE jobs ADD COLUMN reporter_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN reported_urgency TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE public_fault_intake(nonce TEXT PRIMARY KEY, job_id TEXT NOT NULL UNIQUE REFERENCES jobs(id), created TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX public_fault_time ON public_fault_intake(created);
--> statement-breakpoint
CREATE TRIGGER limit_public_fault BEFORE INSERT ON public_fault_intake WHEN (SELECT count(*) FROM public_fault_intake WHERE created>strftime('%Y-%m-%dT%H:%M:%fZ','now','-15 minutes'))>=20 BEGIN SELECT RAISE(ABORT,'CS_LIMIT'); END;
--> statement-breakpoint
CREATE TABLE case_steps(job_id TEXT PRIMARY KEY REFERENCES jobs(id),step TEXT NOT NULL,owner TEXT NOT NULL,due TEXT NOT NULL,note TEXT NOT NULL,stock_id TEXT REFERENCES stock(id),updated TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE case_events(id INTEGER PRIMARY KEY,job_id TEXT NOT NULL REFERENCES jobs(id),label TEXT NOT NULL,office_only INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE INDEX case_events_job ON case_events(job_id,id);
--> statement-breakpoint
CREATE TRIGGER follow_appointment AFTER UPDATE OF start ON jobs WHEN NEW.start<>OLD.start AND EXISTS(SELECT 1 FROM case_steps WHERE job_id=NEW.id) BEGIN
 INSERT INTO case_events(job_id,label) VALUES(NEW.id,'Termin · '||coalesce(nullif(OLD.start,''),'offen')||' → '||coalesce(nullif(NEW.start,''),'offen'));
 UPDATE case_steps SET step='Termin vereinbart',updated=CURRENT_TIMESTAMP WHERE job_id=NEW.id AND NEW.start<>'' AND step IN ('Ersatzteil fehlt','Folgetermin vereinbaren');
END;
--> statement-breakpoint
CREATE TABLE warranty_cases(job_id TEXT PRIMARY KEY REFERENCES jobs(id),status TEXT NOT NULL,supplier TEXT NOT NULL,reference TEXT NOT NULL,returned TEXT NOT NULL,tracking TEXT NOT NULL,expected INTEGER,received INTEGER,note TEXT NOT NULL,updated TEXT NOT NULL);
