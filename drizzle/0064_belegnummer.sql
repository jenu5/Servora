ALTER TABLE documents ADD COLUMN document_number TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX documents_number_unique ON documents(document_number) WHERE document_number IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER assign_contract_number AFTER INSERT ON documents
WHEN NEW.kind='Abovertrag' AND NEW.document_number IS NULL
BEGIN
 UPDATE documents SET document_number='ABO-' || CASE
  WHEN EXISTS(SELECT 1 FROM documents WHERE document_number='ABO-' || upper(substr(NEW.id,1,8)))
  THEN upper(NEW.id) ELSE upper(substr(NEW.id,1,8)) END WHERE id=NEW.id;
END;
