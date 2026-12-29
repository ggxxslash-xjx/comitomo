CREATE TABLE team_stock (
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 3),
  task_key TEXT NOT NULL,
  reporter TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('sold','available')),
  at INTEGER NOT NULL,
  PRIMARY KEY(team_id,day,task_key)
);
--> statement-breakpoint
CREATE TRIGGER board_stock_insert AFTER INSERT ON team_stock BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_stock_update AFTER UPDATE ON team_stock BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
