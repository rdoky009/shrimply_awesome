-- Scientific accuracy & 2025-2026 breeder economy schema extensions:
-- 1. Optical Refractometer room upgrade & Sulawesi 8.5 CO2+aeration prep bucket on users
-- 2. Stoichiometric non_hardness_tds & microbial biofilter_ph_affinity on tanks

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS has_refractometer BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS sulawesi_85_prep_ready_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sulawesi_85_batches_ready INTEGER NOT NULL DEFAULT 0 CHECK (sulawesi_85_batches_ready >= 0);

ALTER TABLE tanks
  ADD COLUMN IF NOT EXISTS non_hardness_tds REAL NOT NULL DEFAULT 20.0,
  ADD COLUMN IF NOT EXISTS biofilter_ph_affinity REAL NOT NULL DEFAULT 7.2;
