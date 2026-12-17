-- Clean-slate Hardcore Shrimp Breeder schema overhaul (Multi-Tank Rack & Genetics)

DROP TABLE IF EXISTS tank_collectibles CASCADE;
DROP TABLE IF EXISTS tank_pellets CASCADE;
DROP TABLE IF EXISTS tank_botanicals CASCADE;
DROP TABLE IF EXISTS tank_equipment CASCADE;
DROP TABLE IF EXISTS placed_decor CASCADE;
DROP TABLE IF EXISTS market_orders CASCADE;
DROP TABLE IF EXISTS shrimp CASCADE;
DROP TABLE IF EXISTS journal_entries CASCADE;
DROP TABLE IF EXISTS user_inventory CASCADE;
DROP TABLE IF EXISTS tanks CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Users, Breeder Profile & Room-Level Upgrades
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  username        TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  cash_cents      INTEGER NOT NULL DEFAULT 3500 CHECK (cash_cents >= 0),
  reputation      INTEGER NOT NULL DEFAULT 0 CHECK (reputation >= 0),
  has_rodi_unit   BOOLEAN NOT NULL DEFAULT FALSE,
  has_tds_pen     BOOLEAN NOT NULL DEFAULT FALSE,
  has_drip_kit    BOOLEAN NOT NULL DEFAULT FALSE,
  max_rack_slots  INTEGER NOT NULL DEFAULT 8 CHECK (max_rack_slots BETWEEN 1 AND 8),
  last_rescue_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Multi-Tank Shrimp Rack (up to 8 independent tanks per user)
CREATE TABLE tanks (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rack_slot         INTEGER NOT NULL CHECK (rack_slot BETWEEN 1 AND 8),
  name              TEXT NOT NULL DEFAULT 'Tank #1',
  vessel_id         TEXT NOT NULL DEFAULT 'tank_5gal_starter',
  substrate_id      TEXT NOT NULL DEFAULT 'sub_inert_gravel',
  soil_buffering    REAL NOT NULL DEFAULT 0.0,
  soil_leach_hours  REAL NOT NULL DEFAULT 0.0,

  -- True authoritative chemistry (hidden from HUD until tested)
  ammonia           REAL NOT NULL DEFAULT 0.0,
  nitrite           REAL NOT NULL DEFAULT 0.0,
  nitrate           REAL NOT NULL DEFAULT 5.0,
  ph                REAL NOT NULL DEFAULT 7.2,
  gh                REAL NOT NULL DEFAULT 7.0,
  kh                REAL NOT NULL DEFAULT 4.0,
  tds               REAL NOT NULL DEFAULT 190.0,
  temperature       REAL NOT NULL DEFAULT 22.0,
  water_volume_pct  REAL NOT NULL DEFAULT 100.0,

  -- Biology & Visuals
  aob_colony        REAL NOT NULL DEFAULT 90.0,
  nob_colony        REAL NOT NULL DEFAULT 90.0,
  biofilm           REAL NOT NULL DEFAULT 65.0,
  algae_level       REAL NOT NULL DEFAULT 15.0,
  water_clarity     REAL NOT NULL DEFAULT 95.0,
  is_cycled         BOOLEAN NOT NULL DEFAULT TRUE,

  -- Milestone 2 Hazard Reserve
  planaria_level    REAL NOT NULL DEFAULT 0.0,

  -- Last player-measured test readings (JSONB of { value, testedAt } per param)
  last_tested_json  JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Social Visit Reserve
  is_public         BOOLEAN NOT NULL DEFAULT FALSE,
  share_slug        TEXT UNIQUE,

  login_grace_until TIMESTAMPTZ,
  last_simulated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, rack_slot)
);

CREATE INDEX idx_tanks_user_id ON tanks(user_id);

-- Installed Tank Hardware (filter, prefilter, heater, cooler, light, thermometer, feeding_dish)
CREATE TABLE tank_equipment (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  slot            TEXT NOT NULL,
  item_id         TEXT NOT NULL,
  target_temp     REAL,
  installed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tank_id, slot)
);

CREATE INDEX idx_tank_equipment_tank_id ON tank_equipment(tank_id);

-- Active Botanicals (Catappa leaf, Alder cones, Cholla wood)
CREATE TABLE tank_botanicals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,
  added_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_tank_botanicals_tank_id ON tank_botanicals(tank_id);

-- Individual Shrimp with Genetics, Grading & Mortality State
CREATE TABLE shrimp (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id             UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  species_id          TEXT NOT NULL,
  nickname            TEXT,
  sex                 TEXT NOT NULL CHECK (sex IN ('male', 'female')),
  color_line          TEXT NOT NULL DEFAULT 'red',
  grade_score         REAL NOT NULL DEFAULT 30.0,
  bee_alleles         TEXT[],
  tiger_alleles       TEXT[],
  eye_alleles         TEXT[],
  pattern_gene        TEXT,
  mother_id           UUID,
  father_id           UUID,

  life_stage          TEXT NOT NULL DEFAULT 'adult',
  health              REAL NOT NULL DEFAULT 100.0,
  stress              REAL NOT NULL DEFAULT 5.0,
  food_level          REAL NOT NULL DEFAULT 65.0,
  status              TEXT NOT NULL DEFAULT 'thriving',
  wrod_warning_until  TIMESTAMPTZ,
  is_saddled          BOOLEAN NOT NULL DEFAULT FALSE,
  is_berried          BOOLEAN NOT NULL DEFAULT FALSE,
  berried_until       TIMESTAMPTZ,
  berried_father_id   UUID,
  acclimating_until   TIMESTAMPTZ,
  hat_id              TEXT,
  born_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_shrimp_tank_id ON shrimp(tank_id);

-- Persisted Food Pellets
CREATE TABLE tank_pellets (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id                 UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  food_item_id            TEXT NOT NULL DEFAULT 'food_basic_pellet',
  in_feeding_dish         BOOLEAN NOT NULL DEFAULT FALSE,
  x                       REAL NOT NULL,
  y                       REAL NOT NULL,
  bites_remaining         INTEGER NOT NULL DEFAULT 3 CHECK (bites_remaining > 0),
  spawned_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_eaten_by_shrimp_id UUID REFERENCES shrimp(id) ON DELETE SET NULL
);

CREATE INDEX idx_tank_pellets_tank_id ON tank_pellets(tank_id);

-- Placed Plants, Hardscape & Whimsical Decor
CREATE TABLE placed_decor (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,
  x               INTEGER NOT NULL,
  y               INTEGER NOT NULL,
  layer           TEXT NOT NULL DEFAULT 'midground',
  flipped         BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_placed_decor_tank_id ON placed_decor(tank_id);

-- User Inventory (Consumables, Reagents, Remineralizers, Shipping Packs, Unplaced Gear/Decor/Hats)
CREATE TABLE user_inventory (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,
  quantity        INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY (user_id, item_id)
);

-- Rotating Specialty Breeder Orders
CREATE TABLE market_orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  species_id      TEXT NOT NULL,
  min_grade       REAL NOT NULL,
  require_oe      BOOLEAN NOT NULL DEFAULT FALSE,
  quantity_needed INTEGER NOT NULL,
  payout_cents    INTEGER NOT NULL,
  reputation_gain INTEGER NOT NULL DEFAULT 10,
  expires_at      TIMESTAMPTZ NOT NULL,
  completed_at    TIMESTAMPTZ
);

CREATE INDEX idx_market_orders_user_id ON market_orders(user_id);

-- Breeder Journal (Discovered Morphs & Best Grade Achieved)
CREATE TABLE journal_entries (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  species_id      TEXT NOT NULL,
  best_grade      REAL NOT NULL DEFAULT 0.0,
  discovered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, species_id)
);
