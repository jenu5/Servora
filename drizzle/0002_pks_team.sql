ALTER TABLE staff ADD COLUMN job_title TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
WITH website_team(id,name,role,job_title) AS (
 VALUES
 ('pks-thomas-etter','Thomas Etter','Disposition','Geschäftsführer, Verkauf'),
 ('pks-renata-rado','Renata Rado','Disposition','Leitung Administration'),
 ('pks-franziska-etter','Franziska Etter','Disposition','Administration'),
 ('pks-beni-blank','Beni Blank','Disposition','Serviceleiter, Conceptberater'),
 ('pks-stephanie-inhelder','Stephanie Inhelder','Technik','Technik AD, Kundenbetreuung'),
 ('pks-jenusan-tharmarajah','Jenusan Tharmarajah','Technik','Technik AD'),
 ('pks-gaetano-mercante','Gaetano Mercante','Technik','Technik AD'),
 ('pks-maurizio-desua','Maurizio DeSua','Technik','Technik AD'),
 ('pks-marco-margiotta','Marco Margiotta','Technik','Technik AD'),
 ('pks-ernst-pauli','Ernst Pauli','Technik','Techniksupport Inhouse')
)
INSERT INTO staff (id,name,email,phone,role,region,job_title)
SELECT team.id,team.name,'','',team.role,'',team.job_title FROM website_team team
WHERE NOT EXISTS (SELECT 1 FROM staff existing WHERE lower(trim(existing.name))=lower(team.name))
ON CONFLICT(id) DO NOTHING;
--> statement-breakpoint
UPDATE staff SET job_title=CASE lower(trim(name))
 WHEN 'thomas etter' THEN 'Geschäftsführer, Verkauf'
 WHEN 'renata rado' THEN 'Leitung Administration'
 WHEN 'franziska etter' THEN 'Administration'
 WHEN 'beni blank' THEN 'Serviceleiter, Conceptberater'
 WHEN 'stephanie inhelder' THEN 'Technik AD, Kundenbetreuung'
 WHEN 'jenusan tharmarajah' THEN 'Technik AD'
 WHEN 'gaetano mercante' THEN 'Technik AD'
 WHEN 'maurizio desua' THEN 'Technik AD'
 WHEN 'marco margiotta' THEN 'Technik AD'
 WHEN 'ernst pauli' THEN 'Techniksupport Inhouse'
 ELSE job_title END
WHERE job_title='';
