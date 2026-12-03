CREATE TABLE access_requests (user_id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','approved','blocked')), role TEXT NOT NULL CHECK(role IN ('Technik','Disposition')), staff_id TEXT REFERENCES staff(id), created TEXT NOT NULL, updated TEXT NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX access_request_staff ON access_requests(staff_id) WHERE status='approved' AND staff_id IS NOT NULL;
