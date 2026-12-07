CREATE TABLE IF NOT EXISTS cash_reports (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 3),
  zone TEXT NOT NULL,
  method TEXT NOT NULL CHECK(method IN ('map','gps')),
  reported_at INTEGER NOT NULL,
  PRIMARY KEY(member_id,day)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cash_requests (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 3),
  requester TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  target TEXT,
  supporter TEXT,
  supporter_name TEXT,
  amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 9999999),
  zone TEXT NOT NULL,
  meeting TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('open','accepted','handed','received','cancelled','expired')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cash_requests_team ON cash_requests(team_id,day,created_at);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS cash_one_active_per_person ON cash_requests(team_id,day,requester)
  WHERE status IN ('open','accepted','handed');
