DROP TRIGGER IF EXISTS alert_report;
--> statement-breakpoint
DELETE FROM push_delivery WHERE kind='review';
