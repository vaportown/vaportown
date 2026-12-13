-- A space survives its creator. Only memberships and
-- per-person retries refer to sign-ins. Contributors choose a name within the space.
CREATE TABLE IF NOT EXISTS shared_spaces (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  owner_id TEXT,
  transfer_to TEXT,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  audience INTEGER NOT NULL DEFAULT 1 CHECK (audience > 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK (archived = 1 OR owner_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS space_members (
  id TEXT PRIMARY KEY NOT NULL,
  space_id TEXT NOT NULL REFERENCES shared_spaces(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  generation TEXT NOT NULL,
  recipient TEXT NOT NULL,
  label TEXT NOT NULL,
  UNIQUE(space_id, account_id)
);
CREATE INDEX IF NOT EXISTS space_member_by_person ON space_members(account_id);

-- Invitations use an opaque address, including when no sign-in matches it.
CREATE TABLE IF NOT EXISTS space_invites (
  id TEXT PRIMARY KEY NOT NULL,
  space_id TEXT NOT NULL REFERENCES shared_spaces(id) ON DELETE CASCADE,
  issuer TEXT NOT NULL REFERENCES space_members(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  UNIQUE(space_id, recipient)
);
CREATE INDEX IF NOT EXISTS space_invite_by_recipient ON space_invites(recipient, expires_at_ms);
CREATE INDEX IF NOT EXISTS space_invite_by_issuer ON space_invites(issuer);

CREATE TABLE IF NOT EXISTS space_items (
  id TEXT PRIMARY KEY NOT NULL,
  space_id TEXT NOT NULL REFERENCES shared_spaces(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  author_label TEXT NOT NULL,
  title TEXT NOT NULL,
  note TEXT NOT NULL,
  url TEXT NOT NULL,
  date TEXT NOT NULL,
  tag TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0)
);
CREATE INDEX IF NOT EXISTS space_items_by_space ON space_items(space_id, created_at_ms, id);

CREATE TABLE IF NOT EXISTS space_offers (
  id TEXT PRIMARY KEY NOT NULL,
  space_id TEXT NOT NULL REFERENCES shared_spaces(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  author_label TEXT NOT NULL,
  publisher TEXT NOT NULL,
  app_id TEXT NOT NULL,
  app_version INTEGER NOT NULL,
  digest TEXT NOT NULL,
  package TEXT NOT NULL CHECK (length(CAST(package AS BLOB)) <= 8192),
  created_at_ms INTEGER NOT NULL,
  UNIQUE(space_id, publisher, app_id, app_version)
);

-- A request ID belongs to one person across all destinations. Keep its
-- digest after the space closes so a late retry cannot recreate the space.
CREATE TABLE IF NOT EXISTS space_requests (
  account_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  digest TEXT NOT NULL,
  attempt TEXT NOT NULL,
  space_id TEXT NOT NULL,
  generation TEXT,
  result_id TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL,
  invited INTEGER NOT NULL CHECK (invited IN (0, 1)),
  PRIMARY KEY(account_id, request_id)
);
CREATE INDEX IF NOT EXISTS space_requests_by_time ON space_requests(account_id, created_at_ms);
CREATE INDEX IF NOT EXISTS space_invites_by_time ON space_requests(account_id, created_at_ms) WHERE invited = 1;

-- This also runs when sign-in deletion removes a membership. Losing the
-- owner archives the collection. Only the final departure closes it.
CREATE TRIGGER IF NOT EXISTS space_member_departure AFTER DELETE ON space_members
BEGIN
  DELETE FROM space_invites WHERE space_id = OLD.space_id AND recipient = OLD.recipient;
  UPDATE shared_spaces
     SET audience = audience + 1, version = version + 1,
         archived = CASE WHEN owner_id = OLD.id THEN 1 ELSE archived END,
         transfer_to = CASE WHEN owner_id = OLD.id OR transfer_to = OLD.id THEN NULL ELSE transfer_to END,
         owner_id = CASE WHEN owner_id = OLD.id THEN NULL ELSE owner_id END
   WHERE id = OLD.space_id;
  DELETE FROM shared_spaces
   WHERE id = OLD.space_id AND NOT EXISTS (SELECT 1 FROM space_members WHERE space_id = OLD.space_id);
END;
