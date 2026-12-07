CREATE INDEX IF NOT EXISTS team_member_viewer_account ON team_member_viewers(viewer_id);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS team_member_viewer_one_team
BEFORE INSERT ON team_member_viewers
WHEN EXISTS (SELECT 1 FROM team_member_viewers WHERE viewer_id=NEW.viewer_id AND member_id<>NEW.member_id)
BEGIN
  SELECT RAISE(ABORT, 'account already has a team');
END;
