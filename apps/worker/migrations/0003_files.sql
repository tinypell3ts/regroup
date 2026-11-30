-- Each space's files in R2, by the SHA-256 hash of their content, with
-- their size, so the Worker knows what a space holds without listing R2.
CREATE TABLE file (
  space_id TEXT NOT NULL REFERENCES space (id),
  hash TEXT NOT NULL,
  size INTEGER NOT NULL,
  stored_at INTEGER NOT NULL,
  PRIMARY KEY (space_id, hash)
);
