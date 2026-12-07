CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK(role IN ('owner','member')),
  doc TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS member_team ON members(team_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS watch (
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  circle_id TEXT NOT NULL,
  cursor TEXT NOT NULL DEFAULT '',
  run_at INTEGER NOT NULL,
  events TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY(team_id,circle_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ai_quota (
  key TEXT PRIMARY KEY,
  slot INTEGER NOT NULL,
  count INTEGER NOT NULL
);
