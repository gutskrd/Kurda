# Postgres read replicas and connection pooling

Not built yet. This is the plan for when one Postgres primary stops being enough for the read-heavy routes
(dictionary, leaderboards, profiles).

## Connections today
Each API instance holds three pools plus one listening connection for the session cache: two connections that answer only
the questions asked at every opening (below), one fewer than `DATABASE_POOL_MAX` for everything else (3 unless set, 2 of
them kept open), and the job worker's that runs inside it, up to 2. That is 8 at most, and 16 while a deploy overlaps the
old instance with the new.

The limit is the database's memory, not its connection count. Postgres remembers each table and query a connection has
used until it closes, and keeps the room that working out a long query took. Measured after every page had been opened,
the two that keep the often-asked questions take 35 to 40 MB each on top of the shared cache and the others 6 to 8 MB;
when every connection learnt everything, four took 31 to 35 MB each. A 256 MB database has run out at 19 connections, and
Postgres then drops every connection and restarts itself. A new instance's connections are still small during a deploy,
so 16 fit. Connections are replaced after an hour, those for the often-asked questions after a day, and
`DATABASE_POOL_MAX` is raised only together with the database plan: about 10 for 1 GB.

Every connection names its role (`hevalo-api`, `hevalo-often`, `hevalo-worker`, `hevalo-listener`), so
`SELECT application_name, state, count(*) FROM pg_stat_activity GROUP BY 1, 2` shows who holds what.

While the database is away, the API stays up and answers 503 `BRIEF_OUTAGE` with a Retry-After, and the apps ask once
more for whatever they were reading (`shared/src/brief-outage.ts`).

## Questions asked at every opening
Working out how to answer one of the app's long questions costs the database several times the answer. The ones asked at
nearly every opening, or at every visit to a tab, go through `askOften` (`api/src/db/often.ts`), which gives each a name, so
a connection keeps the way to answer it. Left to itself Postgres works a named question out anew for its first five askings
on every connection; the two connections of the `often` role are told to keep the first plan (`plan_cache_mode`), and only
they answer these questions. Measured with 54 questions an opening, the database's work fell from about 50 ms to 12 ms, of
which 6 ms is answering; the other four tabs together fell from 28 ms to 19 ms.

Two things follow for a question that goes through `askOften`. Its one plan serves everybody, so the best way to answer it
may not hang on who asks: compare it on a grown database with `force_custom_plan` and `force_generic_plan` before adding it.
And the longest take 1 to 3 MB in each of the two connections, so a question that is seldom asked stays without a name, and
a long rule that a question states several times is worth stating once.

## Connection pooling
Put a transaction-mode pooler in front of the primary and each replica and point the connection URLs at it, so the
number of server-side connections stays flat as API instances are added. Check it with
`SELECT count(*) FROM pg_stat_activity` under the load suite. Before switching, two things must change: the session
cache's LISTEN and the migrations need a session, so they keep the direct address, and each connection's settings
(`jit=off`, `plan_cache_mode` and the two timeouts in `api/src/db/pool.ts`) are sent at startup, which a transaction-mode pooler refuses
unless it is told to ignore them; set them on the database role instead (`ALTER ROLE … SET`). And the pooler has to carry
named statements from one server connection to the next, or `askOften` must ask without a name.

## Routing reads
Send writes to the primary and the read-heavy services' reads to a replica. With no replica configured, or when a
replica read fails, read from the primary instead and raise an alert, so a replica outage costs latency, never an
error. For a few seconds after a user writes, keep that user's reads on the primary, so nobody reads their own
change back stale from a lagging replica.

A router that did this was written but never wired in, and was removed as unused; it can be restored from the
history of `api/src/db/router.ts` when replicas are added.
