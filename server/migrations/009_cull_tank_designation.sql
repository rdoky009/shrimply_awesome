-- Dedicated Cull / Skittles Tank designation for a rack tank
ALTER TABLE tanks
  ADD COLUMN IF NOT EXISTS is_cull_tank BOOLEAN NOT NULL DEFAULT FALSE;
