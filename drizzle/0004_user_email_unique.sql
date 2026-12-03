CREATE UNIQUE INDEX IF NOT EXISTS access_requests_invitation_email ON access_requests(lower(email)) WHERE user_id LIKE 'invite:%';
