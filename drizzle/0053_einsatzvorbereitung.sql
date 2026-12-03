CREATE TABLE job_material_plan(
 job_id TEXT NOT NULL REFERENCES jobs(id), stock_id TEXT NOT NULL REFERENCES stock(id),
 qty INTEGER NOT NULL CHECK(qty>0), holder TEXT REFERENCES staff(id), created TEXT NOT NULL,
 pending_delivery INTEGER NOT NULL DEFAULT 0, receipt TEXT REFERENCES purchase_requests(id),
 PRIMARY KEY(job_id,stock_id)
);
--> statement-breakpoint
CREATE VIEW job_material_availability AS
WITH demand AS (
 SELECT p.*,j.staff_id,
 max(0,p.qty-coalesce((SELECT a.qty FROM job_parts a WHERE a.job_id=p.job_id AND a.stock_id=p.stock_id AND ((p.holder IS NULL AND a.inventory_source='central') OR (p.holder=a.inventory_staff_id AND a.inventory_source='vehicle'))),0)) AS need,
 CASE WHEN p.holder IS NULL THEN s.quantity ELSE coalesce(v.quantity,0) END -
 coalesce((SELECT sum(a.qty) FROM job_parts a JOIN jobs b ON b.id=a.job_id WHERE b.review_state<>'Freigegeben' AND a.stock_id=p.stock_id AND ((p.holder IS NULL AND a.inventory_source='central') OR (p.holder=a.inventory_staff_id AND a.inventory_source='vehicle'))),0) AS available
 FROM job_material_plan p JOIN jobs j ON j.id=p.job_id JOIN stock s ON s.id=p.stock_id
 LEFT JOIN vehicle_stock v ON v.staff_id=p.holder AND v.stock_id=p.stock_id
 WHERE j.status<>'Abgesagt' AND j.review_state<>'Freigegeben' AND (j.status<>'Erledigt' OR j.review_state IN ('Zur Prüfung','Zurückgegeben'))
)
SELECT *,max(0,min(need,available-coalesce(sum(need) OVER(PARTITION BY stock_id,holder ORDER BY created,job_id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0))) AS held FROM demand;
--> statement-breakpoint
ALTER TABLE stock_moves ADD COLUMN pickup_job_id TEXT REFERENCES jobs(id);
--> statement-breakpoint
CREATE TRIGGER plan_central_guard BEFORE INSERT ON stock_moves WHEN NEW.delta<0 AND EXISTS(SELECT 1 FROM job_material_availability WHERE stock_id=NEW.stock_id AND holder IS NULL AND held>0 AND job_id<>coalesce(NEW.job_id,NEW.pickup_job_id,'')) BEGIN
 SELECT CASE WHEN (SELECT quantity FROM stock WHERE id=NEW.stock_id)+NEW.delta<(SELECT sum(held) FROM job_material_availability WHERE stock_id=NEW.stock_id AND holder IS NULL AND job_id<>coalesce(NEW.job_id,NEW.pickup_job_id,'')) + (SELECT coalesce(sum(p.qty),0) FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE p.stock_id=NEW.stock_id AND p.inventory_source='central' AND j.review_state<>'Freigegeben' AND p.job_id<>coalesce(NEW.job_id,'')) THEN RAISE(ABORT,'Material für anderen Auftrag reserviert') END;
END;
--> statement-breakpoint
CREATE TRIGGER plan_vehicle_guard BEFORE INSERT ON vehicle_moves WHEN NEW.delta<0 BEGIN
 SELECT CASE WHEN (SELECT quantity FROM vehicle_stock WHERE stock_id=NEW.stock_id AND staff_id=NEW.staff_id)+NEW.delta<(SELECT sum(held) FROM job_material_availability WHERE stock_id=NEW.stock_id AND holder=NEW.staff_id AND job_id<>coalesce(NEW.job_id,'')) + (SELECT coalesce(sum(p.qty),0) FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE p.stock_id=NEW.stock_id AND p.inventory_source='vehicle' AND p.inventory_staff_id=NEW.staff_id AND j.review_state<>'Freigegeben' AND p.job_id<>coalesce(NEW.job_id,'')) THEN RAISE(ABORT,'Fahrzeugmaterial für anderen Auftrag reserviert') END;
END;
--> statement-breakpoint
CREATE TRIGGER plan_pickup BEFORE UPDATE OF holder ON job_material_plan WHEN OLD.holder IS NULL AND NEW.holder IS NOT NULL BEGIN
 INSERT OR IGNORE INTO vehicle_stock(staff_id,stock_id,quantity) VALUES(NEW.holder,NEW.stock_id,0);
 INSERT INTO stock_moves(id,stock_id,pickup_job_id,delta,reason,created) VALUES(lower(hex(randomblob(16))),NEW.stock_id,NEW.job_id,-NEW.qty,'Abholung Auftrag '||NEW.job_id,CURRENT_TIMESTAMP);
 INSERT INTO vehicle_moves(id,staff_id,stock_id,delta,reason,employee,created) VALUES(lower(hex(randomblob(16))),NEW.holder,NEW.stock_id,NEW.qty,'Abholung Auftrag '||NEW.job_id,NEW.holder,CURRENT_TIMESTAMP);
END;
--> statement-breakpoint
CREATE TRIGGER link_delivery_plan AFTER UPDATE OF status ON purchase_requests WHEN NEW.status='Eingegangen' AND OLD.status<>NEW.status BEGIN
 UPDATE job_material_plan SET receipt=NEW.id WHERE stock_id=NEW.stock_id AND pending_delivery=1 AND receipt IS NULL AND job_id IN(SELECT job_id FROM job_material_availability WHERE stock_id=NEW.stock_id AND holder IS NULL AND held=need AND need>0);
END;

--> statement-breakpoint
CREATE TRIGGER protect_planned_part_INSERT BEFORE INSERT ON job_parts WHEN EXISTS(
 SELECT 1 FROM job_material_availability WHERE job_id<>NEW.job_id AND stock_id=NEW.stock_id AND held>0 AND holder IS (CASE NEW.inventory_source WHEN 'vehicle' THEN NEW.inventory_staff_id ELSE NULL END)
) BEGIN
 SELECT CASE WHEN NEW.qty > (CASE WHEN NEW.inventory_source='central' THEN (SELECT quantity FROM stock WHERE id=NEW.stock_id) ELSE coalesce((SELECT quantity FROM vehicle_stock WHERE stock_id=NEW.stock_id AND staff_id=NEW.inventory_staff_id),0) END)
 - (SELECT coalesce(sum(held),0) FROM job_material_availability WHERE job_id<>NEW.job_id AND stock_id=NEW.stock_id AND holder IS (CASE NEW.inventory_source WHEN 'vehicle' THEN NEW.inventory_staff_id ELSE NULL END))
 - (SELECT coalesce(sum(p.qty),0) FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE p.job_id<>NEW.job_id AND p.stock_id=NEW.stock_id AND p.inventory_source=NEW.inventory_source AND (NEW.inventory_source='central' OR p.inventory_staff_id=NEW.inventory_staff_id) AND j.review_state<>'Freigegeben')
 THEN RAISE(ABORT,'Material für anderen Auftrag reserviert') END;
END;

--> statement-breakpoint
CREATE TRIGGER protect_planned_part_UPDATE BEFORE UPDATE ON job_parts WHEN EXISTS(
 SELECT 1 FROM job_material_availability WHERE job_id<>NEW.job_id AND stock_id=NEW.stock_id AND held>0 AND holder IS (CASE NEW.inventory_source WHEN 'vehicle' THEN NEW.inventory_staff_id ELSE NULL END)
) BEGIN
 SELECT CASE WHEN NEW.qty > (CASE WHEN NEW.inventory_source='central' THEN (SELECT quantity FROM stock WHERE id=NEW.stock_id) ELSE coalesce((SELECT quantity FROM vehicle_stock WHERE stock_id=NEW.stock_id AND staff_id=NEW.inventory_staff_id),0) END)
 - (SELECT coalesce(sum(held),0) FROM job_material_availability WHERE job_id<>NEW.job_id AND stock_id=NEW.stock_id AND holder IS (CASE NEW.inventory_source WHEN 'vehicle' THEN NEW.inventory_staff_id ELSE NULL END))
 - (SELECT coalesce(sum(p.qty),0) FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE p.job_id<>NEW.job_id AND p.stock_id=NEW.stock_id AND p.inventory_source=NEW.inventory_source AND (NEW.inventory_source='central' OR p.inventory_staff_id=NEW.inventory_staff_id) AND j.review_state<>'Freigegeben')
 THEN RAISE(ABORT,'Material für anderen Auftrag reserviert') END;
END;
