UPDATE staff SET email = CASE id
 WHEN 'pks-maurizio-desua' THEN 'maurizio.desua@pksag.ch'
 WHEN 'pks-marco-margiotta' THEN 'marco.margiotta@pksag.ch'
 WHEN 'pks-gaetano-mercante' THEN 'gaetano.mercante@pksag.ch'
END
WHERE role='Technik' AND trim(email)='' AND id IN ('pks-maurizio-desua','pks-marco-margiotta','pks-gaetano-mercante');
--> statement-breakpoint
INSERT INTO access_requests(user_id,email,name,status,role,staff_id,created,updated)
SELECT 'invite:' || s.id,s.email,s.name,'approved','Technik',s.id,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
FROM staff s WHERE s.role='Technik'
AND (s.id,s.email) IN (('pks-maurizio-desua','maurizio.desua@pksag.ch'),('pks-marco-margiotta','marco.margiotta@pksag.ch'),('pks-gaetano-mercante','gaetano.mercante@pksag.ch'))
AND NOT EXISTS (SELECT 1 FROM access_requests a WHERE a.staff_id=s.id OR lower(a.email)=lower(s.email));
