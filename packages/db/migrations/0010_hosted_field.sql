-- A deleted UUID remains reserved so a delayed first save cannot restore a board.
-- Account deletion removes the reservation and every active board.
CREATE TABLE IF NOT EXISTS hosted_field_boards (
  account_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL CHECK (length(id) = 36),
  name TEXT,
  version INTEGER,
  updated_at_ms INTEGER,
  entries TEXT,
  PRIMARY KEY (account_id, id),
  CHECK (
    (entries IS NULL AND name IS NULL AND version IS NULL AND updated_at_ms IS NULL)
    OR
    (entries IS NOT NULL AND name IS NOT NULL AND version IS NOT NULL AND updated_at_ms IS NOT NULL
      AND length(name) BETWEEN 1 AND 80
      AND version BETWEEN 1 AND 9007199254740991 AND updated_at_ms >= 0
      AND length(CAST(entries AS BLOB)) <= 262144
      AND json_valid(entries) AND json_type(entries) = 'array'
      AND json_array_length(entries) BETWEEN 1 AND 200)
  )
);

CREATE INDEX IF NOT EXISTS hosted_field_active
  ON hosted_field_boards (account_id, updated_at_ms DESC, id) WHERE entries IS NOT NULL;
