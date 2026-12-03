CREATE TABLE winter_storage(
 id TEXT PRIMARY KEY,
 machine_id TEXT NOT NULL REFERENCES machines(id),
 location TEXT NOT NULL,
 received TEXT NOT NULL,
 expected TEXT NOT NULL DEFAULT '',
 returned TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE UNIQUE INDEX active_winter_machine ON winter_storage(machine_id) WHERE returned='';
