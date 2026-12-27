ALTER TABLE teams ADD COLUMN board_rev INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE teams ADD COLUMN room_seq INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE teams ADD COLUMN room_epoch INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE room_posts (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 3),
  author TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('chat','note','circle','route')),
  circle_id TEXT NOT NULL,
  text TEXT NOT NULL,
  at INTEGER NOT NULL,
  photo TEXT,
  UNIQUE(team_id,id)
);
--> statement-breakpoint
CREATE INDEX room_by_day ON room_posts(team_id,day,seq);
--> statement-breakpoint
CREATE INDEX room_by_sender ON room_posts(author,at);
--> statement-breakpoint
CREATE TRIGGER room_insert AFTER INSERT ON room_posts BEGIN
  UPDATE teams SET room_seq=NEW.seq WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER room_note_removed AFTER DELETE ON room_posts WHEN OLD.kind='note' BEGIN
  UPDATE teams SET room_epoch=room_epoch+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_members_insert AFTER INSERT ON members BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_members_update AFTER UPDATE ON members BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_members_delete AFTER DELETE ON members BEGIN
  UPDATE teams SET board_rev=board_rev+1,room_epoch=room_epoch+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_watch_insert AFTER INSERT ON watch BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_watch_update AFTER UPDATE ON watch BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_watch_delete AFTER DELETE ON watch BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_cash_reports_insert AFTER INSERT ON cash_reports BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=(SELECT team_id FROM members WHERE id=NEW.member_id);
END;
--> statement-breakpoint
CREATE TRIGGER board_cash_reports_update AFTER UPDATE ON cash_reports BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=(SELECT team_id FROM members WHERE id=NEW.member_id);
END;
--> statement-breakpoint
CREATE TRIGGER board_cash_reports_delete AFTER DELETE ON cash_reports BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=(SELECT team_id FROM members WHERE id=OLD.member_id);
END;
--> statement-breakpoint
CREATE TRIGGER board_cash_requests_insert AFTER INSERT ON cash_requests BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_cash_requests_update AFTER UPDATE ON cash_requests BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_cash_requests_delete AFTER DELETE ON cash_requests BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_settlement_payments_insert AFTER INSERT ON settlement_payments BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_settlement_payments_update AFTER UPDATE ON settlement_payments BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_settlement_payments_delete AFTER DELETE ON settlement_payments BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_purchase_tasks_insert AFTER INSERT ON purchase_tasks BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_purchase_tasks_update AFTER UPDATE ON purchase_tasks BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_purchase_tasks_delete AFTER DELETE ON purchase_tasks BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_booth_queues_insert AFTER INSERT ON booth_queues BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_booth_queues_update AFTER UPDATE ON booth_queues BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_booth_queues_delete AFTER DELETE ON booth_queues BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_rendezvous_insert AFTER INSERT ON rendezvous BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_rendezvous_update AFTER UPDATE ON rendezvous BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=NEW.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_rendezvous_delete AFTER DELETE ON rendezvous BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=OLD.team_id;
END;
--> statement-breakpoint
CREATE TRIGGER board_rendezvous_replies_insert AFTER INSERT ON rendezvous_replies BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=(SELECT team_id FROM rendezvous WHERE id=NEW.meeting_id);
END;
--> statement-breakpoint
CREATE TRIGGER board_rendezvous_replies_update AFTER UPDATE ON rendezvous_replies BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=(SELECT team_id FROM rendezvous WHERE id=NEW.meeting_id);
END;
--> statement-breakpoint
CREATE TRIGGER board_rendezvous_replies_delete AFTER DELETE ON rendezvous_replies BEGIN
  UPDATE teams SET board_rev=board_rev+1 WHERE id=(SELECT team_id FROM rendezvous WHERE id=OLD.meeting_id);
END;
