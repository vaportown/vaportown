-- Keep the request with the one-time sign-in link, even across browsers.
ALTER TABLE magic_links ADD COLUMN intent TEXT;

-- Only a verified account can request a call. Never store the calendar URL.
CREATE TABLE IF NOT EXISTS enterprise_calls (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_at_ms INTEGER NOT NULL,
  attempted_at_ms INTEGER,
  delivery TEXT NOT NULL DEFAULT 'waiting'
    CHECK (delivery IN ('waiting', 'sending', 'sent', 'failed')),
  CHECK ((delivery = 'waiting') = (attempted_at_ms IS NULL))
);
