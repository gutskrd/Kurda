#!/usr/bin/env bash
# Starts a practice server on this Mac for the iPhone walk: an empty database of its own, the course and made-up people.
# It knows no live address and holds no key.
set -euo pipefail
cd "$(dirname "$0")/../.."

export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
brew install --quiet postgresql@16 redis
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"

data="${RUNNER_TEMP:-/tmp}/look-db"
initdb -D "$data" -U postgres -A trust >/dev/null
pg_ctl -D "$data" -o "-p 54329 -c fsync=off -c max_connections=100" -l "$data.log" -w start
redis-server --port 63799 --save '' --appendonly no --daemonize yes >/dev/null

export DATABASE_URL="postgres://postgres@127.0.0.1:54329/look"
psql "postgres://postgres@127.0.0.1:54329/postgres" -qc 'CREATE DATABASE look'
npm run migrate:up --workspace api >/dev/null

(
  cd api
  REDIS_URL=redis://127.0.0.1:63799 PORT=3000 NODE_ENV=development nohup npx tsx src/server.ts >"$data-server.log" 2>&1 &
)
for _ in $(seq 60); do
  curl -sf -o /dev/null http://localhost:3000/health && break
  sleep 1
done
LOOK_DATABASE_URL="$DATABASE_URL" node mobile/look/people.mjs
touch "$data.ready"
