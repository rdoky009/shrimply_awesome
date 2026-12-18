-- Healthy shed exuviae remain on the substrate for calcium recycling before dissolving.
CREATE TABLE IF NOT EXISTS tank_exuviae (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id    UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  x          REAL NOT NULL,
  y          REAL NOT NULL,
  spawned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tank_exuviae_tank_id ON tank_exuviae(tank_id);
