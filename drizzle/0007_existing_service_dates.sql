CREATE TABLE service_tasks_new(id TEXT PRIMARY KEY, source_job_id TEXT UNIQUE REFERENCES jobs(id),customer_id TEXT NOT NULL REFERENCES customers(id),machine_id TEXT NOT NULL REFERENCES machines(id),service_date TEXT NOT NULL,call_due TEXT NOT NULL,service_due TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('open','planned','completed','superseded')),scheduled_job_id TEXT REFERENCES jobs(id),created TEXT NOT NULL);
--> statement-breakpoint
INSERT INTO service_tasks_new SELECT * FROM service_tasks;
--> statement-breakpoint
DROP TABLE service_tasks;
--> statement-breakpoint
ALTER TABLE service_tasks_new RENAME TO service_tasks;
--> statement-breakpoint
CREATE INDEX service_tasks_due ON service_tasks(status,call_due);
--> statement-breakpoint
CREATE UNIQUE INDEX service_tasks_active_cycle ON service_tasks(machine_id,service_due) WHERE status IN ('open','planned');
--> statement-breakpoint
INSERT OR IGNORE INTO service_tasks(id,source_job_id,customer_id,machine_id,service_date,call_due,service_due,status,scheduled_job_id,created)
SELECT 'due:'||machines.id||':'||machines.service_due,NULL,machines.customer_id,machines.id,'',
 date(machines.service_due,'start of month','-1 month','+'||(min(cast(strftime('%d',machines.service_due) AS INTEGER),cast(strftime('%d',date(machines.service_due,'start of month','-1 day')) AS INTEGER))-1)||' days'),
 machines.service_due,'open',NULL,strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM machines WHERE length(machines.service_due)=10 AND date(machines.service_due) IS NOT NULL
AND NOT EXISTS(SELECT 1 FROM service_tasks WHERE service_tasks.machine_id=machines.id AND service_tasks.service_due=machines.service_due AND service_tasks.status IN ('open','planned'));
