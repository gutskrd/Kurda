/**
 * Hevalo+ as a gift against real Postgres: bought in the store into the gift bag exactly once, given from the bag under
 * the gift rules and its own, banked while the recipient's plan renews and laid on their membership once it stops, taken
 * back on a refund before or after it is given, its record append-only, and the giver's standing on their profile.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { PLUS_GIFT_MAX_DAYS, PLUS_GIFTS, PLUS_GIFTS_PER_DAY, giftSku, type GiftUserEvent, type PlusMembershipView } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { canonicalPair } from '../friends/pair.js';
import { FraudService } from '../fraud/service.js';
import { FamilyService } from '../family/service.js';
import { WalletService } from '../wallet/service.js';
import { IapService } from '../iap/service.js';
import { StubReceiptVerifier, type IapPlatform, type ReceiptVerifier, type VerifiedReceipt } from '../iap/verifier.js';
import { exportGifts } from '../gifts/gdpr.js';
import { makeLearner } from '../test/progress.js';
import { settleEveryone } from './gift-time.js';
import { MembersBoxService } from './members-box.js';

const DATABASE_URL = process.env.DATABASE_URL;
const DAY = 86_400_000;
const MONTH = PLUS_GIFTS[0]!;
const YEAR = PLUS_GIFTS[1]!;

interface Account {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL)('Hevalo+ as a gift (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  let iap: IapService;
  const suffix = Date.now().toString(36);
  let n = 0;
  let ipCount = 0;
  let keys = 0;

  const person = async (age: number | null = 30): Promise<Account> => {
    const who = await makeLearner(pool, `pg${n++}${suffix}`, { age });
    return { id: who.id, token: await issueAccessToken(config, { sub: who.id, ver: 0 }) };
  };
  const befriend = async (a: Account, b: Account, hoursAgo = 48): Promise<void> => {
    const { lo, hi } = canonicalPair(a.id, b.id);
    await pool.query(
      `INSERT INTO friendships (user_lo, user_hi, status, requested_by, created_at, responded_at)
       VALUES ($1, $2, 'accepted', $3, now() - make_interval(hours => $4), now() - make_interval(hours => $4))
       ON CONFLICT (user_lo, user_hi) DO UPDATE SET status = 'accepted', created_at = EXCLUDED.created_at, responded_at = EXCLUDED.responded_at`,
      [lo, hi, a.id, hoursAgo],
    );
  };
  const call = (method: 'GET' | 'POST', url: string, who: Account, payload?: object) =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${who.token}` },
      ...(payload ? { payload } : {}),
      remoteAddress: `10.181.${Math.floor(++ipCount / 250)}.${(ipCount % 250) + 1}`,
    });
  const receipt = (tag: string, extra: Record<string, unknown> = {}) => JSON.stringify({ transactionId: `pg_${tag}_${suffix}`, environment: 'production', ...extra });
  let bought = 0;
  /** A Hevalo+ gift bought in the store and redeemed by the app, as the route answers it. */
  const buy = async (who: Account, gift = MONTH, tag = `b${bought++}`) => call('POST', '/iap/redeem', who, { platform: 'apple', productId: gift.storeId, receipt: receipt(tag) });
  const give = (from: Account, to: Account, gift = MONTH, extra: Record<string, unknown> = {}) =>
    call('POST', '/gifts', from, { sku: gift.sku, toUserIds: [to.id], chat: { kind: 'dm', userId: to.id }, idempotencyKey: `pg-${suffix}-${++keys}`, fromBag: true, ...extra });
  const bagOf = async (who: Account): Promise<Record<string, number>> =>
    Object.fromEntries((await pool.query<{ sku: string; count: number }>(`SELECT sku, count FROM gift_bag WHERE user_id = $1`, [who.id])).rows.map((r) => [r.sku, r.count]));
  const premiumUntil = async (who: Account): Promise<Date | null> =>
    (await pool.query<{ premium_until: Date | null }>(`SELECT premium_until FROM users WHERE id = $1`, [who.id])).rows[0]!.premium_until;
  const plusOf = async (who: Account): Promise<PlusMembershipView> => (await call('GET', '/me/plus', who)).json();
  const events = async (who: Account) =>
    (await pool.query<{ kind: string; ms: string }>(`SELECT kind, ms FROM plus_gift_events WHERE user_id = $1 ORDER BY id`, [who.id])).rows.map((r) => [r.kind, Number(r.ms)]);
  const near = (at: Date | string | null, expected: number, slackMs = 60_000) => {
    expect(at).not.toBeNull();
    expect(Math.abs(new Date(at!).getTime() - expected)).toBeLessThan(slackMs);
  };
  /** A store subscription of the person's own, kept as the store confirmed it. */
  const subscribe = async (who: Account, tag: string, opts: { until: Date; autoRenews: boolean; state?: string; productId?: string }) => {
    const verified = await new StubReceiptVerifier().verify(
      'apple',
      receipt(tag, { key: `sub_${tag}_${suffix}`, expiresAt: opts.until.toISOString(), autoRenews: opts.autoRenews, state: opts.state ?? 'active' }),
      opts.productId ?? 'app.hevalo.plus.monthly',
    );
    await iap.subscriptions.keep('apple', verified, who.id);
    return verified;
  };
  /** A friend who has a Hevalo+ gift of each kind asked for in their bag. */
  const giverWith = async (gifts: Array<typeof MONTH> = [MONTH]): Promise<Account> => {
    const giver = await person();
    for (const gift of gifts) expect((await buy(giver, gift)).statusCode).toBe(200);
    return giver;
  };
  const friends = async (giver: Account, age: number | null = 30): Promise<Account> => {
    const them = await person(age);
    await befriend(giver, them);
    return them;
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    iap = new IapService(pool, wallet, new StubReceiptVerifier(), config, new FraudService(pool, wallet));
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(app.realtime, 'notifyUser').mockResolvedValue(undefined);
    vi.spyOn(app.realtime, 'publish').mockResolvedValue(undefined);
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE $1`, [`pg%${suffix}@it.kurda.app`]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  describe('bought in the store', () => {
    it('lands in the buyer’s gift bag, its receipt kept with no Zêr and the purchase recorded', async () => {
      const buyer = await person();
      const res = await buy(buyer, YEAR, 'land');
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ kind: 'plus_gift', gift: 'year', duplicate: false, bag: [{ sku: YEAR.sku, count: 1 }] });
      expect(await bagOf(buyer)).toEqual({ [YEAR.sku]: 1 });
      expect((await call('GET', '/me/iap/receipts', buyer)).json().receipts).toMatchObject([{ productId: YEAR.storeId, zer: 0, status: 'granted' }]);
      expect(await events(buyer)).toEqual([['bought', YEAR.days * DAY]]);
      expect((await wallet.balances(buyer.id)).zer).toBe(0);
      // bought, not earned: the five a day earned from moments are untouched
      const today = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM gift_bag_grants WHERE user_id = $1 AND source NOT IN ('bundle', 'plus')`, [buyer.id]);
      expect(today.rows[0]!.n).toBe(0);
    });

    it('lands once however often the same transaction is redeemed, even twice at once', async () => {
      const buyer = await person();
      const [a, b] = await Promise.all([buy(buyer, MONTH, 'twice'), buy(buyer, MONTH, 'twice')]);
      expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
      expect([a.json().duplicate, b.json().duplicate].sort()).toEqual([false, true]);
      const again = await buy(buyer, MONTH, 'twice');
      expect(again.json()).toMatchObject({ kind: 'plus_gift', duplicate: true, bag: [{ sku: MONTH.sku, count: 1 }] });
      const rows = await pool.query(`SELECT 1 FROM plus_gifts WHERE transaction_id = $1`, [`pg_twice_${suffix}`]);
      expect(rows.rowCount).toBe(1);
    });

    it('lands for one account only when two race the same transaction, and the other is refused', async () => {
      const [first, second] = [await person(), await person()];
      const answers = await Promise.all([buy(first, MONTH, 'race'), buy(second, MONTH, 'race')]);
      expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 409]);
      expect(answers.find((r) => r.statusCode === 409)!.json()).toMatchObject({ code: 'OTHER_ACCOUNT' });
      const bags = [await bagOf(first), await bagOf(second)];
      expect(bags.filter((bag) => bag[MONTH.sku] === 1)).toHaveLength(1);
      expect(bags.filter((bag) => Object.keys(bag).length === 0)).toHaveLength(1);
      expect((await pool.query(`SELECT 1 FROM plus_gifts WHERE transaction_id = $1`, [`pg_race_${suffix}`])).rowCount).toBe(1);
    });

    it('takes what was bought from the store’s verified transaction, never from what the app says', async () => {
      const buyer = await person();
      // the app claims the year; the store says the month was bought
      const store: ReceiptVerifier = {
        verify: async (_p: IapPlatform, token: string): Promise<VerifiedReceipt> => ({
          valid: true,
          transactionId: JSON.parse(token).transactionId as string,
          productId: MONTH.storeId,
          environment: 'production',
          ownershipType: 'purchased',
          quantity: 1,
        }),
      };
      const honest = new IapService(pool, wallet, store, config, new FraudService(pool, wallet));
      const answer = await honest.redeem(buyer.id, 'apple', receipt('claimed'), YEAR.storeId);
      expect(answer).toMatchObject({ kind: 'plus_gift', gift: 'month' });
      expect(await bagOf(buyer)).toEqual({ [MONTH.sku]: 1 });
    });

    it('is bought one at a time, so a purchase of several never becomes one gift', async () => {
      const buyer = await person();
      await expect(iap.redeem(buyer.id, 'apple', receipt('several', { quantity: 3 }), MONTH.storeId)).rejects.toMatchObject({ code: 'BAD_QUANTITY' });
      expect(await bagOf(buyer)).toEqual({});
      expect((await pool.query(`SELECT 1 FROM iap_receipts WHERE transaction_id = $1`, [`pg_several_${suffix}`])).rowCount).toBe(0);
    });

    it('is redeemed only by someone the checkout lets buy', async () => {
      for (const age of [15, null]) {
        const res = await buy(await person(age), MONTH, `young${age}`);
        expect(res.statusCode).toBe(403);
        expect(res.json()).toMatchObject({ code: 'PURCHASE_NOT_ALLOWED', details: { reason: 'age' } });
      }
    });

    it('is never bought or given for Zêr', async () => {
      const giver = await person();
      const friend = await friends(giver);
      await wallet.credit({ userId: giver.id, currency: 'zer', amount: 100_000, reason: 'admin_adjustment' });
      const shop = await call('POST', '/shop/purchase', giver, { sku: MONTH.sku, idempotencyKey: `pg-${suffix}-shop` });
      expect(shop.statusCode).toBeGreaterThanOrEqual(400);
      const paid = await give(giver, friend, MONTH, { fromBag: false });
      expect(paid.statusCode).toBe(409);
      expect(paid.json()).toMatchObject({ code: 'PLUS_GIFT_FROM_BAG' });
      const shopGift = await call('POST', '/shop/gift', giver, { sku: MONTH.sku, toUserId: friend.id, idempotencyKey: `pg-${suffix}-shopgift` });
      expect(shopGift.json()).toMatchObject({ code: 'PLUS_GIFT_FROM_BAG' });
      expect((await wallet.balances(giver.id)).zer).toBe(100_000);
      // the gift sheet's shelf of Zêr gifts never lists it
      const sheet = (await call('GET', `/gifts/catalog?to=${friend.id}`, giver)).json();
      expect(sheet.items.map((i: { sku: string }) => i.sku)).not.toContain(MONTH.sku);
    });
  });

  describe('given from the bag', () => {
    it('runs at once for a friend no plan covers, marked as Hevalo+ in the card and the notice', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      const pushed = vi.spyOn(app.realtime, 'notifyUser');
      const res = await give(giver, friend);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ sent: [friend.id], skipped: [] });
      expect(await bagOf(giver)).toEqual({});
      near(await premiumUntil(friend), Date.now() + MONTH.days * DAY);
      const plus = await plusOf(friend);
      expect(plus).toMatchObject({ member: true, via: 'gift', gifts: { bankedDays: 0, gifts: [{ gift: 'month', days: 30, state: 'running', daysLeft: 30 }] } });
      expect(plus.gifts!.gifts[0]!.from).toMatchObject({ userId: giver.id });
      const received = pushed.mock.calls.map((c) => c[1] as GiftUserEvent).find((e) => e.type === 'gift_received');
      expect(received).toMatchObject({ card: { sku: MONTH.sku, plus: 'month', tier: 'legendary' }, plus: { gift: 'month', days: 30, state: 'running' } });
      const notice = await pool.query<{ title: string; body: string; data: Record<string, string> }>(
        `SELECT title, body, data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'gift'`,
        [friend.id],
      );
      expect(notice.rows[0]).toMatchObject({ title: 'Hevalo+ for you', data: { plus: 'month', plusDays: '30', plusState: 'running', fromUserId: giver.id } });
      expect(notice.rows[0]!.body).toContain('It has started.');
      // the record says to whom and how much, and no entitlement is made of it
      expect(await events(friend)).toEqual([['given', MONTH.days * DAY]]);
      expect((await pool.query(`SELECT 1 FROM user_entitlements WHERE user_id = $1 AND sku = $2`, [friend.id, MONTH.sku])).rowCount).toBe(0);
    });

    it('waits behind time a grant already gives, so no gifted day is wasted', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      const granted = new Date(Date.now() + 10 * DAY);
      await pool.query(`UPDATE users SET premium_until = $2 WHERE id = $1`, [friend.id, granted]);
      expect((await give(giver, friend)).statusCode).toBe(200);
      near(await premiumUntil(friend), granted.getTime() + MONTH.days * DAY, 1000);
      expect((await plusOf(friend)).gifts!.gifts[0]).toMatchObject({ state: 'waiting', startsAt: granted.toISOString() });
    });

    it('is banked while the friend’s own plan renews, and starts where the plan ends once renewal is switched off', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      const renews = new Date(Date.now() + 12 * DAY);
      await subscribe(friend, 'renewing', { until: renews, autoRenews: true });
      expect((await give(giver, friend)).statusCode).toBe(200);
      expect(await premiumUntil(friend)).toBeNull();
      expect((await plusOf(friend)).gifts).toMatchObject({ bankedDays: 30, runningUntil: null, gifts: [{ state: 'banked', startsAt: null }] });
      const notice = await pool.query<{ data: Record<string, string> }>(`SELECT data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'gift'`, [friend.id]);
      expect(notice.rows[0]!.data).toMatchObject({ plus: 'month', plusState: 'banked' });

      // renewal switched off: the gift is laid where the paid month ends
      await subscribe(friend, 'renewing', { until: renews, autoRenews: false, state: 'canceled' });
      near(await premiumUntil(friend), renews.getTime() + MONTH.days * DAY, 1000);
      expect((await plusOf(friend)).gifts!.gifts[0]).toMatchObject({ state: 'waiting', startsAt: renews.toISOString() });

      // and back on: kept again, and premium_until is what it was before
      await subscribe(friend, 'renewing', { until: renews, autoRenews: true });
      expect(await premiumUntil(friend)).toBeNull();
      expect((await plusOf(friend)).gifts!.bankedDays).toBe(30);

      // the subscription lapses: the gift starts now
      await iap.subscriptions.lapse('apple', `sub_renewing_${suffix}`);
      near(await premiumUntil(friend), Date.now() + MONTH.days * DAY);
      expect((await plusOf(friend)).gifts!.gifts[0]).toMatchObject({ state: 'running' });
    });

    it('puts what is left of a running gift back in the bank when the friend starts a plan of their own', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      expect((await give(giver, friend)).statusCode).toBe(200);
      // ten days of it ran
      await pool.query(
        `UPDATE plus_gifts SET starts_at = starts_at - interval '10 days', ends_at = ends_at - interval '10 days' WHERE recipient_id = $1`,
        [friend.id],
      );
      await pool.query(`UPDATE users SET premium_until = premium_until - interval '10 days' WHERE id = $1`, [friend.id]);
      await subscribe(friend, 'bought-later', { until: new Date(Date.now() + 30 * DAY), autoRenews: true });
      const time = (await plusOf(friend)).gifts!;
      expect(time.bankedDays).toBe(20);
      const row = await pool.query<{ used_ms: string; banked_ms: string }>(`SELECT used_ms, banked_ms FROM plus_gifts WHERE recipient_id = $1`, [friend.id]);
      expect(Math.round(Number(row.rows[0]!.used_ms) / DAY)).toBe(10);
      expect(Math.round(Number(row.rows[0]!.banked_ms) / DAY)).toBe(20);
    });

    it('is banked under a family plan that renews, and starts when its member leaves the family', async () => {
      const owner = await person(40);
      await iap.redeem(owner.id, 'apple', receipt('family', { key: `sub_family_${suffix}`, expiresAt: new Date(Date.now() + 200 * DAY).toISOString() }), 'app.hevalo.family.yearly');
      const families = new FamilyService(pool);
      const member = await person(35);
      await families.join(member.id, (await families.createInvite(owner.id)).code);
      const giver = await giverWith([MONTH]);
      await befriend(giver, member);
      expect((await give(giver, member)).statusCode).toBe(200);
      expect((await plusOf(member)).gifts).toMatchObject({ bankedDays: 30 });
      await families.leave(member.id);
      near(await premiumUntil(member), Date.now() + MONTH.days * DAY);
      expect((await plusOf(member)).gifts!.gifts[0]).toMatchObject({ state: 'running' });
    });

    it('is refused past two years of gifted time waiting for one person, and stays in the bag', async () => {
      const giver = await giverWith([YEAR, YEAR, MONTH]);
      const friend = await friends(giver);
      expect((await give(giver, friend, YEAR)).statusCode).toBe(200);
      expect((await give(giver, friend, YEAR)).statusCode).toBe(200);
      const over = await give(giver, friend, MONTH);
      expect(over.statusCode).toBe(409);
      expect(over.json()).toMatchObject({ code: 'PLUS_GIFT_FULL', details: { maxDays: PLUS_GIFT_MAX_DAYS } });
      expect(await bagOf(giver)).toEqual({ [MONTH.sku]: 1 });
      const sheet = (await call('GET', `/gifts/catalog?to=${friend.id}`, giver)).json();
      expect(sheet.plus).toMatchObject({ bag: [{ sku: MONTH.sku, count: 1 }], hold: 'full', fits: [] });
    });

    it('never goes to a child’s profile', async () => {
      const giver = await giverWith([MONTH]);
      const child = await friends(giver);
      await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [child.id]);
      const res = await give(giver, child);
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'PLUS_GIFT_NOT_ALLOWED' });
      expect(await bagOf(giver)).toEqual({ [MONTH.sku]: 1 });
    });

    it('goes to someone under 18 or of unknown age only from their own parent', async () => {
      const giver = await giverWith([MONTH, MONTH]);
      for (const age of [15, null]) {
        const young = await friends(giver, age);
        const res = await give(giver, young);
        expect(res.statusCode).toBe(403);
        expect(res.json()).toMatchObject({ code: 'PLUS_GIFT_NOT_ALLOWED' });
      }
      expect(await bagOf(giver)).toEqual({ [MONTH.sku]: 2 });
      const sheet = (await call('GET', `/gifts/catalog?to=${(await friends(giver, 16)).id}`, giver)).json();
      expect(sheet.plus).toMatchObject({ hold: 'not_allowed' });
    });

    it('is offered on the gift sheet with its picture, and to a known adult with none in the bag as well', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      const sheet = (await call('GET', `/gifts/catalog?to=${friend.id}`, giver)).json();
      expect(sheet.plus).toMatchObject({ bag: [{ sku: MONTH.sku, name: MONTH.name, count: 1, assetUrl: '/cosmetics/gifts/made-35-plus-month.png' }], hold: null, fits: ['month', 'year'] });
      // a known adult with an empty bag learns whether one bought in the app could go to this friend
      const adult = await person();
      await befriend(adult, friend);
      expect((await call('GET', `/gifts/catalog?to=${friend.id}`, adult)).json().plus).toEqual({ bag: [], hold: null, fits: ['month', 'year'], leftToday: PLUS_GIFTS_PER_DAY });
      const young = await friends(adult, 15);
      expect((await call('GET', `/gifts/catalog?to=${young.id}`, adult)).json().plus).toMatchObject({ bag: [], hold: 'not_allowed', fits: [] });
      // someone who is not known to be an adult is told nothing about Hevalo+ they do not hold
      const teen = await person(16);
      await befriend(teen, friend);
      expect((await call('GET', `/gifts/catalog?to=${friend.id}`, teen)).json().plus).toBeUndefined();
      // once given, the card shows the same picture
      const res = await give(giver, friend);
      expect(res.statusCode).toBe(200);
      const card = (await call('GET', `/gifts/batches/${res.json().batchId}`, friend)).json().card;
      expect(card).toMatchObject({ plus: 'month', assetUrl: '/cosmetics/gifts/made-35-plus-month.png' });
    });

    it('goes from a parent to their teen', async () => {
      const parent = await giverWith([MONTH]);
      const teen = await friends(parent, 15);
      await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parent.id, teen.id]);
      const res = await give(parent, teen);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ sent: [teen.id] });
      near(await premiumUntil(teen), Date.now() + MONTH.days * DAY);
    });

    it('goes at most five times a day from one giver', async () => {
      const giver = await giverWith(Array.from({ length: PLUS_GIFTS_PER_DAY + 1 }, () => MONTH));
      for (let i = 0; i < PLUS_GIFTS_PER_DAY; i++) expect((await give(giver, await friends(giver))).statusCode).toBe(200);
      const sixth = await give(giver, await friends(giver));
      expect(sixth.statusCode).toBe(429);
      expect(sixth.json()).toMatchObject({ code: 'PLUS_GIFT_DAY_LIMIT' });
      expect(await bagOf(giver)).toEqual({ [MONTH.sku]: 1 });
    });

    it('is given once under a double tap or a retry, never twice and never lost', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      const taps = await Promise.all([give(giver, friend), give(giver, friend)]);
      expect(taps.map((r) => r.statusCode).sort()).toEqual([200, 409]);
      expect(taps.find((r) => r.statusCode === 409)!.json()).toMatchObject({ code: 'BAG_EMPTY' });
      const key = `pg-${suffix}-retry`;
      const second = await giverWith([MONTH]);
      await befriend(second, friend);
      const first = await give(second, friend, MONTH, { idempotencyKey: key });
      const retry = await give(second, friend, MONTH, { idempotencyKey: key });
      expect([first.statusCode, retry.statusCode]).toEqual([200, 200]);
      expect(retry.json()).toMatchObject({ batchId: first.json().batchId, sent: [friend.id] });
      expect(await events(friend)).toEqual([
        ['given', MONTH.days * DAY],
        ['given', MONTH.days * DAY],
      ]);
      near(await premiumUntil(friend), Date.now() + 2 * MONTH.days * DAY);
    });

    it('goes to one friend at a time, in a chat', async () => {
      const giver = await giverWith([MONTH]);
      const [a, b] = [await friends(giver), await friends(giver)];
      const several = await call('POST', '/gifts', giver, {
        sku: MONTH.sku,
        toUserIds: [a.id, b.id],
        chat: { kind: 'dm', userId: a.id },
        idempotencyKey: `pg-${suffix}-several`,
        fromBag: true,
      });
      expect(several.statusCode).toBe(400);
      expect((await give(giver, a, MONTH, { quantity: 2 })).json()).toMatchObject({ code: 'BAD_QUANTITY' });
    });
  });

  describe('refunded by the store', () => {
    it('leaves the bag when it was never given, and takes no Zêr', async () => {
      const giver = await giverWith([MONTH]);
      await wallet.credit({ userId: giver.id, currency: 'zer', amount: 500, reason: 'admin_adjustment' });
      const tx = (await pool.query<{ transaction_id: string }>(`SELECT transaction_id FROM plus_gifts WHERE buyer_id = $1`, [giver.id])).rows[0]!.transaction_id;
      expect(await iap.refund('apple', tx)).toEqual({ found: true, clawedBack: 0 });
      expect(await iap.refund('apple', tx)).toEqual({ found: true, clawedBack: 0 });
      expect(await bagOf(giver)).toEqual({});
      expect((await wallet.balances(giver.id)).zer).toBe(500);
      expect(await events(giver)).toEqual([
        ['bought', MONTH.days * DAY],
        ['refunded', 0],
      ]);
      const friend = await friends(giver);
      expect((await give(giver, friend)).json()).toMatchObject({ code: 'BAG_EMPTY' });
    });

    it('takes back from the recipient what is unused once it was given, and records it', async () => {
      const giver = await giverWith([MONTH, MONTH]);
      const friend = await friends(giver);
      await wallet.credit({ userId: friend.id, currency: 'zer', amount: 300, reason: 'admin_adjustment' });
      expect((await give(giver, friend)).statusCode).toBe(200);
      expect((await give(giver, friend)).statusCode).toBe(200);
      const [first] = (await pool.query<{ transaction_id: string }>(`SELECT transaction_id FROM plus_gifts WHERE buyer_id = $1 ORDER BY given_at`, [giver.id])).rows;
      await iap.refund('apple', first!.transaction_id);
      // the first month comes off; the second moves up to start now
      near(await premiumUntil(friend), Date.now() + MONTH.days * DAY);
      const time = (await plusOf(friend)).gifts!;
      expect(time.gifts).toHaveLength(1);
      expect(time.gifts[0]).toMatchObject({ state: 'running', daysLeft: 30 });
      const taken = (await events(friend)).find(([kind]) => kind === 'taken_back');
      expect(Math.abs(Number(taken![1]) - MONTH.days * DAY)).toBeLessThan(60_000);
      expect((await wallet.balances(friend.id)).zer).toBe(300);
      // a refunded gift counts for nobody's standing
      const standing = (await call('GET', `/users/${giver.id}/collection`, giver)).json().standing;
      expect(standing).toMatchObject({ plusGiven: 1, given: 1 });
    });

    it('is refused when the store refunded it before it was ever redeemed', async () => {
      const buyer = await person();
      const tag = `early${bought++}`;
      expect(await iap.refund('apple', `pg_${tag}_${suffix}`)).toEqual({ found: false, clawedBack: 0 });
      const res = await buy(buyer, MONTH, tag);
      expect(res.json()).toMatchObject({ code: 'INVALID_RECEIPT' });
      expect(await bagOf(buyer)).toEqual({});
    });

    it('pauses the buyer for a review when it is refunded after it was given', async () => {
      const giver = await giverWith([MONTH, MONTH]);
      const friend = await friends(giver);
      expect((await give(giver, friend)).statusCode).toBe(200);
      const held = async () => (await pool.query(`SELECT 1 FROM account_holds WHERE user_id = $1`, [giver.id])).rowCount;
      // one still in the bag comes back without a review
      const txs = (await pool.query<{ transaction_id: string; state: string }>(`SELECT transaction_id, state FROM plus_gifts WHERE buyer_id = $1`, [giver.id])).rows;
      await iap.refund('apple', txs.find((g) => g.state === 'bag')!.transaction_id);
      expect(await held()).toBe(0);
      await iap.refund('apple', txs.find((g) => g.state !== 'bag')!.transaction_id);
      expect(await held()).toBe(1);
      expect((await give(giver, friend)).statusCode).not.toBe(200);
    });

    it('takes back the members’ box its time opened, and pauses the giver for the box Zêr already spent', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      expect((await give(giver, friend)).statusCode).toBe(200);
      expect(await new MembersBoxService(pool, wallet).ensure(friend.id)).toBe(true);
      await wallet.debit({ userId: friend.id, currency: 'zer', amount: 250, reason: 'shop_purchase', idempotencyKey: `pg-box-spend-${suffix}` });
      const tx = (await pool.query<{ transaction_id: string }>(`SELECT transaction_id FROM plus_gifts WHERE buyer_id = $1`, [giver.id])).rows[0]!.transaction_id;
      await iap.refund('apple', tx);
      expect((await wallet.balances(friend.id)).zer).toBe(0);
      const review = await pool.query<{ evidence: { boxZerOwed: number } }>(`SELECT evidence FROM fraud_reviews WHERE user_id = $1`, [giver.id]);
      expect(review.rows.map((r) => r.evidence.boxZerOwed)).toEqual([250]);
    });

    it('takes back a gift still banked under a renewing plan from the bank', async () => {
      const giver = await giverWith([YEAR]);
      const friend = await friends(giver);
      await subscribe(friend, 'banked-refund', { until: new Date(Date.now() + 20 * DAY), autoRenews: true });
      expect((await give(giver, friend, YEAR)).statusCode).toBe(200);
      const tx = (await pool.query<{ transaction_id: string }>(`SELECT transaction_id FROM plus_gifts WHERE buyer_id = $1`, [giver.id])).rows[0]!.transaction_id;
      await iap.refund('apple', tx);
      expect((await plusOf(friend)).gifts).toEqual({ bankedDays: 0, runningUntil: null, gifts: [] });
      expect(await events(friend)).toEqual([
        ['given', YEAR.days * DAY],
        ['taken_back', YEAR.days * DAY],
      ]);
    });

    it('never takes back time already used', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      expect((await give(giver, friend)).statusCode).toBe(200);
      // the whole month ran
      await pool.query(
        `UPDATE plus_gifts SET starts_at = starts_at - interval '40 days', ends_at = ends_at - interval '40 days' WHERE recipient_id = $1`,
        [friend.id],
      );
      const ran = new Date(Date.now() - 10 * DAY);
      await pool.query(`UPDATE users SET premium_until = $2 WHERE id = $1`, [friend.id, ran]);
      const tx = (await pool.query<{ transaction_id: string }>(`SELECT transaction_id FROM plus_gifts WHERE buyer_id = $1`, [giver.id])).rows[0]!.transaction_id;
      await iap.refund('apple', tx);
      expect((await premiumUntil(friend))!.getTime()).toBe(ran.getTime());
      expect(await events(friend)).toEqual([
        ['given', MONTH.days * DAY],
        ['taken_back', 0],
      ]);
    });
  });

  describe('the record', () => {
    it('is append-only', async () => {
      const buyer = await giverWith([MONTH]);
      await expect(pool.query(`UPDATE plus_gift_events SET ms = 0 WHERE user_id = $1`, [buyer.id])).rejects.toThrow(/append-only/);
      await expect(pool.query(`DELETE FROM plus_gift_events WHERE user_id = $1`, [buyer.id])).rejects.toThrow(/append-only/);
    });

    it('keeps one gift per store transaction, whatever writes it', async () => {
      const buyer = await giverWith([MONTH]);
      const row = (await pool.query<{ platform: string; transaction_id: string }>(`SELECT platform, transaction_id FROM plus_gifts WHERE buyer_id = $1`, [buyer.id])).rows[0]!;
      await expect(
        pool.query(`INSERT INTO plus_gifts (buyer_id, platform, transaction_id, product_id, sku, days) VALUES ($1, $2, $3, $4, $5, 30)`, [
          buyer.id,
          row.platform,
          row.transaction_id,
          MONTH.storeId,
          MONTH.sku,
        ]),
      ).rejects.toThrow(/plus_gifts_one_per_transaction/);
    });

    it('is in the giver’s and the recipient’s data export', async () => {
      const giver = await giverWith([MONTH, YEAR]);
      const friend = await friends(giver);
      expect((await give(giver, friend)).statusCode).toBe(200);
      const theirs = await exportGifts(pool, giver.id);
      expect(theirs.plus.bought).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ product: MONTH.storeId, state: 'given', days: 30 }),
          expect.objectContaining({ product: YEAR.storeId, state: 'bag', to: null }),
        ]),
      );
      const mine = await exportGifts(pool, friend.id);
      expect(mine.plus.received).toEqual([expect.objectContaining({ product: MONTH.storeId, state: 'given', takenBackDays: 0 })]);
      expect(mine.received).toEqual([expect.objectContaining({ sku: MONTH.sku })]);
    });

    it('is laid out again by the daily safety net when a renewal stopped without a notice', async () => {
      const giver = await giverWith([MONTH]);
      const friend = await friends(giver);
      await subscribe(friend, 'silent', { until: new Date(Date.now() + 5 * DAY), autoRenews: true });
      expect((await give(giver, friend)).statusCode).toBe(200);
      // the paid month ended and no notice came
      await pool.query(`UPDATE plus_subscriptions SET expires_at = now() - interval '1 hour' WHERE user_id = $1`, [friend.id]);
      await pool.query(`UPDATE users SET plus_store_until = now() - interval '1 hour' WHERE id = $1`, [friend.id]);
      expect(await settleEveryone(pool)).toMatchObject({ failed: 0 });
      near(await premiumUntil(friend), Date.now() + MONTH.days * DAY);
    });
  });

  describe('only its owner', () => {
    it('acts on a bag, a gift or a receipt, and only once signed in', async () => {
      const owner = await giverWith([MONTH]);
      const friend = await friends(owner);
      const stranger = await person();
      await befriend(stranger, friend);
      // naming someone else's gift gives nothing: a send only ever takes from the sender's own bag
      const taken = await give(stranger, friend);
      expect(taken.statusCode).toBe(409);
      expect(taken.json()).toMatchObject({ code: 'BAG_EMPTY' });
      expect(await bagOf(owner)).toEqual({ [MONTH.sku]: 1 });
      expect((await call('GET', '/me/iap/receipts', stranger)).json().receipts).toEqual([]);
      expect((await plusOf(stranger)).gifts).toEqual({ bankedDays: 0, runningUntil: null, gifts: [] });
      const asks: Array<{ method: 'GET' | 'POST'; url: string; payload?: object }> = [
        { method: 'POST', url: '/iap/redeem', payload: { platform: 'apple', productId: MONTH.storeId, receipt: receipt('signed-out') } },
        { method: 'GET', url: '/me/plus' },
        { method: 'GET', url: '/me/iap/receipts' },
        {
          method: 'POST',
          url: '/gifts',
          payload: { sku: MONTH.sku, toUserIds: [friend.id], chat: { kind: 'dm', userId: friend.id }, idempotencyKey: `pg-${suffix}-signed-out`, fromBag: true },
        },
        { method: 'GET', url: '/gifts/bag' },
      ];
      for (const ask of asks) {
        const res = await app.inject({ ...ask, remoteAddress: `10.182.0.${(++ipCount % 250) + 1}` });
        expect(res.statusCode).toBe(401);
      }
      expect(await bagOf(owner)).toEqual({ [MONTH.sku]: 1 });
    });
  });

  describe('standing on a profile', () => {
    it('counts gifts and people given to, Hevalo+ among them, and names top givers only to those who may see them', async () => {
      const giver = await giverWith([MONTH]);
      const [a, b] = [await friends(giver), await friends(giver)];
      await wallet.credit({ userId: giver.id, currency: 'zer', amount: 1_000, reason: 'admin_adjustment' });
      const cay = giftSku('cay');
      expect(
        (await call('POST', '/gifts', giver, { sku: cay, quantity: 2, toUserIds: [a.id], chat: { kind: 'dm', userId: a.id }, idempotencyKey: `pg-${suffix}-cay` })).statusCode,
      ).toBe(200);
      expect((await give(giver, b)).statusCode).toBe(200);
      const viewer = await person();
      const standing = (await call('GET', `/users/${giver.id}/collection`, viewer)).json().standing;
      expect(standing).toMatchObject({ given: 3, givenTo: 2, plusGiven: 1, receivedFrom: 0, topGivers: [] });

      // a teen who gave to b is counted, but named only to their friends
      const teen = await person(15);
      await befriend(teen, b);
      await wallet.credit({ userId: teen.id, currency: 'zer', amount: 100, reason: 'admin_adjustment' });
      expect((await call('POST', '/gifts', teen, { sku: cay, toUserIds: [b.id], chat: { kind: 'dm', userId: b.id }, idempotencyKey: `pg-${suffix}-teen` })).statusCode).toBe(200);
      const seen = (await call('GET', `/users/${b.id}/collection`, viewer)).json().standing;
      expect(seen).toMatchObject({ receivedFrom: 2, topGivers: [{ person: { id: giver.id }, count: 1 }] });
      const own = (await call('GET', `/users/${b.id}/collection`, b)).json().standing;
      expect(own.topGivers.map((t: { person: { id: string } }) => t.person.id).sort()).toEqual([giver.id, teen.id].sort());
    });
  });
});
