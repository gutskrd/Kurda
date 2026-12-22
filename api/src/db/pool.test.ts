import { describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { loadConfig } from '../config/env.js';
import { dbHealthCheck, openWarmConnections, poolOptions } from './pool.js';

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
    expect(opts.max).toBe(10);
    expect(opts.application_name).toBe('hevalo-api');
  });

  it('names each role’s connections and takes the pool size from the configuration', () => {
    const opts = poolOptions(loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/db', NODE_ENV: 'test', DATABASE_POOL_MAX: '20' }), 'worker');
    expect(opts).toMatchObject({ max: 20, application_name: 'hevalo-worker' });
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
