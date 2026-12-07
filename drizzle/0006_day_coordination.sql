CREATE TABLE IF NOT EXISTS booth_queues (
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  circle_id TEXT NOT NULL,
  day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 3),
  status TEXT NOT NULL CHECK(status IN ('queued','outside','paused','clear')),
  note TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  PRIMARY KEY(team_id,member_id,circle_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS booth_queue_team_at ON booth_queues(team_id,at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS rendezvous (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  creator TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  invitee TEXT REFERENCES members(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 3),
  time TEXT NOT NULL,
  point TEXT NOT NULL CHECK(point IN ('east','entrance','west','other')),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS rendezvous_team ON rendezvous(team_id,day,time);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS rendezvous_replies (
  meeting_id TEXT NOT NULL REFERENCES rendezvous(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('going','arrived')),
  PRIMARY KEY(meeting_id,member_id)
);
