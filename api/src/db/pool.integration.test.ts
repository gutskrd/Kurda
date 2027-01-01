/** The settings an app connection starts with, as the server reports them. */
import { afterAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { loadConfig } from '../config/env.js';
import { isDatabaseAway } from '../plugins/errors.js';
import { askOften } from './often.js';
import { IDLE_CONNECTION_MS, createPool, openWarmConnections } from './pool.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('app pool connections (integration)', () => {
  let pool: pg.Pool | undefined;

  afterAll(async () => {
    await pool?.end();
  });

  it('run without JIT and under the statement and idle-transaction timeouts', async () => {
    pool = createPool(loadConfig({ DATABASE_URL, NODE_ENV: 'test' }));
    const res = await pool.query<{ jit: string; statement: string; idle: string }>(
      `SELECT current_setting('jit') AS jit, current_setting('statement_timeout') AS statement,
              current_setting('idle_in_transaction_session_timeout') AS idle`,
    );
    expect(res.rows[0]).toEqual({ jit: 'off', statement: '30s', idle: '1min' });
  });

  it('works out an often-asked question once, whoever asks', async () => {
    const often = createPool(loadConfig({ DATABASE_URL, NODE_ENV: 'test' }), { role: 'often' });
    try {
      for (const n of [1, 2, 3]) await askOften(often, 'SELECT $1::int AS asked_once', [n]);
      const kept = await often.query<{ own: string; shared: string }>(
        `SELECT custom_plans::text AS own, generic_plans::text AS shared FROM pg_prepared_statements WHERE statement LIKE '%asked_once%'`,
      );
      expect(often.totalCount).toBe(1);
      expect(kept.rows).toEqual([{ own: '0', shared: '3' }]);
    } finally {
      await often.end();
    }
  });

  it('keeps its warm connections open, and hears a dropped one rather than letting it end the process', async () => {
    const heard: Error[] = [];
    const warm = createPool(loadConfig({ DATABASE_URL, NODE_ENV: 'test' }), { warm: 2, onIdleError: (err) => heard.push(err) });
    try {
      await Promise.all([warm.query('SELECT pg_sleep(0.05)'), warm.query('SELECT pg_sleep(0.05)'), warm.query('SELECT pg_sleep(0.05)')]);
      expect(warm.totalCount).toBe(3);
      expect(warm.options.min).toBe(2);
      expect(warm.options.idleTimeoutMillis).toBe(IDLE_CONNECTION_MS);
      // The database ends one idle connection, as a restart would.
      const victim = await warm.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      await pool!.query('SELECT pg_terminate_backend($1)', [victim.rows[0]!.pid]);
      await expect.poll(() => heard.length, { timeout: 2000 }).toBe(1);
      expect((await warm.query<{ one: number }>('SELECT 1 AS one')).rows[0]!.one).toBe(1);
    } finally {
      await warm.end();
    }
  });

  it('lives through the database dropping a connection a request holds between two queries', async () => {
    const small = createPool(loadConfig({ DATABASE_URL, NODE_ENV: 'test' }));
    try {
      const held = await small.connect();
      await held.query('BEGIN');
      const { rows } = await held.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      const dropped = new Promise((resolve) => held.once('end', resolve));
      await pool!.query('SELECT pg_terminate_backend($1)', [rows[0]!.pid]);
      await dropped;
      const refusal = await held.query('SELECT 1').then(
        () => null,
        (err: unknown) => err,
      );
      expect(isDatabaseAway(refusal)).toBe(true);
      held.release();
      expect(small.totalCount).toBe(0);
      expect((await small.query<{ one: number }>('SELECT 1 AS one')).rows[0]!.one).toBe(1);
    } finally {
      await small.end();
    }
  });

  it('replaces a warm connection once it has been kept long enough, without being asked', async () => {
    const heard: Error[] = [];
    const warm = createPool(loadConfig({ DATABASE_URL, NODE_ENV: 'test' }), { warm: 3, lifetimeSec: 0.4, onIdleError: (err) => heard.push(err) });
    const opened: number[] = [];
    warm.on('connect', (client) => opened.push((client as unknown as { processID: number }).processID));
    try {
      await openWarmConnections(warm);
      expect(opened).toHaveLength(3);
      await expect.poll(() => opened.length, { timeout: 3000 }).toBeGreaterThanOrEqual(6);
      expect(new Set(opened).size).toBe(opened.length);
      await expect.poll(() => warm.totalCount, { timeout: 2000 }).toBe(3);
      expect(heard).toEqual([]);
    } finally {
      await warm.end();
    }
  });

  it('opens the warm connections at once and hands them all back', async () => {
    const warm = createPool(loadConfig({ DATABASE_URL, NODE_ENV: 'test' }), { warm: 3 });
    try {
      await openWarmConnections(warm);
      expect(warm.totalCount).toBe(3);
      expect(warm.idleCount).toBe(3);
    } finally {
      await warm.end();
    }
  });
});

