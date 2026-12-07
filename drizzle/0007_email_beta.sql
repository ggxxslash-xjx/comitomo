CREATE TABLE IF NOT EXISTS email_beta_invites (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  paid INTEGER NOT NULL DEFAULT 0 CHECK(paid IN (0,1)),
  revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1)),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS email_beta_codes (
  invite_id TEXT PRIMARY KEY REFERENCES email_beta_invites(id) ON DELETE CASCADE,
  challenge TEXT NOT NULL,
  proof TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS email_beta_sessions (
  token_hash TEXT PRIMARY KEY,
  invite_id TEXT NOT NULL REFERENCES email_beta_invites(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS email_beta_sessions_invite ON email_beta_sessions(invite_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS email_beta_sessions_expiration ON email_beta_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS team_member_viewers (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL
);
