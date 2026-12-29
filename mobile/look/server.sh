#!/usr/bin/env bash
# Starts a practice server on this machine for the walk on a phone: an empty database of its own, the course and made-up people.
# It knows no live address and holds no key.
set -euo pipefail
cd "$(dirname "$0")/../.."

work="${RUNNER_TEMP:-/tmp}/look"
data="$work-db"
postgres="$PWD/node_modules/@embedded-postgres/$(node -p '`${process.platform}-${process.arch}`')/native/bin"

# The database program comes ready-made with the packages. The small helper beside it is built here in a minute, because
# not every kind of Mac is offered a finished one.
redis=7.4.7
curl -fsSL --connect-timeout 20 --retry 6 --retry-delay 10 --retry-all-errors "https://github.com/redis/redis/archive/refs/tags/$redis.tar.gz" -o "$work-redis.tar.gz"
echo "3242fbfc54753f594990f89db5c9660c2732582422ff1e8d8237c93bb6b0fd6d  $work-redis.tar.gz" | shasum -a 256 -c -
tar -xzf "$work-redis.tar.gz" -C "$(dirname "$work")"
make -C "$(dirname "$work")/redis-$redis" -j2 MALLOC=libc redis-server >"$work-redis-build.log" 2>&1 &

"$postgres/initdb" -D "$data" -U postgres -A trust -E UTF8 --locale=C >/dev/null
"$postgres/pg_ctl" -D "$data" -o "-p 54329 -c fsync=off -c shared_buffers=64MB -c unix_socket_directories=''" -l "$data.log" -w start
export DATABASE_URL="postgres://postgres@127.0.0.1:54329/postgres"
npm run migrate:up --workspace api >/dev/null

wait $!
"$(dirname "$work")/redis-$redis/src/redis-server" --port 63799 --bind 127.0.0.1 --save '' --appendonly no --daemonize yes >/dev/null

nohup node mobile/look/store.mjs >"$work-store.log" 2>&1 &
(
  cd api
  export S3_ENDPOINT=http://127.0.0.1:9455 S3_BUCKET=media S3_ACCESS_KEY_ID=practice S3_SECRET_ACCESS_KEY=practice CDN_BASE_URL=http://127.0.0.1:9455/media
  REDIS_URL=redis://127.0.0.1:63799 PORT=3000 NODE_ENV=development nohup npx tsx src/server.ts >"$work-api.log" 2>&1 &
)
for _ in $(seq 90); do
  curl -sf -m 5 -o /dev/null http://localhost:3000/health && break
  sleep 1
done
LOOK_DATABASE_URL="$DATABASE_URL" node mobile/look/people.mjs
