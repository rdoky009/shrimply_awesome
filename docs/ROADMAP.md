# Implementation Roadmap — Shrimply Awesome (Hardcore Breeder Overhaul)

This roadmap sequences the `feat/hardcore-shrimp-sim` overhaul into verifiable phases so every layer is tested and playable before building the next.

---

## Phase 0: Clean-Slate Schema & Catalog Foundation (`shared/` + `server/migrations/`)
- Define strict TypeScript domain types in `shared/src/types/` for multi-tank racks, water chemistry, nitrogen cycling, stale test readings, equipment slots, dual-system genetics, and market orders.
- Implement static catalogs in `shared/src/catalog/`:
  - `species.ts` (*Neocaridina*, *Caridina* PRL/PBL/TB/Mischling/Pinto/OEBT, *Amano*, *Opae Ula*, *Sulawesi*, whimsical easter eggs).
  - `equipment.ts`, `substrates.ts`, `consumables.ts`, `vessels.ts`, `decor.ts`, `hats.ts`.
- Write a clean-slate versioned PostgreSQL migration in `server/migrations/` matching [ARCHITECTURE.md](ARCHITECTURE.md).

**Exit Criteria:** `npm run typecheck` passes across all workspaces and `npm run migrate` cleanly provisions the new schema on local Postgres.

---

## Phase 1: Pure Hardcore Simulation & Genetics Engine (`shared/src/sim/`)
- Implement pure, deterministic simulation modules:
  - `nitrogen.ts`: `NH3 → NO2 → NO3`, `aobColony` / `nobColony` growth, active soil initial leach, sponge-filter seeding, biofilm maturation.
  - `chemistry.ts`: evaporation TDS creep, water-change blending, osmotic shock delta checks, active aquasoil KH consumption & depletion, botanical tannins.
  - `mortality.ts`: stress/health integration, ammonia/nitrite toxicity, WROD failed-molt warning & grace window, HOB pre-filter shrimplet hazard, **offline safety cap** (`health >= 20` during offline catch-up).
  - `genetics.ts`: sexing, saddling → molt zoomies → berried → hatching, *Neocaridina* polygenic grading + wild-type reversion, *Caridina* Mendelian recessive alleles (PRL, TB, Mischlings, Tibee/Pinto, Orange Eye), whimsical easter-egg mutation rolls.
  - `pricing.ts`: species/grade/purity/OE pricing and LFS / Marketplace / Breeder Order payout logic.
- Write comprehensive Vitest unit tests covering full fishless cycling, sponge seeding, soil exhaustion, offline safety cap, WROD recovery, Mischling `F2` Mendelian ratios, and wild-type reversion.

**Exit Criteria:** `npm test` passes with full coverage of all chemistry, mortality, offline safety, and genetics invariants.

---

## Phase 2: Multi-Tank Backend API & Breeder Economy (`server/`)
- Update auth registration to provision `$35` starter cash, pre-cycled Tank #1 (5-gal starter, inert gravel, sponge filter, 4 low-grade Red Cherries), starter net, test-kit reagents, and starter food.
- Implement Multi-Tank Rack endpoints (`GET /api/tanks`, `POST /api/tanks` commissioning uncycled Tank #2+, `GET /api/tanks/:tankId`).
- Implement authoritative `POST /api/tanks/:tankId/actions` for testing (`TEST_WATER`, `CHECK_TDS`), water prep (`WATER_CHANGE`, `TOP_OFF`), cycling (`DOSE_AMMONIA`, `DOSE_BACTERIA`, `SEED_SPONGE`), feeding, equipment/botanicals, substrate resets, and tank-to-tank shrimp transfers (with **Drip Acclimation**).
- Implement `/api/shop`, `/api/market` (LFS bulk buyback, Hobbyist Marketplace packs with shipping & test transparency, rotating Specialty Breeder Orders), `/api/market/rescue` (anti-soft-lock), and `/api/journal`.

**Exit Criteria:** End-to-end API integration tests pass for multi-tank cycling, water testing, breeding, culling/transferring, and selling shrimp.

---

## Phase 3: Hardcore Pixel-Art Frontend & Rack UX (`client/`)
- Expand `assetManifest.ts` with placeholder specs for all new species, hardware, substrates, botanicals, and visual cues (saddle, berried eggs, WROD white ring, drip acclimation cup, feeding dish).
- Build the **Shrimp Rack Switcher** UI and **Water Log Clipboard** (with stale test timestamps).
- Build tactile hobbyist modals & tools:
  - **Liquid Test Kit Vial Tray** & **Digital TDS Pen** interaction.
  - **Water Prep & Maintenance Drawer** (water mix selector, change `%` slider with osmotic shock preview, sponge seeding).
  - **Net & Grading Cup Inspector** (sex, grade, genetics/lineage, hat wardrobe, Cull / Drip-Transfer / Queue for Sale).
  - **Shop** (Hardware, Substrates, Consumables, Broodstock, Vessels, Decor/Hats) and **Breeder Market** (LFS, Marketplace Packs, Specialty Orders).
- Upgrade Canvas 2D renderer for substrates, mounted hardware, sponge bubbles, botanical tannins, breeding zoomies, WROD warning rings, and drip acclimation overlay.

**Exit Criteria:** Full Milestone 1 Hardcore Breeder loop is playable end-to-end in the browser with cloud sync.

---

## Phase 4 (Milestone 2): Pests, Parasites & Environmental Hazards
- Add **Planaria** infestations (triangle-headed eyespotted flatworms vs. harmless *Rhabdocoela*) + **Glass Planaria Traps** & **No-Planaria** treatments (with multi-month residual snail toxicity requiring activated carbon & substrate flushing).
- Add **Hydra** (stinging polyps on glass/decor) treated via tank-wide dewormer or pausing powdered fry foods to starve blooms.
- Add ***Scutariella japonica*** rostrum flatworm + Grading Cup **30–60s Salt Dip** + **21-day shed-molt removal**.
- Add **Authentic Copper Hazards** (copper fish meds, copper plumbing, unquarantined nursery plants—not planted-tank fertilizers).
- Add **Seasonal Room Temperature Swings** (summer heatwaves threatening *Caridina* without cooling fans/chillers; winter cold snaps).
- Add **Bacter AE Overdose** bacterial bloom & dissolved oxygen crash hazard.

---

## Phase 5 (Post-Overhaul): Creator Art Drop-In, Soundscape & Social Visits
- Drop hand-drawn pixel-art PNGs into `client/public/assets/` and map them in `assetManifest.ts`.
- Polish optional soundscape (sponge filter bubbles, test vial clinks, drip ticks, cash register chime).
- Enable public Shrimp Room sharing (`is_public` & `share_slug`) for read-only friend visits.
