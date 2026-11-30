-- Accounts. Timestamps are UTC milliseconds. The server never sees a
-- password: key_hash is an HMAC of the key the device stretched from it.
CREATE TABLE user (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  key_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- A session is kept only as the SHA-256 of its token.
CREATE TABLE session (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user (id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  renewed_at INTEGER NOT NULL
);
CREATE INDEX session_user ON session (user_id);

-- Wrong passwords per email, for limiting guesses.
CREATE TABLE sign_in_failure (
  email TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  first_at INTEGER NOT NULL
);
