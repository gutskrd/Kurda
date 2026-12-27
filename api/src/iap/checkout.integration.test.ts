/**
 * The phone checkout against real Postgres: who may start a purchase and redeem one, a purchase tied to the account
 * that started it, a pack's Zêr landing once, and a plan's membership through purchase, retry, renewal, family,
 * refund and lapse, as the stores' answers move it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { ZER_PACKS } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { makeLearner, removeLearners, type TestLearner } from '../test/progress.js';
import { premiumUntilSql } from '../cosmetics/access.js';
import { FraudService } from '../fraud/service.js';
import { WalletService } from '../wallet/service.js';
import { IapService } from './service.js';
import type { AppleStore } from './apple.js';
import { StoreReceiptVerifier, StubReceiptVerifier, type ReceiptVerifier, type VerifiedReceipt } from './verifier.js';

const DATABASE_URL = process.env.DATABASE_URL;
const DAY = 86_400_000;

describe.skipIf(!DATABASE_URL)('the phone checkout (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal', IAP_NOTIFICATION_TOKEN: 'n'.repeat(32) });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  let iap: IapService;
  const suffix = Date.now().toString(36);
  let n = 0;
  let ipCount = 0;
  const learner = (age: number | null = 30): Promise<TestLearner> => makeLearner(pool, `chk${n++}${suffix}`, { age });
  const receipt = (tag: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ transactionId: `chk_${tag}_${suffix}`, environment: 'production', ...extra });
  const plan = (tag: string, until: Date, extra: Record<string, unknown> = {}) => receipt(tag, { key: `sub_${tag}_${suffix}`, expiresAt: until.toISOString(), ...extra });
  const zer = async (id: string) => (await wallet.balances(id)).zer;
  const until = async (id: string) =>
    (await pool.query<{ until: Date | null }>(`SELECT ${premiumUntilSql('u')} AS until FROM users u WHERE u.id = $1`, [id])).rows[0]!.until;

  const call = async (who: TestLearner, method: 'GET' | 'POST', url: string, payload?: Record<string, unknown>) =>
    app.inject({
      method,
      url,
      ...(payload ? { payload } : {}),
      headers: { authorization: `Bearer ${await issueAccessToken(config, { sub: who.id, ver: 0 })}` },
      remoteAddress: `10.173.${Math.floor(++ipCount / 250)}.${(ipCount % 250) + 1}`,
    });

  /** A teen whose parent switched buying off. */
  const teenWithPurchasesOff = async (): Promise<TestLearner> => {
    const teen = await learner(15);
    const parent = await learner(40);
    await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parent.id, teen.id]);
    await pool.query(`INSERT INTO parental_controls (teen_id, purchases) VALUES ($1, false)`, [teen.id]);
    return teen;
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    iap = new IapService(pool, wallet, new StubReceiptVerifier(), config, new FraudService(pool, wallet));
  });

  afterAll(async () => {
    await removeLearners(pool, `chk%${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  describe('who may buy', () => {
    it('opens the checkout to a known adult, with one token for all their purchases', async () => {
      const adult = await learner();
      const first = await call(adult, 'GET', '/iap/checkout');
      expect(first.statusCode).toBe(200);
      expect(first.json()).toEqual({ open: true, accountToken: expect.stringMatching(/^[0-9a-f-]{36}$/) });
      expect((await call(adult, 'GET', '/iap/checkout')).json().accountToken).toBe(first.json().accountToken);
    });

    it('opens for the phone’s own store, and turns away a store it does not know', async () => {
      const adult = await learner();
      expect((await call(adult, 'GET', '/iap/checkout?platform=apple')).json()).toEqual({ open: true, accountToken: expect.any(String) });
      expect((await call(adult, 'GET', '/iap/checkout?platform=elsewhere')).statusCode).toBe(400);
    });

    it('keeps a store shut while its credentials are not set, so the App Store can sell before Google Play', async () => {
      const adult = await learner();
      const appleOnly = new IapService(pool, wallet, new StoreReceiptVerifier({ apple: {} as AppleStore, google: null }), config, new FraudService(pool, wallet));
      expect(await appleOnly.refusal(adult.id, 'apple')).toBeNull();
      expect(await appleOnly.refusal(adult.id, 'google')).toBe('off');
      // A build from before it named its store is answered for the server as a whole.
      expect(await appleOnly.refusal(adult.id)).toBeNull();
      await expect(appleOnly.redeem(adult.id, 'google', receipt('play-shut'), 'app.hevalo.zer.100')).rejects.toMatchObject({ code: 'IAP_UNAVAILABLE', statusCode: 503 });
    });

    it('keeps it shut for anyone under 18 or of unknown age, and never hands them a token', async () => {
      for (const age of [15, null]) {
        const res = await call(await learner(age), 'GET', '/iap/checkout');
        expect(res.json()).toEqual({ open: false, reason: 'age' });
      }
    });

    it('keeps it shut for a teen whose parent switched buying off, saying so', async () => {
      expect((await call(await teenWithPurchasesOff(), 'GET', '/iap/checkout')).json()).toEqual({ open: false, reason: 'parent' });
    });

    it('keeps it shut while purchases are off on the server', async () => {
      const off = new IapService(pool, wallet, new StubReceiptVerifier(), loadConfig({ DATABASE_URL, NODE_ENV: 'test', IAP_PURCHASES_OFF: 'true' }), new FraudService(pool, wallet));
      const adult = await learner();
      expect(await off.refusal(adult.id)).toBe('off');
      await expect(off.redeem(adult.id, 'apple', receipt('off'), 'app.hevalo.zer.100')).rejects.toMatchObject({ code: 'IAP_UNAVAILABLE', statusCode: 503 });
    });

    it('refuses a minor’s redeem on the server, whatever the receipt', async () => {
      const teen = await learner(16);
      const res = await call(teen, 'POST', '/iap/redeem', { platform: 'apple', productId: 'app.hevalo.zer.100', receipt: receipt('minor') });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'PURCHASE_NOT_ALLOWED', details: { reason: 'age' } });
      expect(await zer(teen.id)).toBe(0);
    });

    it('refuses the redeem of a teen whose parent switched buying off', async () => {
      const teen = await teenWithPurchasesOff();
      await expect(iap.redeem(teen.id, 'google', receipt('parent'), 'app.hevalo.zer.100')).rejects.toMatchObject({
        code: 'PURCHASE_NOT_ALLOWED',
        details: { reason: 'parent' },
      });
    });
  });

  describe('a pack', () => {
    it('is listed for both stores at the Zêr the app says, and none the app no longer sells', async () => {
      const listed = await pool.query<{ platform: string; product_id: string; zer: number }>(
        `SELECT platform, product_id, zer FROM zer_packs WHERE active AND product_id LIKE 'app.hevalo.zer.%' ORDER BY platform, zer`,
      );
      const sold = (platform: string) => ZER_PACKS.map((p) => ({ platform, product_id: p.productId, zer: p.zer }));
      expect(listed.rows).toEqual([...sold('apple'), ...sold('google')]);
    });

    it('lands its Zêr once, however often it is redeemed', async () => {
      const adult = await learner();
      const token = receipt('pack');
      const first = await call(adult, 'POST', '/iap/redeem', { platform: 'apple', productId: 'app.hevalo.zer.300', receipt: token });
      expect(first.json()).toMatchObject({ kind: 'zer', granted: true, duplicate: false, zer: 300, balance: 300 });
      const again = await call(adult, 'POST', '/iap/redeem', { platform: 'apple', productId: 'app.hevalo.zer.300', receipt: token });
      expect(again.json()).toMatchObject({ kind: 'zer', granted: true, duplicate: true, balance: 300 });
      expect(await zer(adult.id)).toBe(300);
    });

    it('refuses a product that is no pack', async () => {
      const adult = await learner();
      await expect(iap.redeem(adult.id, 'apple', receipt('unknown'), 'app.hevalo.zer.999')).rejects.toMatchObject({ code: 'UNKNOWN_PRODUCT' });
    });

    it('lands nothing while the store waits for the payment, so the app can try again later', async () => {
      const adult = await learner();
      await expect(iap.redeem(adult.id, 'google', receipt('pending', { pending: true }), 'app.hevalo.zer.100')).rejects.toMatchObject({
        code: 'PURCHASE_PENDING',
        statusCode: 409,
      });
      expect(await zer(adult.id)).toBe(0);
      expect((await iap.redeem(adult.id, 'google', receipt('pending'), 'app.hevalo.zer.100')).kind).toBe('zer');
      expect(await zer(adult.id)).toBe(100);
    });

    it('lands only on the account that started the purchase', async () => {
      const buyer = await learner();
      const other = await learner();
      const token = await iap.accountToken(buyer.id);
      const bought = receipt('tied', { accountToken: token });
      await expect(iap.redeem(other.id, 'apple', bought, 'app.hevalo.zer.500')).rejects.toMatchObject({ code: 'OTHER_ACCOUNT', statusCode: 409 });
      expect(await zer(other.id)).toBe(0);
      expect(await iap.redeem(buyer.id, 'apple', bought, 'app.hevalo.zer.500')).toMatchObject({ granted: true, zer: 500 });
    });

    it('counts a purchase known only by its id for the account its token names, and for nobody else', async () => {
      const buyer = await learner();
      const other = await learner();
      const token = await iap.accountToken(buyer.id);
      const refused = { code: 'INVALID_RECEIPT', statusCode: 400 };
      // an offer-code purchase carries no token, and a token may name no account left
      await expect(iap.redeem(other.id, 'apple', receipt('bare-none', { tokenOnly: true }), 'app.hevalo.zer.500')).rejects.toMatchObject(refused);
      const stray = receipt('bare-stray', { tokenOnly: true, accountToken: '00000000-0000-4000-8000-000000000000' });
      await expect(iap.redeem(other.id, 'apple', stray, 'app.hevalo.zer.500')).rejects.toMatchObject(refused);
      const bare = receipt('bare-tied', { tokenOnly: true, accountToken: token });
      await expect(iap.redeem(other.id, 'apple', bare, 'app.hevalo.zer.500')).rejects.toMatchObject({ code: 'OTHER_ACCOUNT' });
      expect(await zer(other.id)).toBe(0);
      expect(await iap.redeem(buyer.id, 'apple', bare, 'app.hevalo.zer.500')).toMatchObject({ granted: true, zer: 500 });
    });

    it('takes back what is left of a refunded pack, once', async () => {
      const adult = await learner();
      await iap.redeem(adult.id, 'google', receipt('refund'), 'app.hevalo.zer.500');
      await iap.apply([{ kind: 'refund', platform: 'google', transactionId: `chk_refund_${suffix}` }]);
      await iap.apply([{ kind: 'refund', platform: 'google', transactionId: `chk_refund_${suffix}` }]);
      expect(await zer(adult.id)).toBe(0);
    });

    it('accepts a test purchase on the live server only for the accounts named for it', async () => {
      const prod = (accounts?: string) =>
        new IapService(
          pool,
          wallet,
          new StubReceiptVerifier(),
          loadConfig({ DATABASE_URL, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32), ...(accounts ? { IAP_SANDBOX_ACCOUNTS: accounts } : {}) }),
          new FraudService(pool, wallet),
        );
      const reviewer = await learner();
      const test = receipt('sandbox', { environment: 'sandbox' });
      await expect(prod().redeem(reviewer.id, 'apple', test, 'app.hevalo.zer.100')).rejects.toMatchObject({ code: 'WRONG_ENVIRONMENT' });
      expect(await prod(`someone, ${reviewer.username.toUpperCase()}`).redeem(reviewer.id, 'apple', test, 'app.hevalo.zer.100')).toMatchObject({ granted: true });
    });
  });

  describe('purchase history', () => {
    it('lists the caller’s own packs and subscriptions, and nobody else’s', async () => {
      const adult = await learner();
      const other = await learner();
      const end = new Date(Date.now() + 30 * DAY);
      await iap.redeem(adult.id, 'apple', receipt('history-pack'), 'app.hevalo.zer.500');
      await iap.redeem(adult.id, 'google', plan('history-plan', end), 'app.hevalo.plus.yearly');
      await iap.redeem(other.id, 'apple', receipt('history-other'), 'app.hevalo.zer.100');
      const res = await call(adult, 'GET', '/me/iap/receipts');
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        receipts: [
          { transactionId: `chk_history-pack_${suffix}`, productId: 'app.hevalo.zer.500', platform: 'apple', zer: 500, status: 'granted', createdAt: expect.any(String) },
        ],
        subscriptions: [
          { plan: 'yearly', productId: 'app.hevalo.plus.yearly', platform: 'google', state: 'active', autoRenews: true, expiresAt: end.toISOString(), startedAt: expect.any(String) },
        ],
      });
    });
  });

  describe('a plan', () => {
    it('makes its buyer a member until the store’s end, and a retry changes nothing', async () => {
      const adult = await learner();
      const end = new Date(Date.now() + 30 * DAY);
      const res = await call(adult, 'POST', '/iap/redeem', { platform: 'google', productId: 'app.hevalo.plus.monthly', receipt: plan('member', end) });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        kind: 'plus',
        plan: 'monthly',
        duplicate: false,
        membership: { member: true, via: 'store', until: end.toISOString(), subscription: { plan: 'monthly', state: 'active', autoRenews: true, expiresAt: end.toISOString() } },
      });
      const again = await iap.redeem(adult.id, 'google', plan('member', end), 'app.hevalo.plus.monthly');
      expect(again).toMatchObject({ kind: 'plus', duplicate: true });
      expect((await call(adult, 'GET', '/me/plus')).json()).toMatchObject({ member: true, via: 'store', until: end.toISOString() });
    });

    it('belongs to one account: another cannot redeem the same subscription', async () => {
      const buyer = await learner();
      const other = await learner();
      const end = new Date(Date.now() + 30 * DAY);
      await iap.redeem(buyer.id, 'apple', plan('owned', end), 'app.hevalo.plus.yearly');
      await expect(iap.redeem(other.id, 'apple', plan('owned', end), 'app.hevalo.plus.yearly')).rejects.toMatchObject({ code: 'OTHER_ACCOUNT' });
      expect(await until(other.id)).toBeNull();
    });

    it('refuses a plan the store shared with its buyer’s family, which belongs to the buyer alone', async () => {
      const relative = await learner();
      const end = new Date(Date.now() + 30 * DAY);
      await expect(iap.redeem(relative.id, 'apple', plan('shared', end, { ownershipType: 'family_shared' }), 'app.hevalo.plus.monthly')).rejects.toMatchObject({
        code: 'SHARED_PLAN',
      });
      expect(await until(relative.id)).toBeNull();
    });

    it('renews, lapses and ends on a refund as the store’s notices say', async () => {
      const adult = await learner();
      const first = new Date(Date.now() + 2 * DAY);
      await iap.redeem(adult.id, 'apple', plan('renew', first), 'app.hevalo.plus.monthly');
      const verifier = new StubReceiptVerifier();
      const notice = async (raw: string) => ({ kind: 'subscription' as const, platform: 'apple' as const, receipt: await verifier.verify('apple', raw, 'app.hevalo.plus.monthly') });

      const renewed = new Date(first.getTime() + 30 * DAY);
      await iap.apply([await notice(plan('renew', renewed, { transactionId: `chk_renew2_${suffix}` }))]);
      expect((await until(adult.id))?.toISOString()).toBe(renewed.toISOString());

      await iap.apply([await notice(plan('renew', renewed, { transactionId: `chk_renew2_${suffix}`, state: 'revoked' }))]);
      expect(await until(adult.id)).toBeNull();
      expect(await iap.membership(adult.id)).toMatchObject({ member: false, via: null, subscription: { state: 'revoked' } });
    });

    it('leaves a notice about a subscription nobody redeemed for the app to redeem', async () => {
      const raw = plan('stray', new Date(Date.now() + DAY));
      const stray = await new StubReceiptVerifier().verify('google', raw, 'app.hevalo.plus.monthly');
      await iap.apply([{ kind: 'subscription', platform: 'google', receipt: stray }]);
      const kept = await pool.query(`SELECT 1 FROM plus_subscriptions WHERE subscription_key = $1`, [`sub_stray_${suffix}`]);
      expect(kept.rowCount).toBe(0);
    });

    it('passes over a notice it can never act on, so the store stops sending it, and carries out the rest', async () => {
      const adult = await learner();
      await iap.redeem(adult.id, 'apple', receipt('beside'), 'app.hevalo.zer.500');
      const unknown = await new StubReceiptVerifier().verify('apple', plan('unknown', new Date(Date.now() + DAY)), 'app.hevalo.something.else');
      const applied = await iap.apply([
        { kind: 'subscription', platform: 'apple', receipt: unknown },
        { kind: 'refund', platform: 'apple', transactionId: `chk_beside_${suffix}` },
      ]);
      expect(applied).toBe(1);
      expect(await zer(adult.id)).toBe(0);
    });

    it('a family plan starts its buyer’s family, which covers whoever joins it, and ends with it', async () => {
      const owner = await learner();
      const adult = await learner();
      const end = new Date(Date.now() + 365 * DAY);
      await iap.redeem(owner.id, 'google', plan('family', end), 'app.hevalo.family.yearly');
      const family = await pool.query<{ id: string; plus_until: Date | null }>(`SELECT id, plus_until FROM families WHERE owner_id = $1`, [owner.id]);
      expect(family.rows[0]?.plus_until?.toISOString()).toBe(end.toISOString());
      await pool.query(`INSERT INTO family_members (user_id, family_id, role) VALUES ($1, $2, 'adult')`, [adult.id, family.rows[0]!.id]);
      expect((await until(adult.id))?.toISOString()).toBe(end.toISOString());
      expect(await iap.membership(adult.id)).toMatchObject({ member: true, via: 'family', subscription: null });

      const verifier = new StubReceiptVerifier();
      const lapsed = await verifier.verify('google', plan('family', new Date(Date.now() - DAY), { state: 'expired' }), 'app.hevalo.family.yearly');
      await iap.apply([{ kind: 'subscription', platform: 'google', receipt: lapsed }]);
      expect(await until(adult.id)).toBeNull();
    });

    it('a Play resubscription ends the subscription it replaces', async () => {
      const adult = await learner();
      await iap.redeem(adult.id, 'google', plan('old', new Date(Date.now() + 5 * DAY)), 'app.hevalo.plus.monthly');
      const later = new Date(Date.now() + 365 * DAY);
      await iap.redeem(adult.id, 'google', plan('new', later, { replaces: `sub_old_${suffix}` }), 'app.hevalo.plus.yearly');
      const old = await pool.query<{ state: string }>(`SELECT state FROM plus_subscriptions WHERE subscription_key = $1`, [`sub_old_${suffix}`]);
      expect(old.rows[0]?.state).toBe('expired');
      expect((await until(adult.id))?.toISOString()).toBe(later.toISOString());
    });

    it('asks the store again about a subscription at its end, renewing or ending it', async () => {
      const adult = await learner();
      const soon = new Date(Date.now() + 10 * 60_000);
      await iap.redeem(adult.id, 'apple', plan('sweep', soon), 'app.hevalo.plus.monthly');
      await pool.query(`UPDATE plus_subscriptions SET updated_at = now() - interval '1 day' WHERE subscription_key = $1`, [`sub_sweep_${suffix}`]);
      const renewed = new Date(Date.now() + 31 * DAY);
      const store: ReceiptVerifier = {
        verify: () => Promise.reject(new Error('not asked')),
        refreshSubscription: async (_platform, key): Promise<VerifiedReceipt | null> =>
          key === `sub_sweep_${suffix}` ? new StubReceiptVerifier().verify('apple', plan('sweep', renewed, { transactionId: `chk_sweep2_${suffix}` }), 'app.hevalo.plus.monthly') : null,
      };
      const sweeping = new IapService(pool, wallet, store, config, new FraudService(pool, wallet));
      expect(await sweeping.refreshDue()).toBeGreaterThanOrEqual(1);
      expect((await until(adult.id))?.toISOString()).toBe(renewed.toISOString());
    });
  });

  describe('a sweep with one subscription that cannot be kept', () => {
    it('still ends the others', async () => {
      const [stuck, ended] = [await learner(), await learner()];
      const soon = new Date(Date.now() + 10 * 60_000);
      await iap.redeem(stuck.id, 'apple', plan('stuck', soon), 'app.hevalo.plus.monthly');
      await iap.redeem(ended.id, 'apple', plan('ended', new Date(soon.getTime() + 60_000)), 'app.hevalo.plus.monthly');
      await pool.query(`UPDATE plus_subscriptions SET updated_at = now() - interval '1 day' WHERE subscription_key = ANY($1)`, [[`sub_stuck_${suffix}`, `sub_ended_${suffix}`]]);
      const store: ReceiptVerifier = {
        verify: () => Promise.reject(new Error('not asked')),
        refreshSubscription: async (_platform, key): Promise<VerifiedReceipt | null> => {
          if (key === `sub_ended_${suffix}`) return null;
          if (key !== `sub_stuck_${suffix}`) throw new Error('not this one');
          const receipt = await new StubReceiptVerifier().verify('apple', plan('stuck', soon), 'app.hevalo.plus.monthly');
          return { ...receipt, productId: 'app.hevalo.unknown', subscription: { ...receipt.subscription!, productId: 'app.hevalo.unknown' } };
        },
      };
      const sweeping = new IapService(pool, wallet, store, config, new FraudService(pool, wallet));
      expect(await sweeping.refreshDue()).toBeGreaterThanOrEqual(1);
      expect(await until(ended.id)).toBeNull();
      expect((await until(stuck.id))?.toISOString()).toBe(soon.toISOString());
    });
  });

  describe('a quiet subscription', () => {
    it('is asked about again every few days mid-period, so a refund whose notice was lost still ends it', async () => {
      const adult = await learner();
      const end = new Date(Date.now() + 20 * DAY);
      await iap.redeem(adult.id, 'apple', plan('quiet', end), 'app.hevalo.plus.monthly');
      const store: ReceiptVerifier = {
        verify: () => Promise.reject(new Error('not asked')),
        refreshSubscription: (_platform, key) =>
          key === `sub_quiet_${suffix}`
            ? new StubReceiptVerifier().verify('apple', plan('quiet', end, { state: 'revoked', transactionId: `chk_quiet2_${suffix}` }), 'app.hevalo.plus.monthly')
            : Promise.reject(new Error('not this one')),
      };
      const sweeping = new IapService(pool, wallet, store, config, new FraudService(pool, wallet));
      // asked about a day ago, it waits
      await pool.query(`UPDATE plus_subscriptions SET updated_at = now() - interval '1 day' WHERE subscription_key = $1`, [`sub_quiet_${suffix}`]);
      await sweeping.refreshDue();
      expect((await until(adult.id))?.toISOString()).toBe(end.toISOString());
      await pool.query(`UPDATE plus_subscriptions SET updated_at = now() - interval '4 days' WHERE subscription_key = $1`, [`sub_quiet_${suffix}`]);
      await sweeping.refreshDue();
      expect(await until(adult.id)).toBeNull();
    });
  });

  describe('the store notification address', () => {
    it('refuses a wrong token and answers the right one', async () => {
      const wrong = await app.inject({ method: 'POST', url: '/iap/notifications/apple?token=nope', payload: { signedPayload: 'x.y.z' } });
      expect(wrong.statusCode).toBe(401);
      const right = await app.inject({ method: 'POST', url: `/iap/notifications/google?token=${'n'.repeat(32)}`, payload: { message: { data: 'e30=' } } });
      expect(right.statusCode).toBe(200);
      expect(right.json()).toMatchObject({ applied: 0 });
    });
  });
});
