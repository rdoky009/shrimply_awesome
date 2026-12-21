# Technical Architecture — Shrimply Awesome (Hardcore Breeder Edition)

## 1. Tech Stack

- **Frontend:** Vite + React + TypeScript + HTML5 Canvas 2D
- **Backend:** Node.js + Express + TypeScript
- **Database:** PostgreSQL 16 (versioned SQL migrations in `server/migrations/` + typed `pg` queries)
- **Shared Core:** Pure TypeScript package (`shared/`) imported by both `client/` and `server/` for types, static catalogs, water chemistry, genetics, and deterministic simulation math.

---

## 2. Repository Structure (Monorepo)

```text
shrimply_awesome/
├── AGENTS.md
├── docs/
│   ├── PRODUCT.md
│   ├── SIMULATION.md
│   ├── SHRIMP_AND_ITEMS.md
│   ├── ARCHITECTURE.md
│   ├── DESIGN.md
│   └── ROADMAP.md
├── package.json              # npm workspaces root
├── docker-compose.yml        # Dev stack: app container (API + Vite) + PostgreSQL 16
├── shared/                   # Pure TS (no DOM, no Express)
│   └── src/
│       ├── types/            # Tank, Chemistry, Genetics, Equipment, Market, Action, API DTOs
│       ├── catalog/          # species.ts, equipment.ts, substrates.ts, consumables.ts, vessels.ts, decor.ts, hats.ts
│       └── sim/              # catchup.ts, nitrogen.ts, chemistry.ts, mortality.ts, genetics.ts, pricing.ts, constants.ts
├── server/                   # Node + Express + Postgres
│   ├── migrations/           # Versioned SQL migrations (clean-slate hardcore schema)
│   └── src/
│       ├── index.ts          # Express app bootstrap
│       ├── db/               # pg pool & query helpers
│       ├── auth/             # Password hashing & HTTP-only session cookie
│       ├── routes/           # /api/auth, /api/tanks, /api/shop, /api/market, /api/journal
│       └── services/         # Authoritative catch-up, tank actions, transfers, breeding, market orders
└── client/                   # Vite + React + Canvas 2D
    ├── public/
    │   └── assets/           # Drop-in custom pixel-art PNGs live here
    └── src/
        ├── assets/           # assetManifest.ts + SpriteLoader (PNG or placeholder fallback)
        ├── engine/           # Canvas loop, shrimp steering/zoomies AI, particles, algae grid
        ├── renderer/         # Pixel-crisp Canvas 2D renderer (tank, substrate, hardware, decor, shrimp, WROD/saddle)
        ├── api/              # Typed REST client
        ├── state/            # React store synced with server rack & tank snapshots
        └── components/       # Shrimp Rack switcher, Test Kit modal, Grading Cup, Drip Acclimation, Market, Shop, Journal
```

---

## 3. Authoritative Simulation & Sync Flow

1. **On Load (`GET /api/tanks` & `GET /api/tanks/:tankId`):**
   - Server fetches the user's rack summary and the selected tank's full state (chemistry, equipment, botanicals, shrimp, pellets, decor).
   - Server runs `simulateElapsedTime(tankState, now, { isOfflineCatchup: true })` from `shared/sim`; each simulated event is stamped additively with `tankId` and `occurredAt`, and results expose `offlineCatchup` alongside `elapsedSeconds`/`offlineClamped`.
   - Offline safety cap clamps shrimp `health >= 20` and suspends lethal mortality rolls during unattended catch-up.
   - Server persists updated state & `last_simulated_at = now` in a transaction, returning the canonical `TankSnapshot` (which exposes `lastTestedReadings` rather than raw untested chemistry to the HUD). Rack responses also include `tankSnapshots` (for client-only rack-wide Day Book/Return Briefing derivation) and both rack/detail responses include additive `catchUp` metadata (`tankId`, `elapsedSeconds`, `offlineCatchup`, `offlineClamped`); no database schema change is required.
   - The client clocks **Absence** locally per user (versioned `localStorage` visit stamp) to decide when to show a **Return Briefing** from attributed catch-up events and current snapshot state; no server-side briefing state is persisted.
2. **During Active Play (Client Canvas Loop):**
   - `requestAnimationFrame` renders crisp `320 × 200` pixel-art movement (state-linked grazing/resting tells, startle darts, breeding zoomies, sinking pellets, sponge bubbles, algae cells) plus reduced-motion static fallback and short canvas action effects (ripple/net/scrape/pour pulses).
   - Lightweight 1Hz local tick advances active timers (acclimation timers, pellet age, subtle visual cues) using `shared/sim`.
3. **On Player Action (`POST /api/tanks/:tankId/actions`):**
   - Client sends typed actions (`TEST_WATER`, `CHECK_TDS`, `CHECK_SALINITY`, `PREP_SULAWESI_85`, `WATER_CHANGE`, `TOP_OFF`, `DOSE_AMMONIA`, `DOSE_BACTERIA`, `SEED_SPONGE`, `RINSE_SPONGE`, `FEED`, `EAT_PELLET`, `SCRAPE_ALGAE`, `INSTALL_EQUIPMENT`, `SET_TEMP`, `ADD_BOTANICAL`, `RESET_SUBSTRATE`, `HOT_SWAP_UGF`, `TRANSFER_SHRIMP`, `REMOVE_DEAD_SHRIMP`, `RENAME_TANK`, `RENAME_SHRIMP`, `SET_CULL_TANK`, `PLACE_DECOR`, `MOVE_DECOR`, `FLIP_DECOR`, `REMOVE_DECOR`, `EQUIP_HAT`).
   - Server catches up to `now` (with `isOfflineCatchup: false` for short live intervals), validates costs/inventory, applies the mutation atomically in Postgres, and returns the updated snapshot.

---

## 4. Clean-Slate PostgreSQL Schema (Multi-Tank & Social Ready)

On the `feat/hardcore-shrimp-sim` branch, a versioned clean-slate SQL migration establishes the hardcore breeder schema:

```sql
-- Users, Breeder Profile & Room-Level Upgrades
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  username        TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  cash_cents      INTEGER NOT NULL DEFAULT 3500 CHECK (cash_cents >= 0), -- $35.00 starter budget
  reputation      INTEGER NOT NULL DEFAULT 0 CHECK (reputation >= 0),
  has_rodi_unit             BOOLEAN NOT NULL DEFAULT FALSE,
  has_tds_pen               BOOLEAN NOT NULL DEFAULT FALSE,
  has_drip_kit              BOOLEAN NOT NULL DEFAULT FALSE,
  has_refractometer         BOOLEAN NOT NULL DEFAULT FALSE,
  sulawesi_85_prep_ready_at TIMESTAMPTZ,
  sulawesi_85_batches_ready INTEGER NOT NULL DEFAULT 0 CHECK (sulawesi_85_batches_ready >= 0),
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
  soil_buffering    REAL NOT NULL DEFAULT 0.0,     -- [0..100] for active aquasoil
  soil_leach_hours  REAL NOT NULL DEFAULT 0.0,     -- remaining initial ammonia leach window

  -- True authoritative chemistry (hidden from HUD until tested)
  ammonia           REAL NOT NULL DEFAULT 0.0,     -- ppm
  nitrite           REAL NOT NULL DEFAULT 0.0,     -- ppm
  nitrate           REAL NOT NULL DEFAULT 5.0,     -- ppm
  ph                REAL NOT NULL DEFAULT 7.2,
  gh                     REAL NOT NULL DEFAULT 7.0,
  kh                     REAL NOT NULL DEFAULT 4.0,
  non_hardness_tds       REAL NOT NULL DEFAULT 20.0,    -- non-GH/KH dissolved salts (incl. brackish marine salts)
  tds                    REAL NOT NULL DEFAULT 185.0,   -- derived stoichiometrically from GH, KH, non_hardness_tds & NO3
  temperature            REAL NOT NULL DEFAULT 22.0,    -- Celsius
  water_volume_pct       REAL NOT NULL DEFAULT 100.0,   -- drops with evaporation

  -- Biology & Visuals
  aob_colony             REAL NOT NULL DEFAULT 90.0,    -- [0..100] AOA / comammox / AOB guild
  nob_colony             REAL NOT NULL DEFAULT 90.0,    -- [0..100] NOB / comammox guild
  biofilter_ph_affinity  REAL NOT NULL DEFAULT 7.2,     -- pH regime the nitrifier guild adapted to
  biofilm           REAL NOT NULL DEFAULT 65.0,    -- [0..100]
  algae_level       REAL NOT NULL DEFAULT 15.0,    -- [0..100]
  water_clarity     REAL NOT NULL DEFAULT 95.0,    -- [0..100]
  is_cycled         BOOLEAN NOT NULL DEFAULT TRUE,

  -- Milestone 2 Hazard Reserve
  planaria_level    REAL NOT NULL DEFAULT 0.0,

  -- Last player-measured test readings (JSONB of { value, testedAt } per param)
  last_tested_json  JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Social Visit Reserve
  is_public         BOOLEAN NOT NULL DEFAULT FALSE,
  share_slug        TEXT UNIQUE,

  is_cull_tank      BOOLEAN NOT NULL DEFAULT FALSE,
  login_grace_until TIMESTAMPTZ,
  last_simulated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, rack_slot)
);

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

-- Active Botanicals (Catappa leaf, Alder cones, Cholla wood)
CREATE TABLE tank_botanicals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,
  added_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL
);

-- Individual Shrimp with Genetics, Grading & Mortality State
CREATE TABLE shrimp (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id             UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  species_id          TEXT NOT NULL,
  nickname            TEXT,
  sex                 TEXT NOT NULL CHECK (sex IN ('male', 'female')),
  color_line          TEXT NOT NULL DEFAULT 'red',
  grade_score         REAL NOT NULL DEFAULT 30.0,        -- [0..100]
  bee_alleles         TEXT[],                            -- e.g. ARRAY['C','TB'] for Caridina
  tiger_alleles       TEXT[],                            -- e.g. ARRAY['N','T']
  eye_alleles         TEXT[],                            -- e.g. ARRAY['N','OE']
  pattern_gene        TEXT,                              -- e.g. 'striped' | 'mosura' | 'zebra_pinto' | 'galaxy_fishbone'
  mother_id           UUID,
  father_id           UUID,

  life_stage          TEXT NOT NULL DEFAULT 'adult',     -- 'shrimplet' | 'adult'
  health              REAL NOT NULL DEFAULT 100.0,       -- [0..100]
  stress              REAL NOT NULL DEFAULT 5.0,         -- [0..100]
  food_level          REAL NOT NULL DEFAULT 65.0,        -- [0..100]
  status              TEXT NOT NULL DEFAULT 'thriving',  -- 'thriving' | 'normal' | 'stressed' | 'wrod_warning' | 'dead'
  wrod_warning_until  TIMESTAMPTZ,
  is_saddled          BOOLEAN NOT NULL DEFAULT FALSE,
  is_berried          BOOLEAN NOT NULL DEFAULT FALSE,
  berried_until       TIMESTAMPTZ,
  berried_father_id   UUID,
  acclimating_until   TIMESTAMPTZ,
  hat_id              TEXT,                              -- optional cosmetic Shrimp Hat
  born_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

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

-- Healthy Shed Exuviae (remain on substrate for calcium recycling before dissolving)
CREATE TABLE tank_exuviae (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id    UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  x          REAL NOT NULL,
  y          REAL NOT NULL,
  spawned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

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

-- Breeder Journal (Discovered Morphs & Best Grade Achieved)
CREATE TABLE journal_entries (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  species_id      TEXT NOT NULL,
  best_grade      REAL NOT NULL DEFAULT 0.0,
  discovered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, species_id)
);
```

---

## 5. REST API Surface

| Method & Path | Purpose |
| :--- | :--- |
| `POST /api/auth/register` | Create user (`$35` starter cash), pre-cycled Tank #1 (5-gal, inert gravel, sponge filter, 4 low-grade Red Cherries), starter net, test-kit reagents, and starter food. |
| `POST /api/auth/login` / `logout` / `GET /api/auth/me` | Session auth, cash balance, reputation, room upgrades (RO/DI, TDS pen, drip kit), inventory. |
| `GET /api/tanks` | List all tanks on the user's Shrimp Rack with summary status badges, full `tankSnapshots`, attributed catch-up `events`, and additive `catchUp` metadata. |
| `POST /api/tanks` | Buy and commission a new **uncycled** tank on the next rack slot (selecting vessel + substrate). |
| `GET /api/tanks/:tankId` | Catch up and return full canonical `TankSnapshot` (including `lastTestedReadings`). |
| `POST /api/tanks/:tankId/actions` | Execute tank care, testing, cycling, water prep, equipment, transfer/acclimation, or decor actions. |
| `GET /api/shop` / `POST /api/shop/buy` | Browse and buy species broodstock, equipment, substrates, consumables, botanicals, shipping packs, decor, and hats. |
| `GET /api/market` | View LFS buyback rates, Hobbyist Marketplace pack calculator, and active Specialty Breeder Orders. |
| `POST /api/market/sell` | Sell selected shrimp via `LFS`, `MARKETPLACE` (pack + shipping), or fulfill a `BREEDER_ORDER`. |
| `POST /api/market/rescue` | Trigger anti-soft-lock LFS Starter Rescue if `cash < $15` and 0 living shrimp. |
| `GET /api/journal` | Discovered species/morphs, personal best grade achieved, and whimsical easter-egg hints. |

---

## 6. Swappable Pixel-Art Asset Pipeline

The frontend strictly decouples simulation from visuals via `client/src/assets/assetManifest.ts`:

```ts
export interface AssetSpec {
  key: string;
  src?: string;                 // e.g. '/assets/shrimp/car_blue_bolt.png' (optional until drawn)
  width: number;                // virtual pixel width (e.g. 12)
  height: number;               // virtual pixel height (e.g. 8)
  frames?: number;              // horizontal spritesheet frame count (default 1)
  placeholder: {
    color: string;              // base role ('b')
    accentColor?: string;       // accent role ('a'), e.g. Crystal band, tiger stripes, fan blades
    mask?: readonly string[];   // Placeholder Sprite pixel rows (1 char per virtual pixel)
  };
}
```

If `src` is omitted or returns `404`, `SpriteLoader` falls back to the asset's **Placeholder Sprite** mask, drawn at the exact same virtual pixel bounding box via `placeholderRenderer.ts` (palette roles derive shade/light/eye/ink colors from `color` and `accentColor`). The one exception is vessels, which draw full glass frames from their container bounds instead of masks. Dropping custom PNGs into `client/public/assets/` upgrades visuals with zero simulation changes.
