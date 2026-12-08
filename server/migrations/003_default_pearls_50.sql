-- Align default starting Pearl balance with architecture spec (50 Pearls)
ALTER TABLE users
  ALTER COLUMN pearls SET DEFAULT 50;
