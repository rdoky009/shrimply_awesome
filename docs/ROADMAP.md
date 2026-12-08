# Implementation Roadmap — Shrimply Awesome

This roadmap breaks development into small, verifiable milestones so each phase delivers a working slice of the cozy shrimp terrarium.

---

## Milestone 0: Workspace & Toolchain Scaffold
- Initialize npm/pnpm workspaces: `shared/`, `server/`, `client/`.
- Configure strict TypeScript, ESLint/Prettier, and test runner (`vitest`).
- Set up local PostgreSQL connection + versioned SQL migration runner in `server/`.
- Update `AGENTS.md` with exact dev, build, lint, migrate, and test commands.

**Exit Criteria:** `npm run dev` boots Vite frontend + Express API + Postgres health check; `npm test` passes.

---

## Milestone 1: Pure Simulation Engine & Catalog (`shared/`)
- Implement static catalogs in `shared/catalog/`:
  - Real + whimsical shrimp roster ([SHRIMP_AND_ITEMS.md](SHRIMP_AND_ITEMS.md)).
  - Plants, hardscape, whimsical decor, and jar upgrade tiers.
- Implement pure simulation engine in `shared/sim/`:
  - Four caretaking pillars (`waterClarity`, `foodLevel`, `algaeLevel`, `comfortScore`).
  - Strict 24/7 elapsed-time catch-up (`simulateElapsedTime`) with deterministic step integration.
  - Non-lethal mood states (`Thriving`, `Content`, `Sulking`), molt/pearl generation, and breeding/whimsical unlock checks.
- Write comprehensive unit tests covering multi-day neglect, overfeeding, algae clamping, and zero-death invariants.

**Exit Criteria:** Simulation engine passes unit tests for 1-minute ticks, 7-day offline catch-up, and full tank recovery.

---

## Milestone 2: Placeholder Pixel-Art Terrarium Canvas (`client/`)
- Build the `320 × 200` pixel-crisp HTML5 Canvas 2D renderer (`imageSmoothingEnabled = false`, integer scaling).
- Implement `assetManifest.ts` + `SpriteLoader` with clean placeholder shape fallback (colored squares for shrimp, distinct shapes for decor/moss/food/pearls).
- Implement cozy local shrimp movement AI:
  - Thriving shrimp swim, graze moss/pellets, and sparkle.
  - Sulking shrimp dull in color and retreat near decor/moss hides.
- Implement interactive tactile tools: **Inspect/Collect**, **Algae Scraper** (cell-by-cell glass scrubbing), **Water Pitcher** (bubbles + clarity restore), **Food Pinch** (sinking pellets), and **Decorate Mode** (place/move/flip).

**Exit Criteria:** You can open the browser, scrub algae off a placeholder jar, feed red-square shrimp, watch them perk up, and place placeholder moss balls.

---

## Milestone 3: Accounts, Cloud Sync & Persistence (`server/` + `client/`)
- Run initial PostgreSQL migrations (`users`, `tanks`, `shrimp`, `placed_decor`, `user_inventory`, `tank_collectibles`, `journal_entries`).
- Implement auth endpoints (`register`, `login`, `logout`, `me`) with password hashing and HTTP-only session cookies.
- Implement authoritative `GET /api/tanks/active` (runs 24/7 catch-up on load) and `POST /api/tanks/:tankId/actions`.
- Wire frontend state to backend API with optimistic visual feedback and automatic sync.

**Exit Criteria:** Register a user, care for your tank, close the browser, log in on another browser/device, and see the exact real-time evolved tank.

---

## Milestone 4: Shop, Breeding, Whimsical Unlocks & Shrimp Journal (MVP Complete)
- Implement `GET /api/shop`, `POST /api/shop/buy`, and `GET /api/journal`.
- Build cozy UI modals for:
  - **Shrimp & Decor Shop** (buy shrimp morphs, plants, whimsical trinkets, and jar upgrades).
  - **Shrimp Journal** (discovered morphs, lore blurbs, and hints for undiscovered whimsical variants).
- Wire berried-shrimp incubation, shrimplet hatching, and whimsical variant unlock triggers.
- Add gentle restoration bonus when bringing a Sulking tank back to Thriving.

**Exit Criteria:** Full cozy MVP gameplay loop playable end-to-end with cloud sync and placeholder pixel art.

---

## Milestone 5: Creator Pixel-Art Drop-In & Cozy Polish
- Drop in custom hand-drawn pixel-art PNGs into `client/public/assets/` and map them in `assetManifest.ts` (zero simulation changes needed).
- Add multi-frame shrimp swim/graze animations, plant sway, and jar glass highlights.
- Add optional toggleable cozy soundscape (gentle bubbles, soft scraper sound, pearl chime).
- Add cosmetic Shrimp Hats & inspect-mode wardrobe dressing.
- Decouple food levels into per-shrimp hunger, persisted food pellets with 2-hour spoilage, individual shrimp moods, and per-shrimp feeding UI cues.

---

## Milestone 6: Multi-Tank & Visiting Friends' Tanks (Post-MVP)
- Unlock purchasing/creating additional terrariums (`GET /api/tanks`, `POST /api/tanks`) using the existing `tanks.user_id` schema.
- Enable public sharing toggles (`is_public`, `share_slug`) and a read-only/treat-dropping visitor view (`GET /api/visit/:shareSlug`).
