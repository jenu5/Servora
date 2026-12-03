CREATE TABLE document_emails(id TEXT PRIMARY KEY,document_id TEXT NOT NULL REFERENCES documents(id),recipient TEXT NOT NULL,subject TEXT NOT NULL,employee TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('sending','accepted','failed','unknown')),created TEXT NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX one_pending_document_mail ON document_emails(document_id) WHERE state IN ('sending','unknown');
