# AGENTS.md — Shrimply Awesome

Welcome to **Shrimply Awesome**, a hardcore pixel-art dwarf shrimp keeping and selective breeding simulator web app.

This file is the primary entry point for AI coding agents working in this repository. Read this first, then consult the specific docs in `docs/` relevant to your task.

---

## Project Summary

- **What it is:** A compressed 24/7 real-time (Tamagotchi-hybrid) pixel-art shrimp room simulator where players build and manage a multi-tank shrimp rack—cycling new tanks, balancing real water chemistry (`TAN` / Emerson un-ionized `NH3`, `NO2`, `NO3`, `pH`, `GH`, `KH`, derived ionic `TDS`, brackish `SG`, `Temp`, `Biofilm`, active soil CEC buffering), installing specialized hardware (sponge filters, UGF hot-swap boxes, RO/DI units, heaters, chillers), selectively breeding and culling *Neocaridina*, *Caridina* (Bee/Taiwan Bee, Tiger, Pinto/Metallic Boa, and Sulawesi *C. dennerli*/*C. woltereckae*), and brackish *Opae Ula* (*Halocaridina rubra*), and selling graded shrimp for cash (`$`).
- **Stakes & Mortality (With Offline Protection):** Shrimp **can die** from ammonia/nitrite spikes, failed molts (White Ring of Death), osmotic shock, or temperature extremes. However, every lethal hazard has a clear warning/grace window, and **offline catch-up enforces an offline safety cap** so colonies never silently wipe while the player is asleep or away.
- **Tone (Authentic Hobby Core + Whimsical Charm):** Grounded in real-world shrimp keeping, water chemistry, and genetics, while preserving charming pixel-art touches like optional cosmetic **Shrimp Hats** and rare whimsical side-collectible morphs.
- **Visual Strategy (Placeholder-First Pixel Art):** The final game is pixel art, and the project owner will supply custom pixel-art assets over time. **Do not generate complex procedural art or bundle third-party sprites.** Use clean, readable placeholder shapes routed through a central swappable **Asset Manifest / Sprite Registry** so dropping in PNGs later requires zero simulation changes.
- **Tech Stack:**
  - **Frontend:** Vite + React + TypeScript + HTML5 Canvas 2D
  - **Backend:** Node.js + Express + TypeScript + PostgreSQL
  - **Persistence:** User accounts + cloud sync supporting a **Multi-Tank Shrimp Rack** (up to 8 independent tanks per user) and future friend tank visits.

---

## Documentation Map

Read the relevant spec before making design or implementation decisions:

| Document | Purpose |
| :--- | :--- |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Vision, hardcore breeder loop, onboarding, economy overview, and milestone boundaries. |
| [docs/SIMULATION.md](docs/SIMULATION.md) | Nitrogen cycle, water chemistry, active soil depletion, mortality & offline safety cap, dual-system genetics, breeding, grading, and breeder economy. |
| [docs/SHRIMP_AND_ITEMS.md](docs/SHRIMP_AND_ITEMS.md) | Verified species & morph roster (*Neocaridina*, *Caridina* Bee/Tiger/Amano/Sulawesi, brackish *Opae Ula*), whimsical easter eggs, equipment/accessories, substrates, botanicals, test kits, and rack tanks. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Monorepo layout, Vite/React/Canvas + Express/Postgres architecture, clean-slate multi-tank DB schema, REST API contracts, and swappable asset pipeline. |
| [docs/DESIGN.md](docs/DESIGN.md) | Pixel-art virtual grid (`320×200`), integer scaling, placeholder shape specs, tactile testing/netting/acclimation UX, and Shrimp Rack UI. |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phased implementation milestones for the Hardcore Breeder overhaul (Milestone 1 core loop → Milestone 2 pests & hazards → post-overhaul polish). |

---

## Core Engineering Rules for AI Agents

1. **Keep Simulation Pure & Deterministic**
   - Put all tank simulation rules (compressed 24/7 elapsed-time catch-up, nitrogen cycle, water chemistry drift, soil depletion, mortality/stress checks, genetics, breeding, grading, and pricing) in the shared TypeScript package (`shared/src/sim`) with **zero DOM, React, or Express dependencies**.
   - Both the backend (authoritative save/catch-up) and frontend (smooth local ticks) must use the exact same pure simulation logic.
2. **Enforce Strict Rendering Separation**
   - Simulation entities store logical state (e.g., `x`, `y`, `sex`, `speciesId`, `colorLine`, `grade`, `alleles`, `stress`, `lifeStage`). They must **never** store Canvas references, hex colors, or pixel drawing code.
   - All visuals go through the renderer + Asset Registry (`getAsset(id)`), which falls back cleanly to the placeholder shape spec defined in [docs/DESIGN.md](docs/DESIGN.md).
3. **Preserve Pixel Crispness**
   - Always render on a fixed virtual pixel canvas (`320 × 200`) with `ctx.imageSmoothingEnabled = false` and CSS `image-rendering: pixelated`.
   - Round entity draw coordinates to whole virtual pixels (`Math.round`) to avoid sub-pixel shimmer.
4. **Design for Author-Supplied Assets**
   - Whenever you add a new shrimp morph, equipment item, substrate, plant, botanical, tool, or hat, register its `assetKey`, virtual pixel dimensions (`width`, `height`), and placeholder fallback color/shape in the central asset manifest.
   - Dropping a matching PNG into `client/public/assets/` and updating its manifest entry must work without editing game logic.
5. **Enforce Offline Safety & Anti-Soft-Lock Invariants**
   - Offline catch-up runs in compressed 24/7 real time, **but** must never kill shrimp solely while the player is offline: lethal hazards clamp at a critical warning threshold during unattended catch-up so the player gets a fair chance to intervene on login.
   - Never allow a player to permanently soft-lock at `$0` with zero shrimp: basic tap water, sponge rinsing, and an LFS Starter Rescue grant keep recovery possible.
6. **Keep Tanks Strictly Independent & Social Ready**
   - Every tank on a user's Shrimp Rack has its own water chemistry, substrate, cycle state, hardware, decor, and shrimp population scoped by `tank_id`.
   - Preserve `is_public` and `share_slug` on `tanks` so future friend visits work without breaking migrations.

---

## Working Conventions

- **Monorepo Workspaces (npm workspaces):**
  - `shared/` (`@shrimply/shared`) — Pure TypeScript types, simulation engine, genetics engine, and static catalogs
  - `server/` (`@shrimply/server`) — Node + Express + TypeScript + PostgreSQL API
  - `client/` (`@shrimply/client`) — Vite + React + TypeScript + Canvas 2D frontend
- **Commands (run from repo root):**
  - `npm run dev` — Starts both Express API (`:3001`) and Vite frontend (`:5173`)
  - `npm run build` — Builds `shared`, `server`, and `client`
  - `npm run typecheck` — Strict TypeScript check across all workspaces
  - `npm test` — Runs Vitest unit tests
  - `npm run migrate` — Applies pending SQL migrations in `server/migrations/` (requires `DATABASE_URL` in `server/.env`)
  - On Windows with the Docker stack (see README), start it with `docker compose --profile app up -d`, then run host-side commands through the app container: `docker compose exec app npm test`, `docker compose exec app npm run typecheck`, etc. Stop it with `docker compose --profile app down`.
- **Type Safety:** Strict TypeScript (`"strict": true`, `"noUncheckedIndexedAccess": true`) across all packages. Avoid `any`.
- **Migrations:** All PostgreSQL schema changes must go through versioned SQL migrations in `server/migrations/` (never ad-hoc manual table edits).

---

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues and are managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` at the repo root plus `docs/adr/`. See `docs/agents/domain.md`.
