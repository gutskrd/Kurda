# Hevalo

**Jiyan bi kurdî xweştire.**

Hevalo is an app for learning Kurdish with other people: short lessons, word games to play with friends, stories, and a community that writes in Kurdish. It teaches Kurmancî first, with more dialects to come. This repository, Kurda, holds the server, the website, the admin console and the phone app.

Roadmap: [issues](https://github.com/gutskrd/Kurda/issues) · [milestones](https://github.com/gutskrd/Kurda/milestones)

## Repository layout

| Package | Purpose |
|---|---|
| [`shared/`](shared) | Cross-package TypeScript utilities (e.g. Kurdish text normalization) |
| [`api/`](api) | Backend API service (bootstrapped in [#2](https://github.com/gutskrd/Kurda/issues/2)) |
| [`web/`](web) | The website: the front page, the legal and help pages, the online dictionary and the pages that emails and shared links open. Served by a Cloudflare Worker |
| [`admin/`](admin) | Admin panel web app (bootstrapped in [#99](https://github.com/gutskrd/Kurda/issues/99)) |
| [`mobile/`](mobile) | Mobile app (bootstrapped in [#11](https://github.com/gutskrd/Kurda/issues/11)) |

Where a feature goes, and the rules for database access, search, cost and
security: [docs/architecture.md](docs/architecture.md).

## Local setup

1. Install [Node.js 22 or later](https://nodejs.org) (includes npm).
2. `git clone https://github.com/gutskrd/Kurda.git`
3. `cd Kurda`
4. `npm install`
5. `npm test` runs all package tests
6. `npm run lint` lints all packages
7. `npm run typecheck` typechecks all packages

Per-package commands: `npm run test --workspace shared` (same for `lint` / `typecheck`).

### See the whole app running locally

Three terminals: the phone app in a browser talks to the API, and the API talks to Postgres.

```bash
# 1) local Postgres (no Docker needed: an embedded Postgres on :5433)
npm run dev:db --workspace api

# 2) API on :3000 (first time, apply migrations against the running db)
DATABASE_URL=postgres://postgres:postgres@localhost:5433/kurda npm run migrate:up --workspace api
DATABASE_URL=postgres://postgres:postgres@localhost:5433/kurda \
  JWT_SECRET=local-dev-secret-least-32-chars-long!! npm run dev --workspace api

# 3) the phone app in a browser, on http://localhost:8081
npm run web --workspace mobile
```

It calls `http://localhost:3000` by default (override with `EXPO_PUBLIC_API_URL`);
the API allows the `localhost:8081` origin via CORS automatically in development.

### Database with Docker (alternative)

```bash
docker run -d --name kurda-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=kurda -p 5432:5432 postgres:16
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/kurda
npm run migrate:up --workspace api
npm run db:seed --workspace api
```

Without `DATABASE_URL` the API still boots; `/health` reports the db as `not_configured`. Migration conventions: [api/MIGRATIONS.md](api/MIGRATIONS.md).

## Running with Docker

```bash
docker compose up
```

Brings up Postgres 16, Redis 7, runs migrations (a failure aborts the stack), then starts the API on `:3000` and the worker.

## Deploys

Every merge to `main` publishes `ghcr.io/gutskrd/kurda:sha-<commit>` (+ `:latest`) via the [Deploy workflow](.github/workflows/deploy.yml), then deploys to staging **if** `STAGING_SSH_HOST`/`STAGING_SSH_KEY` secrets are set (hosting decision tracked in [#8](https://github.com/gutskrd/Kurda/issues/8)). Migrations run before switchover; a failure keeps the old version serving.

**Rollback (one command):**

```bash
gh workflow run deploy.yml -f image_tag=sha-<previous-commit>
```

## CI

Every pull request runs lint, typecheck, and tests for the packages it touches (and for everything when root config changes). The `ci-ok` job is the single required status check; merges to `main` are blocked until it is green.
