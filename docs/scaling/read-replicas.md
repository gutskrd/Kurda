# Postgres read replicas and connection pooling

Not built yet. This is the plan for when one Postgres primary stops being enough for the read-heavy routes
(dictionary, leaderboards, profiles).

## Connections today
Each API instance holds two pools plus one listening connection for the session cache: its own, up to `DATABASE_POOL_MAX`
connections (5 unless set, 3 of them kept open), and the job worker's that runs inside it, up to 2. That is 8 at most, and
16 while a deploy overlaps the old instance with the new.

The limit is the database's memory, not its connection count. Measured after every page had been opened, one connection
takes 6 to 17 MB of its own on top of the shared cache, since Postgres remembers each table and query a connection has
used until it closes. A 256 MB database has run out at 19 of them, and Postgres then drops every connection and restarts
itself. The new instance's connections are still small during a deploy, so 16 fit, but with little to spare. So connections
are replaced after an hour, and `DATABASE_POOL_MAX` is raised only together with the database plan: about 10 for 1 GB.

Every connection names its role (`hevalo-api`, `hevalo-worker`, `hevalo-listener`), so
`SELECT application_name, state, count(*) FROM pg_stat_activity GROUP BY 1, 2` shows who holds what.

While the database is away, the API stays up and answers 503 `BRIEF_OUTAGE` with a Retry-After, and the apps ask once
more for whatever they were reading (`shared/src/brief-outage.ts`).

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
