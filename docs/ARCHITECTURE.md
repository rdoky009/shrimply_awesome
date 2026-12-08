# Technical Architecture — Shrimply Awesome

## 1. Tech Stack

- **Frontend:** Vite + React + TypeScript + HTML5 Canvas 2D
- **Backend:** Node.js + Express + TypeScript
- **Database:** PostgreSQL (with versioned SQL migrations, e.g. `node-pg-migrate` or Drizzle/Knex migrations + typed `pg` queries)
- **Shared Core:** Pure TypeScript package (`shared/`) imported by both `client/` and `server/` for types, static catalogs, and deterministic simulation math.

---

## 2. Repository Structure (Target Monorepo)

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
├── package.json              # npm/pnpm workspaces root
├── docker-compose.yml        # Local PostgreSQL 16 service for development
├── shared/                   # Pure TS (no DOM, no Express)
│   └── src/
│       ├── types/            # Tank, Shrimp, Decor, Action, API DTOs
│       ├── catalog/          # shrimp.ts, decor.ts, hats.ts, jars.ts
│       └── sim/              # catchup.ts, wellness.ts, breeding.ts, constants.ts
├── server/                   # Node + Express + Postgres
│   ├── migrations/           # Versioned SQL migrations
│   └── src/
│       ├── index.ts          # Express app bootstrap
│       ├── db/               # pg pool & query helpers
│       ├── auth/             # Password hashing (argon2/bcrypt) & HTTP-only session/JWT
│       ├── routes/           # /api/auth, /api/tanks, /api/shop, /api/journal
│       └── services/         # Authoritative tank catch-up & action handlers
└── client/                   # Vite + React + Canvas 2D
    ├── public/
    │   └── assets/           # Drop-in custom pixel-art PNGs live here
    └── src/
        ├── assets/           # assetManifest.ts + SpriteLoader (PNG or placeholder fallback)
        ├── engine/           # Canvas loop, entity steering/swimming AI, particle system, algae grid
        ├── renderer/         # Pixel-crisp Canvas 2D renderer (jar, water, decor, shrimp, algae, tools)
        ├── api/              # Typed REST client
        ├── state/            # React state / store synced with server snapshots
        └── components/       # Cozy HUD, Toolbar, Shop modal, Shrimp Journal, Auth screens
```

---

## 3. Authoritative Simulation & Sync Flow

Because the tank evolves 24/7 in real time across devices:

1. **On Load (`GET /api/tanks/active`):**
   - Server fetches the user's active tank, shrimp, placed decor, collectibles, and active `tank_pellets` from Postgres.
   - Server runs `simulateElapsedTime(tankState, now)` from `shared/sim` using `now - tank.last_simulated_at`.
   - Server persists the updated state & `last_simulated_at = now` in a transaction, then returns the canonical `TankSnapshot` to the client.
2. **During Active Play (Client Canvas Loop):**
   - Client runs `requestAnimationFrame` at 60fps for smooth pixel-art shrimp movement, bobbing plants, sinking food pellets, and shimmer particles.
   - Client runs a lightweight 1Hz local tick using the same `shared/sim` math so stat meters and algae update smoothly without polling.
3. **On Player Care Action (`POST /api/tanks/:tankId/actions`):**
   - Player performs an action (`REFRESH_WATER`, `FEED`, `EAT_PELLET`, `SCRAPE_ALGAE`, `COLLECT_PEARL`, `PLACE_DECOR`, `MOVE_DECOR`, `FLIP_DECOR`, `REMOVE_DECOR`, `EQUIP_HAT`). `FEED` spawns a persisted pellet in the jar; when hungry shrimp visually nibble pellets on the canvas, the client syncs `EAT_PELLET` for each bite consumed.
   - Client applies an optimistic visual effect (e.g., food pellets drop, algae wipes away immediately) and sends the action to Express.
   - Server runs catch-up to `now`, validates and applies the action in a Postgres transaction, updates `last_simulated_at`, and returns the updated canonical snapshot.

### Local PostgreSQL Setup
- For local development, `docker-compose.yml` provisions a `postgres:16-alpine` instance (`shrimply_awesome` database on port `5432`) via `docker compose up -d` before running `npm run migrate`.

---

## 4. PostgreSQL Schema (Multi-Tank & Social Ready)

Even though MVP exposes 1 tank per user, the schema models `tanks` as a 1-to-many child of `users` with social-visit fields built in:

```sql
-- Users & Auth
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  username        TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  pearls          INTEGER NOT NULL DEFAULT 50 CHECK (pearls >= 0),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Terrarium Tanks (1 per user in MVP; multi-tank & friend visits ready)
CREATE TABLE tanks (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              TEXT NOT NULL DEFAULT 'My Cozy Jar',
  jar_tier_id       TEXT NOT NULL DEFAULT 'mason_jar',
  water_clarity     REAL NOT NULL DEFAULT 95.0,
  algae_level       REAL NOT NULL DEFAULT 15.0,
  is_public         BOOLEAN NOT NULL DEFAULT FALSE,
  share_slug        TEXT UNIQUE,
  last_simulated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Individual Shrimp in a Tank
CREATE TABLE shrimp (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  species_id      TEXT NOT NULL,              -- matches shared/catalog/shrimp.ts
  nickname        TEXT,
  life_stage      TEXT NOT NULL DEFAULT 'adult', -- 'shrimplet' | 'adult'
  food_level      REAL NOT NULL DEFAULT 65.0, -- individual satiation [0..100]
  is_berried      BOOLEAN NOT NULL DEFAULT FALSE,
  berried_until   TIMESTAMPTZ,
  hat_id          TEXT,                       -- optional equipped hat from shared/catalog/hats.ts
  born_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Persisted Food Pellets sitting/sinking in a Tank
CREATE TABLE tank_pellets (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id                 UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  x                       REAL NOT NULL,
  y                       REAL NOT NULL,
  bites_remaining         INTEGER NOT NULL DEFAULT 3 CHECK (bites_remaining > 0),
  spawned_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_eaten_by_shrimp_id UUID REFERENCES shrimp(id) ON DELETE SET NULL
);

-- Placed Decor / Plants inside a Tank
CREATE TABLE placed_decor (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,              -- matches shared/catalog/decor.ts
  x               INTEGER NOT NULL,           -- virtual pixel X inside jar bounds
  y               INTEGER NOT NULL,           -- virtual pixel Y inside jar bounds
  layer           TEXT NOT NULL DEFAULT 'midground', -- 'background' | 'midground' | 'surface'
  flipped         BOOLEAN NOT NULL DEFAULT FALSE
);

-- Unplaced Owned Decor & Unassigned Hat Wardrobe Inventory
CREATE TABLE user_inventory (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL,
  quantity        INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY (user_id, item_id)
);

-- Uncollected Molts / Pearls sitting on the substrate
CREATE TABLE tank_collectibles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tank_id         UUID NOT NULL REFERENCES tanks(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL DEFAULT 'pearl', -- 'pearl' | 'molt'
  pearl_value     INTEGER NOT NULL DEFAULT 5,
  x               INTEGER NOT NULL,
  y               INTEGER NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Shrimp Journal (Discovered Species per User)
CREATE TABLE journal_entries (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  species_id      TEXT NOT NULL,
  discovered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, species_id)
);
```

---

## 5. REST API Surface (MVP)

| Method & Path | Purpose |
| :--- | :--- |
| `POST /api/auth/register` | Create user, starter tank (`mason_jar`), 3 Red Cherry shrimp, and initial journal entry. |
| `POST /api/auth/login` | Authenticate user and set HTTP-only session cookie. |
| `POST /api/auth/logout` | Clear session cookie. |
| `GET /api/auth/me` | Return current user profile & Pearl balance. |
| `GET /api/tanks/active` | Catch up and return the user's active tank snapshot. |
| `POST /api/tanks/:tankId/actions` | Apply a caretaking, decor, or hat action (`FEED`, `EAT_PELLET`, `REFRESH_WATER`, `SCRAPE_ALGAE`, `COLLECT_PEARL`, `PLACE_DECOR`, `MOVE_DECOR`, `FLIP_DECOR`, `REMOVE_DECOR`, `EQUIP_HAT`). |
| `GET /api/shop` | Return catalog items, jar upgrades, and user unlock status. |
| `POST /api/shop/buy` | Purchase shrimp, decor, hats, or jar upgrades with Pearls. |
| `GET /api/journal` | Return discovered species and hints for undiscovered whimsical morphs. |

*(Post-MVP adds `GET /api/tanks` for multi-tank switching and `GET /api/visit/:shareSlug` for friend tank visits.)*

---

## 6. Swappable Pixel-Art Asset Pipeline

Because the project owner will draw and drop in custom pixel-art assets later, the frontend **must** decouple visual rendering from simulation state via a central **Asset Registry**:

```ts
// client/src/assets/assetManifest.ts
export interface AssetSpec {
  key: string;
  src?: string;                 // e.g. '/assets/shrimp/red_cherry.png' (optional until drawn)
  width: number;                // virtual pixel width (e.g. 12)
  height: number;               // virtual pixel height (e.g. 8)
  frames?: number;              // horizontal spritesheet frame count (default 1)
  placeholder: {
    shape: 'rect' | 'circle' | 'rounded' | 'triangle';
    color: string;
    accentColor?: string;       // e.g. stripe for Crystal Red or eye pixel
  };
}
```

### How Asset Swapping Works
1. On startup, `SpriteLoader` iterates over `ASSET_MANIFEST`.
2. If `spec.src` is defined and loads successfully (`200 OK`), it caches the `HTMLImageElement`.
3. If `spec.src` is omitted or returns `404`, the renderer **silently and cleanly** draws `spec.placeholder` at the exact same `(width, height)` virtual pixel bounding box.
4. **Result:** The owner can drop `client/public/assets/shrimp/red_cherry.png` into the repo at any time, add/verify its `src` in `assetManifest.ts`, and every Red Cherry shrimp in the game immediately upgrades from a red pixel square to the hand-drawn sprite with zero simulation or layout changes.
