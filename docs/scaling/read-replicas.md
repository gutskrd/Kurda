# Postgres read replicas and connection pooling

Not built yet. This is the plan for when one Postgres primary stops being enough for the read-heavy routes
(dictionary, leaderboards, profiles).

## Connections today
Each API instance holds two pools, its own and the job worker's that runs inside it, each up to `DATABASE_POOL_MAX`
connections (10 unless set), plus one listening connection for the session cache: 21 at most, and twice that while a
deploy overlaps the old instance with the new. Every connection names its role (`hevalo-api`, `hevalo-worker`,
`hevalo-listener`), so `SELECT application_name, state, count(*) FROM pg_stat_activity GROUP BY 1, 2` shows who holds
what. Raise `DATABASE_POOL_MAX` together with the database plan, keeping both pools, the overlap and a few spare under
the plan's connection limit.

## Connection pooling
Put a transaction-mode pooler in front of the primary and each replica and point the connection URLs at it, so the
number of server-side connections stays flat as API instances are added. Check it with
`SELECT count(*) FROM pg_stat_activity` under the load suite. Before switching, two things must change: the session
cache's LISTEN and the migrations need a session, so they keep the direct address, and each connection's settings
(`jit=off` and the two timeouts in `api/src/db/pool.ts`) are sent at startup, which a transaction-mode pooler refuses
unless it is told to ignore them; set them on the database role instead (`ALTER ROLE … SET`).

## Routing reads
Send writes to the primary and the read-heavy services' reads to a replica. With no replica configured, or when a
replica read fails, read from the primary instead and raise an alert, so a replica outage costs latency, never an
error. For a few seconds after a user writes, keep that user's reads on the primary, so nobody reads their own
change back stale from a lagging replica.

A router that did this was written but never wired in, and was removed as unused; it can be restored from the
history of `api/src/db/router.ts` when replicas are added.
