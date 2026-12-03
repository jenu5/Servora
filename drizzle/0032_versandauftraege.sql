ALTER TABLE inbox ADD COLUMN shipment TEXT;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN dispatch_mail_id TEXT REFERENCES inbox(id);
--> statement-breakpoint
CREATE UNIQUE INDEX documents_dispatch_mail ON documents(dispatch_mail_id) WHERE dispatch_mail_id IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER shipment_posted AFTER UPDATE OF status ON documents WHEN NEW.dispatch_mail_id IS NOT NULL AND NEW.status IN ('Versendet','Übergeben') BEGIN
 UPDATE inbox SET resolved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),resolution='Versand abgeschlossen' WHERE id=NEW.dispatch_mail_id AND category='Versandauftrag' AND resolved_at='';
END;
--> statement-breakpoint
CREATE TRIGGER shipment_posted_initial AFTER INSERT ON documents WHEN NEW.dispatch_mail_id IS NOT NULL AND NEW.status IN ('Versendet','Übergeben') BEGIN
 UPDATE inbox SET resolved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),resolution='Versand abgeschlossen' WHERE id=NEW.dispatch_mail_id AND category='Versandauftrag' AND resolved_at='';
END;
--> statement-breakpoint
CREATE TRIGGER shipment_reopened AFTER UPDATE OF status ON documents WHEN NEW.dispatch_mail_id IS NOT NULL AND NEW.status='Entwurf' BEGIN
 UPDATE inbox SET resolved_at='',resolution='' WHERE id=NEW.dispatch_mail_id AND resolution='Versand abgeschlossen';
END;
