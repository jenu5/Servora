ALTER TABLE jobs ADD COLUMN service_date TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN completed_at TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN resolution TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN resolution_note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN resolved_by TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE inbox ADD COLUMN phone TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE inbox ADD COLUMN resolution TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE inbox ADD COLUMN resolution_note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE inbox ADD COLUMN resolved_at TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE inbox ADD COLUMN resolved_by TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE service_tasks(id TEXT PRIMARY KEY, source_job_id TEXT NOT NULL UNIQUE REFERENCES jobs(id),customer_id TEXT NOT NULL REFERENCES customers(id),machine_id TEXT NOT NULL REFERENCES machines(id),service_date TEXT NOT NULL,call_due TEXT NOT NULL,service_due TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('open','planned','completed','superseded')),scheduled_job_id TEXT REFERENCES jobs(id),created TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX service_tasks_due ON service_tasks(status,call_due);
