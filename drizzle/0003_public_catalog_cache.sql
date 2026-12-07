CREATE TABLE IF NOT EXISTS public_catalog_cache (
  cache_key TEXT PRIMARY KEY,
  payload TEXT,
  expires_at INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS public_catalog_cache_expiry
ON public_catalog_cache(expires_at);
