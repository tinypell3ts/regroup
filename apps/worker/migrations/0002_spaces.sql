-- Spaces and who's in them. Every member can see and edit everything in
-- a space.
CREATE TABLE space (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE member (
  space_id TEXT NOT NULL REFERENCES space (id),
  user_id TEXT NOT NULL REFERENCES user (id),
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (space_id, user_id)
);
CREATE INDEX member_user ON member (user_id);

-- An invite is kept only as the SHA-256 of its code. It works once,
-- until expires_at.
CREATE TABLE invite (
  code_hash TEXT PRIMARY KEY,
  space_id TEXT NOT NULL REFERENCES space (id),
  created_by TEXT NOT NULL REFERENCES user (id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_by TEXT REFERENCES user (id),
  used_at INTEGER
);
