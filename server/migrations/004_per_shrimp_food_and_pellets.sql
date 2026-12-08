-- Move food tracking from tank-level to individual shrimp and persist food pellets

ALTER TABLE shrimp
  ADD COLUMN IF NOT EXISTS food_level REAL NOT NULL DEFAULT 65.0;

-- Backfill existing shrimp with their parent tank's food_level before dropping tanks.food_level
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'tanks' AND column_name = 'food_level'
  ) THEN
    UPDATE shrimp s
    SET food_level = GREATEST(0, LEAST(100, t.food_level))
    FROM tanks t
    WHERE s.tank_id = t.id;

    ALTER TABLE tanks DROP COLUMN food_level;
  END IF;
END $$;

-- Persisted Food Pellets sitting/sinking in a Tank
CREATE TABLE IF NOT EXISTS tank_pellets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  x               REAL NOT NULL,
  y               REAL NOT NULL,
  bites_remaining INTEGER NOT NULL DEFAULT 3 CHECK (bites_remaining > 0),
  spawned_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tank_pellets_tank_id ON tank_pellets(tank_id);
