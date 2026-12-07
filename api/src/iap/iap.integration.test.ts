/** In-app purchase redemption and refund against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { IapService } from './service.js';
import { StubReceiptVerifier } from './verifier.js';
import { WalletService } from '../wallet/service.js';
import { FraudService } from '../fraud/service.js';
import { isEconomyHeld } from '../economy/standing.js';
import { pass2fa } from '../test/admin-2fa.js';
import { activate } from '../test/activate.js';
import { retireOldReceipts } from '../gdpr/retention.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('iap (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let iap: IapService;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  const product = `zer_100_${suffix}`;
  let userId = '';
  const txn = (n: string): string => JSON.stringify({ transactionId: `txn_${n}_${suffix}`, environment: 'production' });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    iap = new IapService(pool, wallet, new StubReceiptVerifier(), config, new FraudService(pool, wallet));

    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `iap_${suffix}@it.kurda.app`,
        username: `iap_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.72.0.1',
    });
    userId = res.json().user.id;
    await iap.createPack({ platform: 'apple', productId: product, zer: 100 });
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.query(`DELETE FROM zer_packs WHERE product_id = $1`, [product]);
    await pool.end();
    await app.close();
  });

  it('validates a receipt and grants the pack’s Zêr', async () => {
    const r = await iap.redeem(userId, 'apple', txn('a'), product);
    expect(r).toMatchObject({ granted: true, duplicate: false, zer: 100, balance: 100 });
    expect((await wallet.balances(userId)).zer).toBe(100);
  });

  it('rejects an unknown product and an invalid receipt', async () => {
    await expect(iap.redeem(userId, 'apple', txn('x'), 'nope')).rejects.toThrow(/no active pack/i);
    await expect(iap.redeem(userId, 'apple', 'garbage', product)).rejects.toThrow(/validation/i);
  });

  it('a duplicate transaction never grants twice (restore/retry safe)', async () => {
    const t = txn('dup');
    const first = await iap.redeem(userId, 'apple', t, product);
    const again = await iap.redeem(userId, 'apple', t, product);
    expect(first.duplicate).toBe(false);
    expect(again.duplicate).toBe(true);
    // charged once: 100 (test a) + 100 (this txn) = 200, not 300
    expect((await wallet.balances(userId)).zer).toBe(200);
  });

  it('refund claws back the Zêr and is idempotent', async () => {
    const t = txn('refund');
    await iap.redeem(userId, 'apple', t, product); // +100 → 300
    const transactionId = JSON.parse(t).transactionId as string;

    const clawed = await iap.refund('apple', transactionId);
    expect(clawed).toEqual({ found: true, clawedBack: 100 });
    expect((await wallet.balances(userId)).zer).toBe(200);

    // second webhook delivery is a no-op
    expect(await iap.refund('apple', transactionId)).toEqual({ found: true, clawedBack: 0 });
    expect((await wallet.balances(userId)).zer).toBe(200);
  });

  it('a refund of a purchase that was held takes nothing: it never paid anything out', async () => {
    const t = txn('heldrefund');
    await iap.redeem(userId, 'apple', t, product);
    const transactionId = JSON.parse(t).transactionId as string;
    // as the fraud rules leave it: the receipt held, its Zêr never credited
    await pool.query(`UPDATE iap_receipts SET status = 'held' WHERE platform = 'apple' AND transaction_id = $1`, [transactionId]);
    const before = (await wallet.balances(userId)).zer;

    expect(await iap.refund('apple', transactionId)).toEqual({ found: true, clawedBack: 0 });
    // the Zêr the buyer holds from other purchases are theirs
    expect((await wallet.balances(userId)).zer).toBe(before);
    const row = await pool.query<{ status: string }>(`SELECT status FROM iap_receipts WHERE platform = 'apple' AND transaction_id = $1`, [transactionId]);
    expect(row.rows[0]?.status).toBe('refunded');
  });

  it('a refund that comes before the purchase is redeemed keeps it from ever paying out', async () => {
    const t = txn('early-refund');
    const transactionId = JSON.parse(t).transactionId as string;
    const before = (await wallet.balances(userId)).zer;

    // the store refunded it while the app was kept from the server
    expect(await iap.refund('apple', transactionId)).toEqual({ found: false, clawedBack: 0 });
    await expect(iap.redeem(userId, 'apple', t, product)).rejects.toMatchObject({ code: 'INVALID_RECEIPT' });
    await expect(iap.redeem(userId, 'apple', t, product)).rejects.toMatchObject({ code: 'INVALID_RECEIPT' });
    expect((await wallet.balances(userId)).zer).toBe(before);
    const kept = await pool.query(`SELECT 1 FROM iap_receipts WHERE platform = 'apple' AND transaction_id = $1`, [transactionId]);
    expect(kept.rowCount).toBe(0);
  });

  it('a purchase whose receipt was deleted after its seven years never pays out again', async () => {
    const t = txn('retired');
    const transactionId = JSON.parse(t).transactionId as string;
    await iap.redeem(userId, 'apple', t, product);
    const before = (await wallet.balances(userId)).zer;
    await pool.query(`UPDATE iap_receipts SET created_at = now() - interval '7 years 1 day' WHERE platform = 'apple' AND transaction_id = $1`, [
      transactionId,
    ]);
    expect(await retireOldReceipts(pool)).toBeGreaterThanOrEqual(1);
    expect((await pool.query(`SELECT 1 FROM iap_receipts WHERE transaction_id = $1`, [transactionId])).rowCount).toBe(0);

    await expect(iap.redeem(userId, 'apple', t, product)).rejects.toMatchObject({ code: 'INVALID_RECEIPT' });
    expect((await wallet.balances(userId)).zer).toBe(before);
    await pool.query(`DELETE FROM iap_retired_transactions WHERE transaction_hash = encode(sha256($1::bytea), 'hex')`, [Buffer.from(transactionId)]);
  });

  it('a refund racing the redeem of the same purchase never leaves its Zêr behind', async () => {
    for (let i = 0; i < 5; i++) {
      const t = txn(`race-refund-${i}`);
      const transactionId = JSON.parse(t).transactionId as string;
      const before = (await wallet.balances(userId)).zer;
      await Promise.allSettled([iap.redeem(userId, 'apple', t, product), iap.refund('apple', transactionId)]);
      expect((await wallet.balances(userId)).zer).toBe(before);
    }
  });

  it('refund never drives the balance negative (caps at what remains)', async () => {
    // fresh user with a single pack, most of it spent before the refund
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `iap2_${suffix}@it.kurda.app`,
        username: `iap2_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.72.0.2',
    });
    const uid = reg.json().user.id as string;
    const t = JSON.stringify({ transactionId: `txn_spend_${suffix}`, environment: 'production' });
    await iap.redeem(uid, 'apple', t, product); // +100
    await wallet.debit({ userId: uid, currency: 'zer', amount: 70, reason: 'shop_purchase' }); // 30 left

    const clawed = await iap.refund('apple', `txn_spend_${suffix}`);
    expect(clawed.clawedBack).toBe(30); // only what was left
    expect((await wallet.balances(uid)).zer).toBe(0);
  });

  it('a refund of Zêr already spent or given away holds the account for review; one fully taken back does not', async () => {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `iap3_${suffix}@it.kurda.app`,
        username: `iap3_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.72.0.4',
    });
    const uid = reg.json().user.id as string;
    const kept = JSON.stringify({ transactionId: `txn_kept_${suffix}`, environment: 'production' });
    const spent = JSON.stringify({ transactionId: `txn_gone_${suffix}`, environment: 'production' });
    await iap.redeem(uid, 'apple', kept, product); // +100, never spent
    expect(await iap.refund('apple', `txn_kept_${suffix}`)).toEqual({ found: true, clawedBack: 100 });
    expect(await isEconomyHeld(pool, uid)).toBe(false);

    await iap.redeem(uid, 'apple', spent, product); // +100
    await wallet.debit({ userId: uid, currency: 'zer', amount: 90, reason: 'gift' }); // given away
    expect(await iap.refund('apple', `txn_gone_${suffix}`)).toEqual({ found: true, clawedBack: 10 });
    // gifts, rewards and purchases pause until someone looks
    expect(await isEconomyHeld(pool, uid)).toBe(true);
    const reviews = await pool.query<{ flags: string[]; evidence: Record<string, unknown> }>(
      `SELECT flags, evidence FROM fraud_reviews WHERE user_id = $1 AND status = 'open'`,
      [uid],
    );
    expect(reviews.rows).toHaveLength(1);
    expect(reviews.rows[0]!.flags).toEqual(['REFUNDED_AFTER_SPEND']);
    expect(reviews.rows[0]!.evidence).toMatchObject({ transactionId: `txn_gone_${suffix}`, refunded: 100, clawedBack: 10, shortfall: 90 });
    // a second delivery of the same refund opens nothing more
    await iap.refund('apple', `txn_gone_${suffix}`);
    expect((await pool.query(`SELECT 1 FROM fraud_reviews WHERE user_id = $1`, [uid])).rowCount).toBe(1);
  });

  it('a pack lands exactly the Zêr its store product names: no admin can make one pay more', async () => {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `iapadm_${suffix}@it.kurda.app`,
        username: `iapadm_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.72.0.5',
    });
    await activate(app, pool, reg);
    const adminId = reg.json().user.id as string;
    const token = reg.json().tokens.accessToken as string;
    await pool.query(`UPDATE users SET roles = '{admin}' WHERE id = $1`, [adminId]);
    await pass2fa(app, token, '10.72.0.6');
    const pack = (body: Record<string, unknown>) =>
      app.inject({ method: 'POST', url: '/iap/packs', headers: { authorization: `Bearer ${token}` }, payload: body, remoteAddress: '10.72.0.6' });
    const held = async () =>
      (await pool.query<{ zer: number }>(`SELECT zer FROM zer_packs WHERE platform = 'apple' AND product_id = 'app.hevalo.zer.100'`)).rows[0]?.zer;

    const raised = await pack({ platform: 'apple', productId: 'app.hevalo.zer.100', zer: 1_000_000 });
    expect(raised.statusCode).toBe(400);
    expect(raised.json().code).toBe('BAD_PACK');
    expect((await pack({ platform: 'google', productId: 'made.up.pack', zer: 500 })).statusCode).toBe(400);
    expect(await held()).toBe(100);
    // what the catalogue says, and switching a pack off or on, still go through
    expect((await pack({ platform: 'apple', productId: 'app.hevalo.zer.100', zer: 100, active: true })).statusCode).toBe(200);
    expect(await held()).toBe(100);
  });

  it('the refund webhook is guarded by the shared secret', async () => {
    // secret is unset in this config → endpoint disabled
    const res = await app.inject({
      method: 'POST',
      url: '/iap/webhooks/apple',
      payload: { transactionId: 'whatever' },
      remoteAddress: '10.72.0.3',
    });
    expect(res.statusCode).toBe(503);
  });
});
