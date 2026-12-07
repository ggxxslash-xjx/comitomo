CREATE TABLE IF NOT EXISTS purchase_tasks (
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 3),
  task_key TEXT NOT NULL,
  buyer TEXT NOT NULL DEFAULT '',
  requester TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  notify TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL CHECK(revision>0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(team_id,day,task_key)
);
