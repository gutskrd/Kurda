/**
 * The parent's purchases switch at every spend of Zêr, against real Postgres and Redis: a teen whose parent switched
 * purchases off is refused buying from the shop, a bundle, a gift from Zêr or from the bag, a garden decoration,
 * tiles or look, and another letter bird for Zêr, while gems still pay and a member's free gift still goes. A teen left free, or not supervised,
 * spends as before.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { FREE_GIFT_SKU, GEWHER_PER_ZER, LETTER_BIRD_PRICE, giftSku, letterBirdOf, themeZerPrice, zerPriceOf } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { bornYearsAgo } from '../test/age.js';
import { canonicalPair } from '../friends/pair.js';
import { grantBagGiftWithin } from '../gifts/bag.js';
import { MembersBoxService } from '../plus/members-box.js';
import { ShopService } from '../shop/service.js';
import { WalletService } from '../wallet/service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface Person {
  id: string;
  token: string;
}

const CAY = giftSku('cay');

describe.skipIf(!DATABASE_URL || !REDIS_URL)('the purchases switch at every spend of Zêr (integration)', () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  const ITEM = `pp_frame_${suffix}`;
  const HILL = `pp_bg_${suffix}`;
  let seq = 0;
  let ipCount = 0;
  const ip = (): string => `10.164.${Math.floor(++ipCount / 250) % 250}.${(ipCount % 250) + 1}`;

  const person = async (years: number): Promise<Person> => {
    const n = seq++;
    const birth = bornYearsAgo(years);
    const r = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username, birth_year, birth_month, email_verified_at, timezone) VALUES ($1, $2, $3, $4, now(), 'UTC') RETURNING id`,
      [`pp${n}_${suffix}@it.kurda.app`, `pp${n}_${suffix}`, birth.birthYear, birth.birthMonth],
    );
    const id = r.rows[0]!.id;
    await wallet.credit({ userId: id, currency: 'zer', amount: 5_000, reason: 'admin_adjustment' });
    await wallet.credit({ userId: id, currency: 'gewher', amount: 50_000, reason: 'admin_adjustment' });
    return { id, token: await issueAccessToken(config, { sub: id, ver: 0 }) };
  };

  /** A teen under a parent, with every other switch on and purchases as given. */
  const supervised = async (purchases: boolean): Promise<Person> => {
    const teen = await person(15);
    const parent = await person(40);
    await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parent.id, teen.id]);
    await pool.query(
      `INSERT INTO parental_controls (teen_id, chat, letters, posts, games, friends, purchases) VALUES ($1, true, true, true, true, true, $2)`,
      [teen.id, purchases],
    );
    return teen;
  };

  const befriend = async (a: Person, b: Person): Promise<void> => {
    const { lo, hi } = canonicalPair(a.id, b.id);
    await pool.query(
      `INSERT INTO friendships (user_lo, user_hi, status, requested_by, created_at, responded_at)
       VALUES ($1, $2, 'accepted', $3, now() - interval '2 days', now() - interval '2 days')`,
      [lo, hi, a.id],
    );
  };

  const call = (who: Person, url: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'POST', url, payload, headers: { authorization: `Bearer ${who.token}` }, remoteAddress: ip() });
  const refusedFor = (res: { statusCode: number; json: () => { code?: string; details?: unknown } }) => [res.statusCode, res.json().code, res.json().details];
  const BLOCKED = [403, 'PARENTAL_BLOCKED', { control: 'purchases' }];
  const zer = async (who: Person) => (await wallet.balances(who.id)).zer;

  let off: Person;
  let on: Person;
  let plain: Person;
  let pal: Person;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    const shop = new ShopService(pool, wallet);
    await shop.createItem({ sku: ITEM, name: 'Switch Frame', category: 'frame', currency: 'zer', price: 100, isUnique: true });
    await shop.createItem({ sku: HILL, name: 'Switch Hill', category: 'background', currency: 'zer', price: 120, isUnique: true });
    [off, on, plain, pal] = await Promise.all([supervised(false), supervised(true), person(15), person(15)]);
    for (const teen of [off, on, plain]) await befriend(teen, pal);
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
      await client.query(`DELETE FROM users WHERE username LIKE $1`, [`pp%\\_${suffix}`]);
      await client.query(`DELETE FROM shop_items WHERE sku = ANY($1)`, [[ITEM, HILL]]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('refuses a shop item for Zêr while purchases are off, and lets gems pay for one', async () => {
    const before = await zer(off);
    expect(refusedFor(await call(off, '/shop/purchase', { sku: ITEM, idempotencyKey: randomUUID() }))).toEqual(BLOCKED);
    expect(await zer(off)).toBe(before);
    const gems = await call(off, '/shop/purchase', { sku: HILL, idempotencyKey: randomUUID(), currency: 'gewher' });
    expect(gems.statusCode, gems.body).toBe(200);
    expect(gems.json()).toMatchObject({ purchased: true, balance: 50_000 - 120 * GEWHER_PER_ZER });

    for (const teen of [on, plain]) {
      const bought = await call(teen, '/shop/purchase', { sku: ITEM, idempotencyKey: randomUUID() });
      expect(bought.statusCode, bought.body).toBe(200);
      expect(bought.json().balance).toBe(5_000 - 100);
    }
  });

  it('refuses a bundle while purchases are off', async () => {
    const before = await zer(off);
    expect(refusedFor(await call(off, '/shop/bundles/purchase', { bundle: 'cayxane', idempotencyKey: randomUUID() }))).toEqual(BLOCKED);
    expect(await zer(off)).toBe(before);
    expect((await call(on, '/shop/bundles/purchase', { bundle: 'cayxane', idempotencyKey: randomUUID() })).json().code).not.toBe('PARENTAL_BLOCKED');
  });

  it('refuses a gift from Zêr or from the bag while purchases are off, and lets a member’s free gift go', async () => {
    const dm = (who: Person, extra: Record<string, unknown> = {}) =>
      call(who, '/gifts', { sku: CAY, toUserIds: [pal.id], chat: { kind: 'dm', userId: pal.id }, idempotencyKey: randomUUID(), ...extra });
    const before = await zer(off);
    expect(refusedFor(await dm(off))).toEqual(BLOCKED);
    expect(refusedFor(await call(off, '/shop/gift', { sku: CAY, toUserId: pal.id, idempotencyKey: randomUUID() }))).toEqual(BLOCKED);
    expect(await zer(off)).toBe(before);

    const client = await pool.connect();
    let bagged: string;
    try {
      await client.query('BEGIN');
      bagged = (await grantBagGiftWithin(client, { userId: off.id, source: 'harvest', ref: `pp-${suffix}` }))!.sku;
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    const fromBag = await call(off, '/gifts', { sku: bagged, toUserIds: [pal.id], chat: { kind: 'dm', userId: pal.id }, idempotencyKey: randomUUID(), fromBag: true });
    expect(refusedFor(fromBag)).toEqual(BLOCKED);

    await pool.query(`UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`, [off.id]);
    await new MembersBoxService(pool, wallet).ensure(off.id);
    const free = await call(off, '/gifts', { sku: FREE_GIFT_SKU, toUserIds: [pal.id], chat: { kind: 'dm', userId: pal.id }, idempotencyKey: randomUUID(), useFreeGift: true });
    expect(free.statusCode, free.body).toBe(200);
    expect(free.json().sent).toEqual([pal.id]);

    const paid = await dm(on);
    expect(paid.statusCode, paid.body).toBe(200);
    expect(paid.json().sent).toEqual([pal.id]);
  });

  it('refuses a garden decoration, tiles and a look for Zêr while purchases are off, and lets gems pay for them', async () => {
    const before = await zer(off);
    expect(refusedFor(await call(off, '/me/garden/buy', { kind: 'bench', pay: 'zer' }))).toEqual(BLOCKED);
    const path = [2, 3].map((u) => ({ u, v: 2, kind: 'gravel' }));
    expect(refusedFor(await call(off, '/me/garden/tiles', { requestId: randomUUID(), lay: path, pay: 'zer' }))).toEqual(BLOCKED);
    expect(refusedFor(await call(off, '/me/garden/theme/buy', { theme: 'candy', requestId: randomUUID(), pay: 'zer' }))).toEqual(BLOCKED);
    expect(await zer(off)).toBe(before);

    const gems = await call(off, '/me/garden/buy', { kind: 'bench' });
    expect(gems.statusCode, gems.body).toBe(200);
    const look = await call(off, '/me/garden/theme/buy', { theme: 'candy', requestId: randomUUID() });
    expect(look.statusCode, look.body).toBe(200);

    const bench = await call(on, '/me/garden/buy', { kind: 'bench', pay: 'zer' });
    expect(bench.statusCode, bench.body).toBe(200);
    expect(await zer(on)).toBeLessThanOrEqual(5_000 - zerPriceOf('bench')!);
    const themed = await call(plain, '/me/garden/theme/buy', { theme: 'candy', requestId: randomUUID(), pay: 'zer' });
    expect(themed.statusCode, themed.body).toBe(200);
    expect(await zer(plain)).toBe(5_000 - 100 - themeZerPrice('candy')!);
  });

  it('refuses another letter bird for Zêr while purchases are off, and lets gems pay for it', async () => {
    const choose = (who: Person, bird: number, currency?: string) => call(who, '/letters/bird', currency ? { bird, currency } : { bird });
    const firstOf = (who: Person) => (letterBirdOf(who.id) + 1) % 8;

    // the first choice is free, so no switch is asked
    expect((await choose(off, firstOf(off))).statusCode).toBe(200);
    const before = await zer(off);
    const next = (firstOf(off) + 1) % 8;
    expect(refusedFor(await choose(off, next))).toEqual(BLOCKED);
    expect(await zer(off)).toBe(before);
    const gems = await choose(off, next, 'gewher');
    expect(gems.statusCode, gems.body).toBe(200);
    expect(gems.json()).toMatchObject({ bird: next });

    expect((await choose(on, firstOf(on))).statusCode).toBe(200);
    const had = await zer(on);
    const paid = await choose(on, (firstOf(on) + 1) % 8);
    expect(paid.statusCode, paid.body).toBe(200);
    expect(await zer(on)).toBe(had - LETTER_BIRD_PRICE);
  });
});
