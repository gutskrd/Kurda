import { describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { loadConfig } from '../config/env.js';
import { BACKGROUND_POOL_MAX, dbHealthCheck, openWarmConnections, poolOptions } from './pool.js';

describe('dbHealthCheck', () => {
  it('reports ok with latency when the query succeeds', async () => {
    const check = dbHealthCheck({ query: async () => [{ '?column?': 1 }] });
    const result = await check();
    expect(result.status).toBe('ok');
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('propagates query failure (registry converts it to an error result)', async () => {
    const check = dbHealthCheck({
      query: async () => {
        throw new Error('connection refused');
      },
    });
    await expect(check()).rejects.toThrow('connection refused');
  });
});

describe('poolOptions', () => {
  it('starts every connection with JIT off and both timeouts set', () => {
    const opts = poolOptions(loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/db', NODE_ENV: 'test' }));
    expect(opts.options).toBe('-c jit=off');
    expect(opts.statement_timeout).toBe(30_000);
    expect(opts.idle_in_transaction_session_timeout).toBe(60_000);
    expect(opts.max).toBe(3);
    expect(opts.application_name).toBe('hevalo-api');
  });

  it('has the connections for the often-asked questions keep the first plan, and no others', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/db', NODE_ENV: 'test' });
    expect(poolOptions(config, 'often')).toMatchObject({ max: 2, application_name: 'hevalo-often', options: '-c jit=off -c plan_cache_mode=force_generic_plan' });
    for (const role of ['api', 'worker', 'scheduler', 'listener'] as const) expect(poolOptions(config, role).options).toBe('-c jit=off');
  });

  it('takes the API’s pool size from the configuration and keeps the background pools small, their jobs waiting longer for a turn', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/db', NODE_ENV: 'test', DATABASE_POOL_MAX: '20' });
    expect(poolOptions(config)).toMatchObject({ max: 19, connectionTimeoutMillis: 5_000 });
    for (const role of ['worker', 'scheduler'] as const) {
      expect(poolOptions(config, role)).toMatchObject({ max: BACKGROUND_POOL_MAX, application_name: `hevalo-${role}`, connectionTimeoutMillis: 30_000 });
    }
  });

  it('keeps two overlapping servers well inside a 256 MB database', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/db', NODE_ENV: 'test' });
    const listener = 1;
    const oneServer = poolOptions(config).max! + poolOptions(config, 'often').max! + poolOptions(config, 'worker').max! + listener;
    expect(oneServer * 2).toBeLessThanOrEqual(16);
  });
});

describe('openWarmConnections', () => {
  it('hands back the connections it got when the database refuses one, and says so', async () => {
    const release = vi.fn();
    const connect = vi.fn().mockResolvedValue({ release }).mockRejectedValueOnce(new Error('too many connections'));
    await expect(openWarmConnections({ options: { min: 3 }, connect } as unknown as pg.Pool)).rejects.toThrow('too many connections');
    expect(connect).toHaveBeenCalledTimes(3);
    expect(release).toHaveBeenCalledTimes(2);
  });
});
