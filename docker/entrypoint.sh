#!/bin/sh
set -eu

cd /app

DEPS_HASH="$(
  sha256sum \
    package.json \
    package-lock.json \
    shared/package.json \
    server/package.json \
    client/package.json \
  | sha256sum | cut -d ' ' -f 1
)"
STAMP="/app/node_modules/.shrimply-deps-hash"

NEEDS_INSTALL=0
if [ ! -d /app/node_modules ] || [ -z "$(ls -A /app/node_modules 2>/dev/null || true)" ]; then
  NEEDS_INSTALL=1
elif [ ! -f "$STAMP" ]; then
  NEEDS_INSTALL=1
elif [ "$(cat "$STAMP" 2>/dev/null || true)" != "$DEPS_HASH" ]; then
  NEEDS_INSTALL=1
fi

if [ "$NEEDS_INSTALL" -eq 1 ]; then
  echo "[entrypoint] Dependency manifests changed or dependencies missing; running npm ci..."
  npm ci
  printf '%s\n' "$DEPS_HASH" > "$STAMP"
  echo "[entrypoint] Dependencies installed and hash stamped."
else
  echo "[entrypoint] Dependencies up to date; skipping npm ci."
fi

echo "[entrypoint] Building shared workspace..."
npm run build -w @shrimply/shared

echo "[entrypoint] Applying database migrations..."
npm run migrate

echo "[entrypoint] Starting development servers..."
exec npm run dev
