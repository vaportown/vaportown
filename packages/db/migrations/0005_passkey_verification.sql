-- 0005_passkey_verification.sql
-- Additive only. Existing rows keep their values; no data is rewritten or removed.

-- Passkeys registered before server-side WebAuthn verification have
-- verified_at_ms = NULL and can no longer sign in until re-registered.
ALTER TABLE passkeys ADD COLUMN verified_at_ms INTEGER;
ALTER TABLE passkeys ADD COLUMN algorithm INTEGER;

-- Server-issued single-use WebAuthn challenges, bound to one purpose.
CREATE TABLE IF NOT EXISTS webauthn_challenges (
  challenge TEXT PRIMARY KEY NOT NULL,
  purpose TEXT NOT NULL,
  account_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  consumed_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expires
  ON webauthn_challenges (expires_at_ms);
