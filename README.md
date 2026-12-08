# Shrimply Awesome

A cozy 24/7 real-time pixel-art shrimp terrarium caretaking simulator web app.

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start local PostgreSQL (optional — local preview mode also works without a DB):**
   ```bash
   docker compose up -d
   ```

3. **Configure environment & apply migrations:**
   ```bash
   cp server/.env.example server/.env
   npm run migrate
   ```

4. **Start dev servers (Express API on `:3001`, Vite client on `:5173`):**
   ```bash
   npm run dev
   ```

## Quality Checks

- `npm run build` — Build `shared`, `server`, and `client`
- `npm run typecheck` — Strict TypeScript check across all workspaces
- `npm test` — Run Vitest simulation & catalog tests
