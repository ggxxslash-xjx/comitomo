CREATE TABLE IF NOT EXISTS settlement_payments (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  payer TEXT NOT NULL,
  payee TEXT NOT NULL,
  payer_name TEXT NOT NULL,
  payee_name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 9007199254740991),
  status TEXT NOT NULL CHECK(status IN ('pending','confirmed','cancelled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK(payer<>payee)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS settlement_payments_team ON settlement_payments(team_id, payer, payee);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS settlement_one_pending_per_pair
ON settlement_payments(team_id, MIN(payer,payee), MAX(payer,payee)) WHERE status='pending';
