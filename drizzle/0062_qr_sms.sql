ALTER TABLE cs_submissions ADD COLUMN sms_to TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE cs_submissions ADD COLUMN sms_state TEXT NOT NULL DEFAULT '' CHECK(sms_state IN ('','unconfigured','pending','submitting','accepted','failed','unknown'));
--> statement-breakpoint
ALTER TABLE cs_submissions ADD COLUMN sms_sid TEXT NOT NULL DEFAULT '';
