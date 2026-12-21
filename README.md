# Shrimply Awesome

A cozy 24/7 real-time pixel-art shrimp terrarium caretaking simulator web app.

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start local PostgreSQL (required for the API & cloud sync):**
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

## Docker Development (Recommended for Windows)

Use this dev stack when working from a Windows laptop. It runs the Express API, Vite client, and PostgreSQL 16 together in Docker. The `app` service is behind the `app` Compose profile, so the native setup's `docker compose up -d` still starts only PostgreSQL.

- **Prerequisites:** Docker Desktop with the WSL2 backend, and Git for Windows. No Node.js install is needed on Windows.
- **First run** from the repo root:
  ```bash
  docker compose --profile app up
  ```
  This builds the dev image automatically, installs dependencies into Docker named volumes, builds `shared`, applies migrations to the fresh Postgres volume, and starts the API on `:3001` and Vite on `:5173`. Open http://localhost:5173.
- **Daily use:** run `docker compose --profile app up` in the foreground, or `docker compose --profile app up -d` followed by `docker compose logs -f app`. Stop with `docker compose --profile app down` (plain `docker compose down` only stops PostgreSQL and leaves the app container running).
- **Commands from the Windows host** (OpenCode/terminal, with the container running — start it with `docker compose --profile app up -d` first):
  ```bash
  docker compose exec app npm test
  docker compose exec app npm run typecheck
  docker compose exec app npm run build
  docker compose exec app sh
  ```
- **Environment:** no `server/.env` is needed in the container; Docker Compose provides the environment variables. The native workflow above still uses `server/.env`.
- **Files and HMR:** clone the repo on the Windows filesystem. The source is bind-mounted into the container, and Vite uses polling (`DEV_SERVER_POLL=1`) for HMR because file change events do not cross Windows bind mounts.
- **Reset:** `docker compose --profile app down -v` resets both the Postgres data and the dependency volumes (the next `docker compose --profile app up` performs a fresh setup). SQL migrations rerun automatically on a fresh database; nothing is imported from another machine's database.
- **Troubleshooting:**
  - If ports `5173` or `3001` are already in use, free them before starting the stack.
  - If the browser cannot reach Vite, confirm the `app` container started with `docker compose --profile app up -d` and is running with polling configured (`DEV_SERVER_POLL=1` in `docker-compose.yml`).
  - For a full reset, run `docker compose --profile app down -v` and start again.

## Quality Checks

- `npm run build` — Build `shared`, `server`, and `client`
- `npm run typecheck` — Strict TypeScript check across all workspaces
- `npm test` — Run Vitest simulation & catalog tests
