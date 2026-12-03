CREATE TABLE mfa_accounts(user_id TEXT PRIMARY KEY, seed TEXT NOT NULL, recovery TEXT NOT NULL, last_step INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE mfa_sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES mfa_accounts(user_id) ON DELETE CASCADE, factor_id TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX mfa_sessions_expiry ON mfa_sessions(expires);
--> statement-breakpoint
CREATE TABLE mfa_attempts(user_id TEXT PRIMARY KEY, since INTEGER NOT NULL, attempts INTEGER NOT NULL);
