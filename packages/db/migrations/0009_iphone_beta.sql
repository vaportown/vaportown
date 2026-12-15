-- Consent only. Invitations use the existing verified address on users.
CREATE TABLE IF NOT EXISTS iphone_beta_requests (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_at_ms INTEGER NOT NULL CHECK (requested_at_ms >= 0)
);
