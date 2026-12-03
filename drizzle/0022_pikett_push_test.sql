-- Single requested delivery to the sole Apple registration present at confirmation.
INSERT INTO push_delivery(endpoint,kind)
SELECT endpoint,'pikett-test' FROM push_devices
WHERE endpoint LIKE 'https://web.push.apple.com/%'
AND (SELECT count(*) FROM push_devices)=1
AND unixepoch() < unixepoch('2026-11-21T00:00:00Z');
