/** Payment fraud detection against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { IapService } from '../iap/service.js';
import { StubReceiptVerifier } from '../iap/verifier.js';
import { WalletService } from '../wallet/service.js';
import { FraudService } from './service.js';
import { VELOCITY_MAX_PER_HOUR } from './rules.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('payment fraud (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let iap: IapService;
  /** A pack's redemption, which every purchase here is. */
  const redeem = async (...args: Parameters<IapService['redeem']>) => {
    const r = await iap.redeem(...args);
    if (r.kind !== 'zer') throw new Error('expected a pack');
    return r;
  };
  let fraud: FraudService;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  const product = `zer_fraud_${suffix}`;
  const ids: string[] = [];

  const register = async (tag: string): Promise<string> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `fraud_${tag}_${suffix}@it.kurda.app`,
        username: `fraud_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.73.0.1',
    });
    await activate(app, pool, res);
    return res.json().user.id as string;
  };
  const receipt = (n: string, ownershipType?: string): string =>
    JSON.stringify({ transactionId: `ftxn_${n}_${suffix}`, environment: 'production', ownershipType });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    fraud = new FraudService(pool, wallet);
    iap = new IapService(pool, wallet, new StubReceiptVerifier(), config, fraud);
    await iap.createPack({ platform: 'apple', productId: product, zer: 400 });
    ids.push(await register('v'), await register('a'), await register('b'), await register('fam'));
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

  it('holds purchases past the velocity cap, then an admin clear grants them', async () => {
    const user = ids[0]!;
    // the first N are under the cap and grant normally
    for (let i = 0; i < VELOCITY_MAX_PER_HOUR; i++) {
      const r = await redeem(user, 'apple', receipt(`v${i}`), product);
      expect(r.granted).toBe(true);
    }
    expect((await wallet.balances(user)).zer).toBe(400 * VELOCITY_MAX_PER_HOUR);

    // the next one trips VELOCITY → held, not granted
    const held = await redeem(user, 'apple', receipt('vX'), product);
    expect(held).toMatchObject({ granted: false, held: true });
    expect((await wallet.balances(user)).zer).toBe(400 * VELOCITY_MAX_PER_HOUR);

    const queue = await fraud.pendingReviews();
    const review = queue.find((r) => r.userId === user)!;
    expect(review.flags).toContain('VELOCITY');
    expect(review.receiptId).toBeTruthy();
    // named, so the admin's list says who it is rather than an id
    expect(review.username).toBe(`fraud_v_${suffix}`.slice(0, 30));

    // admin clears → the held Zêr is granted and the hold is released
    const admin = ids[1]!;
    const res = await fraud.resolve(review.id, 'clear', admin);
    expect(res).toEqual({ status: 'cleared', grantedZer: 400 });
    expect((await wallet.balances(user)).zer).toBe(400 * (VELOCITY_MAX_PER_HOUR + 1));
    expect(await fraud.pendingReviews()).toHaveLength(0);
  });

  it('flags receipt reuse across accounts but not family-shared receipts', async () => {
    const [a, b, fam] = [ids[1]!, ids[2]!, ids[3]!];
    const shared = receipt('shared');

    const first = await redeem(a, 'apple', shared, product);
    expect(first.granted).toBe(true);

    // a different account replays the same transaction → reuse → held
    const reuse = await redeem(b, 'apple', shared, product);
    expect(reuse).toMatchObject({ granted: false, held: true, duplicate: true });
    const queue = await fraud.pendingReviews();
    expect(queue.find((r) => r.userId === b)!.flags).toContain('RECEIPT_REUSE');

    // a family-shared replay is legitimate → not flagged, just no double grant
    const famShared = receipt('famshared', 'family_shared');
    await redeem(a, 'apple', famShared, product); // original owner
    const famReplay = await redeem(fam, 'apple', famShared, product);
    expect(famReplay.held).toBe(false);
    expect(famReplay.duplicate).toBe(true);
    expect((await fraud.pendingReviews()).find((r) => r.userId === fam)).toBeUndefined();
  });

  it('never lets someone clear or confirm the review of their own account', async () => {
    const [a] = [ids[1]!];
    await redeem(a, 'apple', receipt('self'), product);
    await pool.query(`UPDATE iap_receipts SET status = 'held' WHERE transaction_id = $1`, [`ftxn_self_${suffix}`]);
    const receiptId = (await pool.query<{ id: string }>(`SELECT id FROM iap_receipts WHERE transaction_id = $1`, [`ftxn_self_${suffix}`])).rows[0]!.id;
    await pool.query(`INSERT INTO fraud_reviews (user_id, receipt_id, flags, evidence) VALUES ($1, $2, '["VELOCITY"]', '{}')`, [a, receiptId]);
    const review = (await fraud.pendingReviews()).find((r) => r.userId === a && r.receiptId === receiptId)!;
    const before = (await wallet.balances(a)).zer;

    await expect(fraud.resolve(review.id, 'clear', a)).rejects.toMatchObject({ code: 'OWN_REVIEW' });
    await expect(fraud.resolve(review.id, 'confirm', a)).rejects.toMatchObject({ code: 'OWN_REVIEW' });
    expect((await wallet.balances(a)).zer).toBe(before);
    // someone else decides it
    expect(await fraud.resolve(review.id, 'confirm', ids[0]!)).toMatchObject({ status: 'confirmed' });
  });

  it('confirm keeps the hold in place', async () => {
    const b = ids[2]!;
    const review = (await fraud.pendingReviews()).find((r) => r.userId === b)!;
    const res = await fraud.resolve(review.id, 'confirm', ids[1]!);
    expect(res.status).toBe('confirmed');
    // b is still held → a fresh purchase is withheld
    const held = await redeem(b, 'apple', receipt('b-after-confirm'), product);
    expect(held.held).toBe(true);
  });

  it('admin fraud queue endpoint is admin-only', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/admin/fraud/reviews',
      remoteAddress: '10.73.0.9',
    });
    expect(res.statusCode).toBe(401);
  });
});
