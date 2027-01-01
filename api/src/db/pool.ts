import pg from 'pg';
import type { AppConfig } from '../config/env.js';
import type { HealthCheck } from '../health/registry.js';

/** No statement the app sends is meant to run this long; one that does is stopped rather than left holding a connection. */
export const STATEMENT_TIMEOUT_MS = 30_000;
/** A transaction left open by a lost client is rolled back after this, so its locks are not held for ever. */
export const IDLE_IN_TRANSACTION_TIMEOUT_MS = 60_000;

/** What a connection does, named on it so the database's own view of its sessions says which part of Hevalo holds each. */
export type PoolRole = 'api' | 'often' | 'worker' | 'scheduler' | 'listener';

/** What the job worker's or the scheduler's pool holds at most, and how long it waits for one: a job can wait its turn, a page cannot. */
export const BACKGROUND_POOL_MAX = 2;
const BACKGROUND_WAIT_MS = 30_000;
const PAGE_WAIT_MS = 5_000;

/** How many connections answer only what is asked at nearly every opening (`often.ts`). */
export const OFTEN_POOL_MAX = 2;

/**
 * The settings every app connection starts with. JIT is off: the app's queries are short, and compiling one costs
 * tens of milliseconds and more memory than running it, as soon as a plan's estimate passes the JIT threshold. The
 * connections for the often-asked questions also keep the first plan they make for one, where others plan it anew
 * for each of the first five askings.
 */
export function poolOptions(config: AppConfig, role: PoolRole = 'api'): pg.PoolConfig {
  const background = role === 'worker' || role === 'scheduler';
  // The pages' pool gives one up: the often-asked questions are most of what a page asks, and those have their own.
  const most = { api: Math.max(config.DATABASE_POOL_MAX - 1, 2), often: OFTEN_POOL_MAX, listener: 1 };
  return {
    connectionString: config.DATABASE_URL,
    application_name: `hevalo-${role}`,
    max: background ? Math.min(config.DATABASE_POOL_MAX, BACKGROUND_POOL_MAX) : most[role],
    connectionTimeoutMillis: background ? BACKGROUND_WAIT_MS : PAGE_WAIT_MS,
    statement_timeout: STATEMENT_TIMEOUT_MS,
    idle_in_transaction_session_timeout: IDLE_IN_TRANSACTION_TIMEOUT_MS,
    options: role === 'often' ? '-c jit=off -c plan_cache_mode=force_generic_plan' : '-c jit=off',
  };
}

/** How long an idle connection beyond the warm ones is kept, so a reader's next page reuses it rather than opening one. */
export const IDLE_CONNECTION_MS = 60_000;

/** How long any connection is kept. The database remembers every table and query a connection has used until it closes. */
export const CONNECTION_LIFETIME_SEC = 60 * 60;

/** The same for the connections that answer the often-asked questions: what they remember is a short list, and losing it is what costs. */
export const OFTEN_LIFETIME_SEC = 24 * 60 * 60;

/**
 * A pool. `warm` connections, once opened, stay open and are replaced when they close: on a small database a new
 * connection's handshake and password check cost far more than the queries a page sends, and a page sends its first dozen
 * requests at once.
 */
export function createPool(
  config: AppConfig,
  {
    warm = 0,
    onIdleError,
    role = 'api',
    lifetimeSec = CONNECTION_LIFETIME_SEC,
  }: { warm?: number; onIdleError?: (err: Error) => void; role?: PoolRole; lifetimeSec?: number } = {},
): pg.Pool {
  const pool = new pg.Pool({ ...poolOptions(config, role), min: warm, idleTimeoutMillis: IDLE_CONNECTION_MS, maxLifetimeSeconds: lifetimeSec });
  // Unheard, a dropped connection would end the process, whether it waits here or a request holds it between two queries.
  // That request hears of it from its next query.
  pool.on('error', (err) => onIdleError?.(err));
  pool.on('connect', (client) => client.on('error', () => undefined));
  // Connections opened together also expire together, so more of them may close while the first is replaced.
  let refilling = false;
  const refill = async (): Promise<void> => {
    if (refilling) return;
    refilling = true;
    try {
      while (!pool.ending && pool.totalCount < warm) await openWarmConnections(pool);
    } catch (err) {
      onIdleError?.(err as Error);
    } finally {
      refilling = false;
    }
  };
  pool.on('remove', () => void refill());
  return pool;
}

/** Opens the pool's warm connections now, so the next page does not wait for their handshakes. */
export async function openWarmConnections(pool: pg.Pool): Promise<void> {
  const opened = await Promise.allSettled(Array.from({ length: pool.options.min ?? 0 }, () => pool.connect()));
  for (const result of opened) if (result.status === 'fulfilled') result.value.release();
  const refused = opened.find((result) => result.status === 'rejected');
  if (refused) throw refused.reason;
}

/** A connection outside the pool, for LISTEN: a pooled one goes back to whoever asks next, and its LISTEN with it. */
export function createListener(config: AppConfig): pg.Client {
  const { connectionString, application_name, connectionTimeoutMillis, statement_timeout, options } = poolOptions(config, 'listener');
  return new pg.Client({ connectionString, application_name, connectionTimeoutMillis, statement_timeout, options, keepAlive: true });
}

/** Minimal query surface so the health check is testable without Postgres. */
export interface Queryable {
  query(sql: string): Promise<unknown>;
}

export function dbHealthCheck(pool: Queryable): HealthCheck {
  return async () => {
    const started = Date.now();
    await pool.query('SELECT 1');
    return { status: 'ok', latencyMs: Date.now() - started };
  };
}
