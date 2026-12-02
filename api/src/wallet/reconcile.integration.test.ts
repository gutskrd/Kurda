/**
 * The wallet's guarantees against real Postgres: reconciliation reporting a balance that differs from its ledger, the
 * admin route asking it, and the database's own limits (migration 1751000214000) refusing an amount over ten million,
 * a row without a reason, a balance over a billion, and TRUNCATE, and (migration 1751000904000) a commit that leaves a
 * balance apart from its ledger.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { makeLearner, removeLearners, type TestLearner } from '../test/progress.js';
import { MAX_BALANCE, MAX_LEDGER_AMOUNT, WalletService } from './service.js';
import { WalletReconciler } from './reconcile.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('wallet reconciliation and limits (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  let reconciler: WalletReconciler;
  const suffix = Date.now().toString(36);
  let ann: TestLearner;
  let bea: TestLearner;

  /** Run `sql` in a transaction that is always rolled back, and say how it failed (or null). */
  const refusal = async (sql: string, params: unknown[] = []): Promise<string | null> => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql, params);
      return null;
    } catch (err) {
      return (err as Error).message;
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  };

  /** Run `sql` as a deliberate repair would, past the check that a balance equals its ledger, and commit it. */
  const repair = async (sql: string, params: unknown[] = []): Promise<void> => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(sql, params);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  };

  /** Run `sql` and commit it, and say how the commit failed (or null). */
  const commitRefusal = async (sql: string, params: unknown[] = []): Promise<string | null> => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql, params);
      await client.query('COMMIT');
      return null;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      return (err as Error).message;
    } finally {
      client.release();
    }
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    reconciler = new WalletReconciler(pool);
    ann = await makeLearner(pool, `wrc_ann_${suffix}`);
    bea = await makeLearner(pool, `wrc_bea_${suffix}`);
  });

  afterAll(async () => {
    // the two made here and the member who signed up
    await removeLearners(pool, `wrc_%_${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('finds every balance equal to its ledger when the wallet wrote both', async () => {
    await wallet.credit({ userId: ann.id, currency: 'zer', amount: 300, reason: 'admin_adjustment' });
    await wallet.debit({ userId: ann.id, currency: 'zer', amount: 120, reason: 'shop_purchase' });
    await wallet.credit({ userId: ann.id, currency: 'zer', amount: 9, reason: 'admin_adjustment' });
    const report = await reconciler.check({ userIds: [ann.id, bea.id] });
    expect(report).toMatchObject({ checked: 1, mismatched: 0, mismatches: [] });
    expect(await wallet.verifyConsistency(ann.id, 'zer')).toBe(true);
  });

  it('reports a balance written around the ledger, with both numbers, and an empty scope as nothing to check', async () => {
    // a hand edit: the balance moves and no ledger row says why
    await repair(`UPDATE wallet_balances SET balance = balance + 5 WHERE user_id = $1 AND currency = 'zer'`, [ann.id]);
    // and a balance row with nothing at all behind it
    await repair(`INSERT INTO wallet_balances (user_id, currency, balance) VALUES ($1, 'zer', 40)`, [bea.id]);
    try {
      const report = await reconciler.check({ userIds: [ann.id, bea.id] });
      expect(report.mismatched).toBe(2);
      // the largest gap first
      expect(report.mismatches).toEqual([
        { userId: bea.id, currency: 'zer', balance: 40, ledgerSum: 0 },
        { userId: ann.id, currency: 'zer', balance: 194, ledgerSum: 189 },
      ]);
      expect((await reconciler.check({ userIds: [ann.id, bea.id], limit: 1 })).mismatches).toHaveLength(1);
      expect(await reconciler.check({ userIds: [] })).toMatchObject({ checked: 0, mismatched: 0 });
      // the whole database is checked too, these two among whatever else is there
      const all = await reconciler.check({ limit: 200 });
      expect(all.mismatched).toBeGreaterThanOrEqual(2);
    } finally {
      await repair(`UPDATE wallet_balances SET balance = balance - 5 WHERE user_id = $1 AND currency = 'zer'`, [ann.id]);
      await pool.query(`DELETE FROM wallet_balances WHERE user_id = $1 AND currency = 'zer'`, [bea.id]);
    }
    expect((await reconciler.check({ userIds: [ann.id, bea.id] })).mismatched).toBe(0);
  });

  it('answers the admin route only for staff', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `wrc_member_${suffix}@it.kurda.app`,
        username: `wrc_member_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.214.0.1',
    });
    await activate(app, pool, res);
    const member = await app.inject({
      method: 'GET',
      url: '/admin/economy/reconcile',
      headers: { authorization: `Bearer ${res.json().tokens.accessToken}` },
      remoteAddress: '10.214.0.1',
    });
    // the admin answers a member who is not staff as a route that is not there (admin/admin-gate)
    expect(member.statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/admin/economy/reconcile', remoteAddress: '10.214.0.2' })).statusCode).toBe(401);
  });

  it('refuses at the database an amount past the bound, a row without a reason, and TRUNCATE', async () => {
    const insert = `INSERT INTO wallet_ledger (user_id, currency, amount, reason) VALUES ($1, 'zer', $2, $3)`;
    expect(await refusal(insert, [ann.id, MAX_LEDGER_AMOUNT + 1, 'test'])).toMatch(/wallet_ledger_amount_bounds/);
    expect(await refusal(insert, [ann.id, -(MAX_LEDGER_AMOUNT + 1), 'test'])).toMatch(/wallet_ledger_amount_bounds/);
    expect(await refusal(insert, [ann.id, 5, ''])).toMatch(/wallet_ledger_reason_present/);
    expect(await refusal(insert, [ann.id, 5, 'x'.repeat(101)])).toMatch(/wallet_ledger_reason_present/);
    // the bound itself is allowed
    expect(await refusal(insert, [ann.id, MAX_LEDGER_AMOUNT, 'test'])).toBeNull();
    // rolled back whatever happens, so even a missing guard would not empty the ledger
    expect(await refusal(`TRUNCATE wallet_ledger`)).toMatch(/append-only/);
  });

  it('refuses a balance past the ceiling, at the database and in the wallet', async () => {
    expect(
      await refusal(`INSERT INTO wallet_balances (user_id, currency, balance) VALUES ($1, 'zer', $2)`, [bea.id, MAX_BALANCE + 1]),
    ).toMatch(/wallet_balances_ceiling/);
    await repair(`INSERT INTO wallet_balances (user_id, currency, balance) VALUES ($1, 'zer', $2)`, [bea.id, MAX_BALANCE - 10]);
    try {
      await expect(wallet.credit({ userId: bea.id, currency: 'zer', amount: 11, reason: 'admin_adjustment' })).rejects.toMatchObject({
        code: 'BALANCE_LIMIT',
      });
      expect((await wallet.balances(bea.id)).zer).toBe(MAX_BALANCE - 10);
    } finally {
      await pool.query(`DELETE FROM wallet_balances WHERE user_id = $1 AND currency = 'zer'`, [bea.id]);
    }
    // and a single change past the bound is refused before it reaches the database
    await expect(wallet.credit({ userId: bea.id, currency: 'zer', amount: MAX_LEDGER_AMOUNT + 1, reason: 'admin_adjustment' })).rejects.toThrow(
      /at most/,
    );
  });

  it('refuses to commit a balance moved without its ledger, or a ledger row without its balance', async () => {
    const before = (await wallet.balances(ann.id)).zer;
    expect(await commitRefusal(`UPDATE wallet_balances SET balance = balance + 1000 WHERE user_id = $1 AND currency = 'zer'`, [ann.id])).toMatch(
      /differs from its ledger/,
    );
    expect(await commitRefusal(`INSERT INTO wallet_balances (user_id, currency, balance) VALUES ($1, 'zer', 500)`, [bea.id])).toMatch(
      /differs from its ledger/,
    );
    expect(await commitRefusal(`INSERT INTO wallet_ledger (user_id, currency, amount, reason) VALUES ($1, 'zer', -50, 'test')`, [ann.id])).toMatch(
      /differs from its ledger/,
    );
    expect((await wallet.balances(ann.id)).zer).toBe(before);
    expect((await wallet.balances(bea.id)).zer).toBe(0);
    // both written together is what the wallet does, many times in one transaction too
    expect(
      await commitRefusal(
        `WITH l AS (INSERT INTO wallet_ledger (user_id, currency, amount, reason) VALUES ($1, 'zer', 7, 'test'), ($1, 'zer', -2, 'test') RETURNING 1)
         UPDATE wallet_balances SET balance = balance + 5 WHERE user_id = $1 AND currency = 'zer' AND EXISTS (SELECT 1 FROM l)`,
        [ann.id],
      ),
    ).toBeNull();
    await wallet.credit({ userId: ann.id, currency: 'zer', amount: 3, reason: 'admin_adjustment' });
    expect((await wallet.balances(ann.id)).zer).toBe(before + 8);
    expect((await reconciler.check({ userIds: [ann.id, bea.id] })).mismatched).toBe(0);
  });
});
