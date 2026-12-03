CREATE TABLE pikett_consents (
 job_id TEXT PRIMARY KEY REFERENCES jobs(id),
 reporter TEXT NOT NULL,
 accepted_at TEXT NOT NULL,
 version TEXT NOT NULL,
 terms TEXT NOT NULL
);
