DROP TRIGGER sr_companion;
--> statement-breakpoint
DROP TRIGGER companion_update;
--> statement-breakpoint
DROP TRIGGER companion_insert;
--> statement-breakpoint
-- Compile the document update against the hosting database's trigger limit.
UPDATE documents SET status=status,kind=kind,job_id=job_id,machine_id=machine_id,customer_id=customer_id,sanremo_unit_id=sanremo_unit_id,companion_template=companion_template WHERE 0;
