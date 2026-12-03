ALTER TABLE documents ADD COLUMN machine_id TEXT REFERENCES machines(id);
--> statement-breakpoint
UPDATE documents SET machine_id=(SELECT jobs.machine_id FROM jobs WHERE jobs.id=documents.job_id AND jobs.customer_id=documents.customer_id) WHERE job_id IS NOT NULL;
--> statement-breakpoint
UPDATE documents SET machine_id=(SELECT source.machine_id FROM documents AS source WHERE source.id=documents.source_id AND source.customer_id=documents.customer_id) WHERE machine_id IS NULL AND source_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX documents_customer_machine ON documents(customer_id,machine_id,kind);
