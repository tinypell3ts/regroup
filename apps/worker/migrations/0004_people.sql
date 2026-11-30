-- People's own names and photos, kept with their account so they're the
-- same in every space. The photo is a small square in R2, under people/,
-- by the SHA-256 hash of its content.
ALTER TABLE user ADD COLUMN name TEXT;
ALTER TABLE user ADD COLUMN photo_hash TEXT;
