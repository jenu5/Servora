CREATE TRIGGER first_installation_service AFTER UPDATE OF installed ON machines WHEN NEW.installed<>'' AND NEW.service_due='' BEGIN UPDATE machines SET service_due=CASE WHEN strftime('%m-%d',installed)='02-29' THEN date(installed,'+1 year','-1 day') ELSE date(installed,'+1 year') END WHERE id=NEW.id AND service_due='' AND installed<>'' AND date(installed) IS NOT NULL; END;
--> statement-breakpoint
CREATE TRIGGER first_service_on_machine_insert AFTER INSERT ON machines WHEN NEW.installed<>'' AND NEW.service_due='' BEGIN UPDATE machines SET service_due=CASE WHEN strftime('%m-%d',installed)='02-29' THEN date(installed,'+1 year','-1 day') ELSE date(installed,'+1 year') END WHERE id=NEW.id AND service_due='' AND installed<>'' AND date(installed) IS NOT NULL; END;
--> statement-breakpoint
UPDATE machines SET service_due=CASE WHEN strftime('%m-%d',installed)='02-29' THEN date(installed,'+1 year','-1 day') ELSE date(installed,'+1 year') END WHERE service_due='' AND installed<>'' AND date(installed) IS NOT NULL AND EXISTS(SELECT 1 FROM jobs WHERE machine_id=machines.id AND type='Installation' AND review_state IN ('Zur Prüfung','Freigegeben')) AND NOT EXISTS(SELECT 1 FROM jobs WHERE machine_id=machines.id AND type='Wartung' AND completed_at<>'');
--> statement-breakpoint
CREATE TRIGGER adjust_purchase_proposal AFTER UPDATE OF quantity,minimum ON stock BEGIN
 UPDATE purchase_requests SET status='Bedarf gedeckt' WHERE status='Vorgeschlagen' AND stock_id=NEW.id AND (SELECT max(0,s.minimum-s.quantity-coalesce((SELECT sum(o.qty) FROM purchase_requests o WHERE o.stock_id=s.id AND o.status='Freigegeben'),0)) FROM stock s WHERE s.id=purchase_requests.stock_id)=0;
 UPDATE purchase_requests SET qty=(SELECT max(0,s.minimum-s.quantity-coalesce((SELECT sum(o.qty) FROM purchase_requests o WHERE o.stock_id=s.id AND o.status='Freigegeben'),0)) FROM stock s WHERE s.id=purchase_requests.stock_id) WHERE status='Vorgeschlagen' AND stock_id=NEW.id;
END;
--> statement-breakpoint
UPDATE purchase_requests SET status='Bedarf gedeckt' WHERE status='Vorgeschlagen' AND (SELECT max(0,s.minimum-s.quantity-coalesce((SELECT sum(o.qty) FROM purchase_requests o WHERE o.stock_id=s.id AND o.status='Freigegeben'),0)) FROM stock s WHERE s.id=purchase_requests.stock_id)=0;
--> statement-breakpoint
 UPDATE purchase_requests SET qty=(SELECT max(0,s.minimum-s.quantity-coalesce((SELECT sum(o.qty) FROM purchase_requests o WHERE o.stock_id=s.id AND o.status='Freigegeben'),0)) FROM stock s WHERE s.id=purchase_requests.stock_id) WHERE status='Vorgeschlagen';
