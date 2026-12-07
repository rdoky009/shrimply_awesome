-- Initial schema for Shrimply Awesome (multi-tank & social-visit ready)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Users & Auth
CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  username        TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  pearls          INTEGER NOT NULL DEFAULT 20 CHECK (pearls >= 0),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Terrarium Tanks (1 per user in MVP; multi-tank & friend visits ready)
CREATE TABLE IF NOT EXISTS tanks (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                          TEXT NOT NULL DEFAULT 'Sunlit Desk Jar',
  jar_tier_id                   TEXT NOT NULL DEFAULT 'mason_jar',
  water_clarity                 REAL NOT NULL DEFAULT 92.0,
  food_level                    REAL NOT NULL DEFAULT 65.0,
  algae_level                   REAL NOT NULL DEFAULT 18.0,
  had_thick_algae               BOOLEAN NOT NULL DEFAULT FALSE,
  was_sulking                   BOOLEAN NOT NULL DEFAULT FALSE,
  molt_accumulator_seconds      REAL NOT NULL DEFAULT 0.0,
  breeding_accumulator_seconds  REAL NOT NULL DEFAULT 0.0,
  last_water_refresh_at         TIMESTAMPTZ,
  is_public                     BOOLEAN NOT NULL DEFAULT FALSE,
  share_slug                    TEXT UNIQUE,
  last_simulated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tanks_user_id ON tanks(user_id);

-- Individual Shrimp in a Tank
CREATE TABLE IF NOT EXISTS shrimp (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id                   UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  species_id                TEXT NOT NULL,
  nickname                  TEXT,
  life_stage                TEXT NOT NULL DEFAULT 'adult',
  age_seconds               REAL NOT NULL DEFAULT 64800.0,
  is_berried                BOOLEAN NOT NULL DEFAULT FALSE,
  berried_remaining_seconds REAL NOT NULL DEFAULT 0.0,
  x                         INTEGER NOT NULL DEFAULT 140,
  y                         INTEGER NOT NULL DEFAULT 120,
  facing                    TEXT NOT NULL DEFAULT 'right',
  born_at                   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shrimp_tank_id ON shrimp(tank_id);

-- Placed Decor / Plants inside a Tank
CREATE TABLE IF NOT EXISTS placed_decor (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,
  x               INTEGER NOT NULL,
  y               INTEGER NOT NULL,
  layer           TEXT NOT NULL DEFAULT 'midground',
  flipped         BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_placed_decor_tank_id ON placed_decor(tank_id);

-- Unplaced Owned Decor Inventory
CREATE TABLE IF NOT EXISTS user_inventory (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,
  quantity        INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY (user_id, item_id)
);

-- Uncollected Molts / Pearls sitting on the substrate
CREATE TABLE IF NOT EXISTS tank_collectibles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL DEFAULT 'molt_pearl',
  pearl_value     INTEGER NOT NULL DEFAULT 5,
  x               INTEGER NOT NULL,
  y               INTEGER NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tank_collectibles_tank_id ON tank_collectibles(tank_id);

-- Shrimp Journal (Discovered Species per User)
CREATE TABLE IF NOT EXISTS journal_entries (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  species_id      TEXT NOT NULL,
  discovered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, species_id)
);
