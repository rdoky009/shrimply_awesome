-- Backfill columns added to 006 after initial dev DB migration
ALTER TABLE tanks
  ADD COLUMN IF NOT EXISTS login_grace_until TIMESTAMPTZ;

ALTER TABLE shrimp
  ADD COLUMN IF NOT EXISTS berried_father_id UUID;
