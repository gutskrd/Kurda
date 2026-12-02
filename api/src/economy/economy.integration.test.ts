/** Economy monitoring against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { EconomyService } from './service.js';
import { activate } from '../test/activate.js';
import { VAULT_LEDGER_REASON } from '../vault/service.js';

const DATABASE_URL = process.env.DATABASE_URL;

// Concurrent tests only write ledger rows dated now(), so past days give exact totals.
const dayISO = (agoDays: number): string => {
  const d = new Date(Date.now() - agoDays * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};
const D3 = dayISO(3);
const D5 = dayISO(5);
// outside the 7-day drift window, inside the 30-day supply series
const D10 = dayISO(10);
const D12 = dayISO(12);

describe.skipIf(!DATABASE_URL)('economy monitoring (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let economy: EconomyService;
  const suffix = Date.now().toString(36);
  let userId = '';

  /** A ledger row on a past day, for the rollup alone: no balance moves with it, so it goes past the balance check. */
  const ledger = async (day: string, amount: number, reason: string, currency = 'zer'): Promise<void> => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(
        `INSERT INTO wallet_ledger (user_id, currency, amount, reason, created_at)
         VALUES ($1, $5, $2, $3, ($4 || 'T12:00:00Z')::timestamptz)`,
        [userId, amount, reason, day, currency],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    economy = new EconomyService(pool);

    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `econ_${suffix}@it.kurda.app`,
        username: `econ_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.74.0.1',
    });
    await activate(app, pool, res);
    userId = res.json().user.id;

    // D3: +300 faucet, −100 sink, +9999 excluded (admin adjustment)
    await ledger(D3, 300, 'daily_reward');
    await ledger(D3, -100, 'shop_purchase');
    await ledger(D3, 9999, 'admin_adjustment');
    // D5: +200 faucet, −400 sink
    await ledger(D5, 200, 'quest_reward');
    await ledger(D5, -400, 'shop_purchase');

    await economy.aggregateDay(new Date(`${D3}T12:00:00Z`));
    await economy.aggregateDay(new Date(`${D5}T12:00:00Z`));
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM economy_daily WHERE day IN ($1::date, $2::date, $3::date, $4::date)`, [D3, D5, D10, D12]);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('aggregates faucet/sink per day, excluding admin/migration reasons', async () => {
    const row = await pool.query<{ faucet: string; sink: string; net: string }>(
      `SELECT faucet, sink, net FROM economy_daily WHERE day = $1::date AND currency = 'zer'`,
      [D3],
    );
    // the +9999 admin_adjustment is excluded
    expect(row.rows[0]).toMatchObject({ faucet: '300', sink: '100', net: '200' });
  });

  it('re-aggregating a day is idempotent', async () => {
    await economy.aggregateDay(new Date(`${D3}T12:00:00Z`));
    const row = await pool.query<{ faucet: string }>(
      `SELECT faucet FROM economy_daily WHERE day = $1::date AND currency = 'zer'`,
      [D3],
    );
    expect(row.rows[0]!.faucet).toBe('300');
  });

  it('supply series carries a running net total, oldest first', async () => {
    const points = await economy.supply('zer', 30);
    const d5 = points.find((p) => p.day === D5)!;
    const d3 = points.find((p) => p.day === D3)!;
    expect(d5).toMatchObject({ faucet: 200, sink: 400, net: -200 });
    expect(d3).toMatchObject({ faucet: 300, sink: 100, net: 200 });
    // running supply: D5 (−200) then D3 (−200 + 200 = 0)
    expect(d5.supply).toBe(-200);
    expect(d3.supply).toBe(0);
  });

  it('drift reports the weekly faucet/sink ratio and alerts past tolerance', async () => {
    // last 7 days = D3 + D5 → faucet 500, sink 500, ratio 1.0
    const balanced = await economy.drift('zer', 1);
    expect(balanced).toMatchObject({ faucet: 500, sink: 500, drifting: false });
    expect(balanced.ratio).toBeCloseTo(1, 5);

    // a target of 2.0 is > 20% away from the actual 1.0 → alert
    const skewed = await economy.drift('zer', 2);
    expect(skewed.drifting).toBe(true);
  });

  it('reports a currency with nothing spent as a null ratio, not Infinity', async () => {
    // Zêr only earned in the window makes faucet/sink infinite; JSON cannot carry that, so the API sends null and still
    // flags the currency as drifting. The table is shared, so the window's rows are this file's day alone.
    await pool.query(`DELETE FROM economy_daily WHERE currency = 'zer' AND day > (CURRENT_DATE - 7)`);
    await pool.query(`INSERT INTO economy_daily (day, currency, faucet, sink, net) VALUES (CURRENT_DATE, 'zer', 40, 0, 40)`);

    const d = await economy.drift('zer', 1);
    expect(d.sink).toBe(0);
    expect(d.faucet).toBeGreaterThan(0);
    expect(d.ratio).toBeNull();
    expect(d.drifting).toBe(true);

    // and it survives the round trip the browser actually makes
    expect(JSON.parse(JSON.stringify(d)).ratio).toBeNull();
    await pool.query(`DELETE FROM economy_daily WHERE currency = 'zer' AND day = CURRENT_DATE`);
    await economy.aggregateDay(new Date(`${D3}T12:00:00Z`));
    await economy.aggregateDay(new Date(`${D5}T12:00:00Z`));
  });

  it('does not count the move from Gewher into Zêr as Zêr created', async () => {
    await ledger(D10, 350, 'gewher_converted');
    await economy.aggregateDay(new Date(`${D10}T12:00:00Z`));
    const row = await pool.query<{ faucet: string }>(`SELECT faucet FROM economy_daily WHERE day = $1::date AND currency = 'zer'`, [D10]);
    expect(row.rows[0]?.faucet ?? '0').toBe('0');
  });

  it('counts a refund as spending undone, not as currency created', async () => {
    // A 500 purchase refunded the same day: nothing created and nothing left spent.
    await ledger(D10, -500, 'shop_purchase');
    await ledger(D10, 500, 'shop_return');
    await economy.aggregateDay(new Date(`${D10}T12:00:00Z`));
    const row = await pool.query<{ faucet: string; sink: string; net: string }>(
      `SELECT faucet, sink, net FROM economy_daily WHERE day = $1::date AND currency = 'zer'`,
      [D10],
    );
    expect(row.rows[0]).toEqual({ faucet: '0', sink: '0', net: '0' });
  });

  it('counts what the gift vault pays as Zêr created', async () => {
    await ledger(D12, 140, VAULT_LEDGER_REASON);
    await economy.aggregateDay(new Date(`${D12}T12:00:00Z`));
    const row = await pool.query<{ faucet: string; sink: string; net: string }>(
      `SELECT faucet, sink, net FROM economy_daily WHERE day = $1::date AND currency = 'zer'`,
      [D12],
    );
    expect(row.rows[0]).toEqual({ faucet: '140', sink: '0', net: '140' });
  });

  it('the dashboard endpoints are admin-only', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/admin/economy/supply?currency=zer',
      remoteAddress: '10.74.0.2',
    });
    expect(res.statusCode).toBe(401);
  });
});
