# AGENTS.md — Shrimply Awesome

Welcome to **Shrimply Awesome**, a cozy pixel-art shrimp terrarium caretaking simulator web app.

This file is the primary entry point for AI coding agents working in this repository. Read this first, then consult the specific docs in `docs/` relevant to your task.

---

## Project Summary

- **What it is:** A 24/7 real-time (Tamagotchi-style) cozy browser simulator where players actively care for a shrimp terrarium—managing water clarity, food/biofilm, algae balance, and plant/decor comfort—to keep shrimp thriving, earn currency (molts/pearls), buy decor, and collect both real and whimsical shrimp morphs.
- **Golden Rule (No Death States):** Shrimp **never die**. Neglect causes algae to cloud the glass and shrimp to sulk, lose vibrancy, hide in moss, and pause breeding—creating a cozy restoration incentive rather than punishment.
- **Visual Strategy (Placeholder-First Pixel Art):** The final game is pixel art, and the project owner will supply custom pixel-art assets over time. **Do not generate complex procedural art or bundle third-party sprites.** Use clean, readable placeholder shapes (e.g., colored squares/rectangles) routed through a central swappable **Asset Manifest / Sprite Registry** so dropping in PNGs later requires zero simulation changes.
- **Tech Stack:**
  - **Frontend:** Vite + React + TypeScript + HTML5 Canvas 2D
  - **Backend:** Node.js + Express + TypeScript + PostgreSQL
  - **Persistence:** User accounts + cloud sync (MVP: 1 upgradable terrarium per user; schema designed for future multi-tank & friend visits).

---

## Documentation Map

Read the relevant spec before making design or implementation decisions:

| Document | Purpose |
| :--- | :--- |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Vision, core loop, target feel, MVP boundaries, and non-goals. |
| [docs/SIMULATION.md](docs/SIMULATION.md) | 4 caretaking pillars, 24/7 real-time catch-up math, sulking vs. thriving states, breeding, and economy. |
| [docs/SHRIMP_AND_ITEMS.md](docs/SHRIMP_AND_ITEMS.md) | Real + whimsical shrimp roster, unlock conditions, decor/plant catalog, and jar upgrades. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Monorepo layout, Vite/React/Canvas + Express/Postgres architecture, API contracts, DB schema, and swappable asset pipeline. |
| [docs/DESIGN.md](docs/DESIGN.md) | Pixel-art virtual grid, integer scaling, placeholder shape specs, tactile tool UX, and cozy UI guidelines. |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phased implementation milestones from MVP foundation to multi-tank & friend visits. |

---

## Core Engineering Rules for AI Agents

1. **Keep Simulation Pure & Deterministic**
   - Put tank simulation rules (24/7 elapsed-time catch-up, stat decay, algae growth, breeding rolls, pearl generation) in a shared TypeScript package (`packages/shared` or `shared/sim`) with **zero DOM, React, or Express dependencies**.
   - Both the backend (authoritative save/catch-up) and frontend (smooth local ticks) must use the same pure simulation logic.
2. **Enforce Strict Rendering Separation**
   - Simulation entities store logical coordinates and state (e.g., `x`, `y`, `mood`, `speciesId`, `facing`). They must **never** store Canvas references, colors, or pixel drawing code.
   - All visuals go through the renderer + Asset Registry (`getAsset(id)`), which falls back cleanly to the placeholder shape spec defined in [docs/DESIGN.md](docs/DESIGN.md).
3. **Preserve Pixel Crispness**
   - Always render on a fixed virtual pixel canvas with `ctx.imageSmoothingEnabled = false` and CSS `image-rendering: pixelated`.
   - Round entity draw coordinates to whole virtual pixels (`Math.round`) to avoid sub-pixel shimmer.
4. **Design for Author-Supplied Assets**
   - Whenever you add a new shrimp morph, plant, decor item, or tool, register its `assetKey`, virtual pixel dimensions (`width`, `height`), and placeholder fallback color/shape in the central asset manifest.
   - Dropping a matching PNG into `client/public/assets/` and flipping or matching its manifest entry must work without editing game logic.
5. **Respect the Cozy / Non-Lethal Invariant**
   - Never introduce death, permanent loss of shrimp, or irreversible failure states.
   - Offline catch-up is **strict real-time** (no artificial 24h cap on algae/sulking), so returning after a long break feels authentic—while still being 100% recoverable through joyful caretaking actions.
6. **Keep DB Schema Multi-Tank & Social Ready**
   - Even though MVP exposes 1 tank per user, always scope tank data by `tank_id` (foreign key to `users.id`) rather than embedding tank columns directly on `users`.
   - Include `is_public` and `share_slug` on `tanks` so future friend visits don't require a breaking migration.

---

## Working Conventions

- **Monorepo Workspaces (npm workspaces):**
  - `shared/` (`@shrimply/shared`) — Pure TypeScript types, simulation engine, and static catalogs (shrimp/decor definitions)
  - `server/` (`@shrimply/server`) — Node + Express + TypeScript + PostgreSQL API
  - `client/` (`@shrimply/client`) — Vite + React + TypeScript + Canvas 2D frontend
- **Commands (run from repo root):**
  - `npm run dev` — Starts both Express API (`:3001`) and Vite frontend (`:5173`)
  - `npm run build` — Builds `shared`, `server`, and `client`
  - `npm run typecheck` — Strict TypeScript check across all workspaces
  - `npm test` — Runs Vitest unit tests
  - `npm run migrate` — Applies pending SQL migrations in `server/migrations/` (requires `DATABASE_URL` in `server/.env`)
- **Type Safety:** Strict TypeScript (`"strict": true`, `"noUncheckedIndexedAccess": true`) across all packages. Avoid `any`.
- **Migrations:** All PostgreSQL schema changes must go through versioned SQL migrations in `server/migrations/` (never ad-hoc manual table edits).
