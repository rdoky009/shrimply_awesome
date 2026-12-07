-- Add optional equipped hat to individual shrimp
ALTER TABLE shrimp
  ADD COLUMN IF NOT EXISTS hat_id TEXT;
