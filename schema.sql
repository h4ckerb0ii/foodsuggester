-- Cloud-sync storage for FoodMap. One row per (user, place).
-- user_hash = SHA-256/HMAC of the user's sync key — the raw key is never stored.
-- Named sync_places (not "places") so it can never collide with an older table in the same D1 database.
CREATE TABLE IF NOT EXISTS sync_places (
  user_hash  TEXT    NOT NULL,
  id         TEXT    NOT NULL,
  data       TEXT    NOT NULL,            -- JSON of the place
  updated_at INTEGER NOT NULL,            -- ms since epoch (clamped server-side)
  deleted    INTEGER NOT NULL DEFAULT 0,  -- 1 = tombstone
  PRIMARY KEY (user_hash, id)
);
CREATE INDEX IF NOT EXISTS idx_sync_places_user ON sync_places (user_hash, updated_at);
