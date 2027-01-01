/**
 * The gift vault against real Postgres: who it opens for, which gifts it buys back and when, what it pays, the month's
 * allowance, a sale made once however often it is asked for, what a sale takes out of the collection, the history, the
 * data export and a giver's later review.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { VAULT_HOLD_DAYS, VAULT_MONTHLY_ZER, giftSku, vaultResetsAt, type CollectionResponse, type VaultSellResult, type VaultView } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { canonicalPair } from '../friends/pair.js';
import { FraudService } from '../fraud/service.js';
import { exportGifts } from '../gifts/gdpr.js';
import { WalletReconciler } from '../wallet/reconcile.js';
import { WalletService } from '../wallet/service.js';
import { makeLearner } from '../test/progress.js';
import { exportVault } from './gdpr.js';
import { VAULT_LEDGER_REASON, VaultService } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const DAY = 86_400_000;

interface Account {
  id: string;
  token: string;
  username: string;
}

describe.skipIf(!DATABASE_URL)('the gift vault (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  let vault: VaultService;
  const suffix = Date.now().toString(36);
  let n = 0;
  let ips = 0;
  let keys = 0;

  /** The test's own gifts, at prices that show the rounding: 25 brings 17, 143 brings 100 and 2,000 brings 1,400. */
  const sku = (tag: string) => `vault_${tag}_${suffix}`;
  const ROSE = sku('rose');
  const LAMP = sku('lamp');
  const CROWN = sku('crown');
  const SHIP = sku('ship');
  const TEA = sku('tea');
  const CAPE = sku('cape');
  const ITEMS: Array<[string, string, number]> = [
    [ROSE, 'gift', 25],
    [LAMP, 'gift', 143],
    [CROWN, 'gift', 500],
    [SHIP, 'gift', 5000],
    [TEA, 'gift', 1],
    [CAPE, 'background', 100],
  ];
  const gewherGifts: string[] = [];

  const person = async (opts: { age?: number | null; member?: boolean } = {}): Promise<Account> => {
    const who = await makeLearner(pool, `vt${n++}${suffix}`, { age: opts.age === undefined ? 30 : opts.age });
    // Long enough to be a member still on the first of next month, which can be 31 days away.
    if (opts.member ?? true) await pool.query(`UPDATE users SET premium_until = now() + interval '60 days' WHERE id = $1`, [who.id]);
    return { id: who.id, token: await issueAccessToken(config, { sub: who.id, ver: 0 }), username: who.username };
  };
  const key = () => `vault-key-${suffix}-${++keys}`;
  const call = (method: 'GET' | 'POST', url: string, who: Account | null, payload?: object) =>
    app.inject({
      method,
      url,
      ...(who ? { headers: { authorization: `Bearer ${who.token}` } } : {}),
      ...(payload ? { payload } : {}),
      remoteAddress: `10.191.${Math.floor(++ips / 250)}.${(ips % 250) + 1}`,
    });
  const sell = (who: Account, item: string, units: number, idempotencyKey = key()) => call('POST', '/me/vault/sell', who, { sku: item, units, idempotencyKey });
  const viewOf = async (who: Account): Promise<VaultView> => (await call('GET', '/me/vault', who)).json();
  const itemOf = async (who: Account, item: string) => (await viewOf(who)).items.find((i) => i.sku === item);

  /** A gift written as a send leaves it, `daysAgo` days back, with the recipient's inventory counting it. */
  const give = async (
    from: Account | null,
    to: Account,
    item: string,
    opts: { quantity?: number; daysAgo?: number; paidWith?: 'zer' | 'bag' | 'free_gift'; price?: number } = {},
  ): Promise<string> => {
    const price = opts.price ?? ITEMS.find(([s]) => s === item)?.[2] ?? 0;
    const quantity = opts.quantity ?? 1;
    const row = await pool.query<{ id: string }>(
      `INSERT INTO gifts (from_user_id, to_user_id, sku, price, currency, idempotency_key, paid_with, quantity, created_at)
       VALUES ($1, $2, $3, $4, 'zer', $5, $6, $7, now() - make_interval(secs => $8)) RETURNING id`,
      [from?.id ?? null, to.id, item, price, key(), opts.paidWith ?? 'zer', quantity, (opts.daysAgo ?? 10) * 86_400],
    );
    await pool.query(
      `INSERT INTO user_entitlements (user_id, sku, source, quantity) VALUES ($1, $2, 'gift', $3)
       ON CONFLICT (user_id, sku) DO UPDATE SET quantity = user_entitlements.quantity + EXCLUDED.quantity`,
      [to.id, item, quantity],
    );
    return row.rows[0]!.id;
  };
  const zer = async (who: Account) => (await wallet.balances(who.id)).zer;
  const soldOf = async (giftId: string) => (await pool.query<{ sold: number }>(`SELECT sold FROM gifts WHERE id = $1`, [giftId])).rows[0]!.sold;
  const owned = async (who: Account, item: string) =>
    (await pool.query<{ quantity: number }>(`SELECT quantity FROM user_entitlements WHERE user_id = $1 AND sku = $2`, [who.id, item])).rows[0]?.quantity ?? 0;
  const ledgerOf = async (who: Account) =>
    (
      await pool.query<{ amount: number; reason: string; ref_id: string }>(
        `SELECT amount, reason, ref_id FROM wallet_ledger WHERE user_id = $1 ORDER BY created_at`,
        [who.id],
      )
    ).rows;
  const near = (at: string | null, expected: number) => {
    expect(at).not.toBeNull();
    expect(Math.abs(Date.parse(at!) - expected)).toBeLessThan(60_000);
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    vault = new VaultService(pool, wallet);
    for (const [item, category, price] of ITEMS) {
      await pool.query(
        `INSERT INTO shop_items (sku, name, category, currency, price, is_unique, active, in_stock, asset_key, display_order)
         VALUES ($1, $2, $3, 'zer', $4, false, true, true, NULL, 0)`,
        [item, item, category, price],
      );
    }
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE $1`, [`vt%${suffix}@it.kurda.app`]);
      await client.query(`DELETE FROM gewher_retirement WHERE kind = 'gift' AND ref = ANY($1::text[])`, [gewherGifts]);
      await client.query(`DELETE FROM shop_items WHERE sku = ANY($1::text[])`, [ITEMS.map(([s]) => s)]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  describe('who it opens for', () => {
    it('opens for a Hevalo+ member who is a known adult, with this month’s allowance', async () => {
      const member = await person();
      const view = await viewOf(member);
      expect(view).toMatchObject({ open: true, closed: null, rate: 0.7, holdDays: VAULT_HOLD_DAYS, items: [] });
      expect(view.allowance).toEqual({ cap: VAULT_MONTHLY_ZER, paid: 0, left: VAULT_MONTHLY_ZER, resetsAt: vaultResetsAt(new Date()).toISOString() });
    });

    it('is for Hevalo+ members only, and says so to anyone else, whose sale is refused', async () => {
      const giver = await person();
      for (const lapsed of [await person({ member: false }), await person()]) {
        await pool.query(`UPDATE users SET premium_until = now() - interval '1 day' WHERE id = $1 AND premium_until IS NOT NULL`, [lapsed.id]);
        const gift = await give(giver, lapsed, ROSE);
        const view = await viewOf(lapsed);
        expect(view).toMatchObject({ open: false, closed: 'members_only', allowance: { left: VAULT_MONTHLY_ZER } });
        expect(view.items).toMatchObject([{ sku: ROSE, sellableNow: 1, sellable: true }]);
        const res = await sell(lapsed, ROSE, 1);
        expect(res.statusCode).toBe(403);
        expect(res.json().code).toBe('VAULT_MEMBERS_ONLY');
        expect(await soldOf(gift)).toBe(0);
        expect(await zer(lapsed)).toBe(0);
      }
    });

    it('gives the one answer to someone under 18 and to someone whose age is not known, and shows them nothing it would pay', async () => {
      const giver = await person();
      const answers: unknown[] = [];
      for (const age of [16, null]) {
        const young = await person({ age });
        const gift = await give(giver, young, ROSE);
        expect(await viewOf(young)).toEqual({ open: false, closed: 'not_allowed', rate: 0.7, holdDays: VAULT_HOLD_DAYS, allowance: null, items: [] });
        const res = await sell(young, ROSE, 1);
        expect(res.statusCode).toBe(403);
        const { code, message } = res.json();
        answers.push({ code, message });
        expect(await soldOf(gift)).toBe(0);
      }
      expect(answers[0]).toEqual({ code: 'VAULT_NOT_ALLOWED', message: expect.any(String) });
      expect(answers[1]).toEqual(answers[0]);
    });

    it('never opens for a child’s profile, by any door', async () => {
      const kid = (
        await pool.query<{ id: string }>(
          `INSERT INTO users (email, username, display_name, birth_year, birth_month, kind, leagues_enabled, profile_visibility, premium_until)
           VALUES ($1, $2, 'Rojîn', extract(year FROM now())::int - 8, 1, 'child', false, 'nobody', now() + interval '30 days') RETURNING id`,
          [`vtkid${suffix}@it.kurda.app`, `vt_kid_${suffix}`.slice(0, 30)],
        )
      ).rows[0]!.id;
      const child: Account = { id: kid, token: await issueAccessToken(config, { sub: kid, ver: 0 }), username: '' };
      for (const [method, url, payload] of [
        ['GET', '/me/vault', undefined],
        ['POST', '/me/vault/sell', { sku: ROSE, units: 1, idempotencyKey: key() }],
        ['GET', '/me/vault/sales', undefined],
      ] as const) {
        const res = await call(method, url, child, payload);
        expect(res.statusCode, url).toBe(403);
        expect(res.json().code, url).toBe('CHILD_PROFILE');
      }
      expect((await vault.view(kid)).closed).toBe('not_allowed');
      await expect(vault.sell({ userId: kid, sku: ROSE, units: 1, idempotencyKey: key() })).rejects.toMatchObject({ code: 'VAULT_NOT_ALLOWED' });
    });

    it('pauses while the account is held for a review, and opens again once it is cleared', async () => {
      const giver = await person();
      const seller = await person();
      const gift = await give(giver, seller, ROSE);
      await pool.query(`INSERT INTO account_holds (user_id, reason) VALUES ($1, 'REFUNDED_AFTER_SPEND')`, [seller.id]);
      expect(await viewOf(seller)).toMatchObject({ open: false, closed: 'paused' });
      const res = await sell(seller, ROSE, 1);
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('VAULT_PAUSED');
      expect(await soldOf(gift)).toBe(0);

      await pool.query(`DELETE FROM account_holds WHERE user_id = $1`, [seller.id]);
      expect((await sell(seller, ROSE, 1)).statusCode).toBe(200);
      expect(await soldOf(gift)).toBe(1);
    });

    it('answers someone signed out with 401', async () => {
      for (const [method, url, payload] of [
        ['GET', '/me/vault', undefined],
        ['POST', '/me/vault/sell', { sku: ROSE, units: 1, idempotencyKey: key() }],
        ['GET', '/me/vault/sales', undefined],
      ] as const) {
        expect((await call(method, url, null, payload)).statusCode, url).toBe(401);
      }
    });
  });

  describe('what it buys back', () => {
    it('never a gift from a bag or a free gift, Hevalo+, an item to wear, one paid in the old currency, or one worth too little or too much', async () => {
      const giver = await person();
      const seller = await person();
      await give(giver, seller, ROSE, { paidWith: 'bag' });
      await give(giver, seller, LAMP, { paidWith: 'free_gift' });
      await give(giver, seller, 'plus-gift-month', { paidWith: 'bag', price: 0 });
      await give(giver, seller, CAPE);
      gewherGifts.push(await give(giver, seller, CROWN));
      await pool.query(`INSERT INTO gewher_retirement (kind, ref, gewher, zer) VALUES ('gift', $1, 400, 2000)`, [gewherGifts[gewherGifts.length - 1]]);
      await give(giver, seller, TEA);
      await give(giver, seller, SHIP);

      const view = await viewOf(seller);
      expect(view.open).toBe(true);
      const keep = Object.fromEntries(view.items.map((i) => [i.sku, [i.sellable, i.keep, i.sellableNow, i.zerEach]]));
      expect(keep).toEqual({
        [ROSE]: [false, 'from_bag', 0, null],
        [LAMP]: [false, 'free_gift', 0, null],
        'plus-gift-month': [false, 'plus', 0, null],
        [CAPE]: [false, 'wearable', 0, null],
        [CROWN]: [false, 'not_zer', 0, null],
        [TEA]: [false, 'too_small', 0, null],
        [SHIP]: [false, 'over_allowance', 0, null],
      });
      // rarest first: Hevalo+, then the dearer of each tier
      expect(view.items.map((i) => i.sku)).toEqual(['plus-gift-month', SHIP, CROWN, LAMP, CAPE, ROSE, TEA]);

      for (const [item, reason] of [
        [ROSE, 'from_bag'],
        [LAMP, 'free_gift'],
        ['plus-gift-month', 'plus'],
        [CAPE, 'wearable'],
        [CROWN, 'not_zer'],
        [TEA, 'too_small'],
        [SHIP, 'over_allowance'],
      ] as const) {
        const res = await sell(seller, item, 1);
        expect(res.statusCode, item).toBe(409);
        expect(res.json(), item).toMatchObject({ code: 'VAULT_NOT_SELLABLE', details: { keep: reason } });
      }
      expect(await zer(seller)).toBe(0);
      expect((await pool.query(`SELECT 1 FROM gifts WHERE to_user_id = $1 AND sold > 0`, [seller.id])).rowCount).toBe(0);
    });

    it('holds a gift a week from when it came', async () => {
      const giver = await person();
      const seller = await person();
      const gift = await give(giver, seller, ROSE, { daysAgo: 6 });
      const came = Date.now() - 6 * DAY;
      const item = (await itemOf(seller, ROSE))!;
      expect(item).toMatchObject({ units: 1, sellableNow: 0, sellable: true, zerEach: 17 });
      near(item.nextSellableAt, came + VAULT_HOLD_DAYS * DAY);
      const res = await sell(seller, ROSE, 1);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'VAULT_NOT_READY', details: { sellableNow: 0, onHold: 0 } });
      near(res.json().details.nextSellableAt, came + VAULT_HOLD_DAYS * DAY);

      await pool.query(`UPDATE gifts SET created_at = now() - interval '8 days' WHERE id = $1`, [gift]);
      expect((await sell(seller, ROSE, 1)).statusCode).toBe(200);
    });

    it('pays 70% of what the giver paid a unit, rounded down, taking the oldest units first', async () => {
      const giver = await person();
      const seller = await person();
      const older = await give(giver, seller, ROSE, { quantity: 3, daysAgo: 20 });
      const newer = await give(giver, seller, ROSE, { quantity: 2, daysAgo: 9 });
      const lamp = await give(giver, seller, LAMP, { daysAgo: 8 });

      const first = await sell(seller, ROSE, 4);
      expect(first.statusCode).toBe(200);
      const sale = first.json() as VaultSellResult;
      expect(sale).toMatchObject({ sku: ROSE, units: 4, zer: 4 * 17, duplicate: false, balance: { zer: 68 } });
      expect(sale.allowance).toMatchObject({ paid: 68, left: VAULT_MONTHLY_ZER - 68 });
      expect([await soldOf(older), await soldOf(newer)]).toEqual([3, 1]);
      expect(await owned(seller, ROSE)).toBe(1);

      const second = (await sell(seller, LAMP, 1)).json() as VaultSellResult;
      expect(second).toMatchObject({ zer: 100, balance: { zer: 168 }, allowance: { paid: 168 } });
      expect(await soldOf(lamp)).toBe(1);
      expect(await owned(seller, LAMP)).toBe(0);

      const record = await pool.query(
        `SELECT s.units, s.zer, s.rate::float AS rate, i.gift_id, i.units AS took, i.unit_price, i.zer AS paid
           FROM vault_sales s JOIN vault_sale_items i ON i.sale_id = s.id WHERE s.user_id = $1 ORDER BY s.created_at, i.units DESC`,
        [seller.id],
      );
      expect(record.rows).toEqual([
        { units: 4, zer: 68, rate: 0.7, gift_id: older, took: 3, unit_price: 25, paid: 51 },
        { units: 4, zer: 68, rate: 0.7, gift_id: newer, took: 1, unit_price: 25, paid: 17 },
        { units: 1, zer: 100, rate: 0.7, gift_id: lamp, took: 1, unit_price: 143, paid: 100 },
      ]);
      expect(await ledgerOf(seller)).toEqual([
        { amount: 68, reason: VAULT_LEDGER_REASON, ref_id: sale.saleId },
        { amount: 100, reason: VAULT_LEDGER_REASON, ref_id: second.saleId },
      ]);
      expect((await new WalletReconciler(pool).check({ userIds: [seller.id] })).mismatched).toBe(0);
      // the record is append-only, and a sold unit stays sold
      await expect(pool.query(`UPDATE vault_sales SET zer = 1 WHERE user_id = $1`, [seller.id])).rejects.toThrow(/append-only/);
      await expect(pool.query(`DELETE FROM vault_sale_items WHERE gift_id = $1`, [lamp])).rejects.toThrow(/append-only/);
      await expect(pool.query(`UPDATE gifts SET sold = 0 WHERE id = $1`, [lamp])).rejects.toThrow(/stays sold/);
    });

    it('waits, without a date or a name, on gifts from an account held for a review, until it is cleared', async () => {
      const giver = await person();
      const seller = await person();
      const gift = await give(giver, seller, ROSE, { quantity: 2 });
      await pool.query(`INSERT INTO account_holds (user_id, reason) VALUES ($1, 'REFUNDED_AFTER_SPEND')`, [giver.id]);
      const item = (await itemOf(seller, ROSE))!;
      expect(item).toMatchObject({ units: 2, sellableNow: 0, nextSellableAt: null, onHold: 2, sellable: true, zerEach: 17, lots: [] });
      expect(JSON.stringify(item)).not.toContain(giver.id);
      const res = await sell(seller, ROSE, 1);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'VAULT_NOT_READY', details: { sellableNow: 0, onHold: 2 } });

      await pool.query(`DELETE FROM account_holds WHERE user_id = $1`, [giver.id]);
      expect((await sell(seller, ROSE, 2)).statusCode).toBe(200);
      expect(await soldOf(gift)).toBe(2);
    });

    it('never sells a gift given to someone else, not even by the one who gave it', async () => {
      const giver = await person();
      const holder = await person();
      const other = await person();
      const gift = await give(giver, holder, ROSE);
      for (const who of [other, giver]) {
        const res = await sell(who, ROSE, 1);
        expect(res.statusCode).toBe(404);
        expect(res.json().code).toBe('VAULT_NOT_HELD');
        await expect(vault.sell({ userId: who.id, sku: ROSE, units: 1, idempotencyKey: key() })).rejects.toMatchObject({ code: 'VAULT_NOT_HELD' });
      }
      expect(await soldOf(gift)).toBe(0);
      expect([await zer(other), await zer(giver)]).toEqual([0, 0]);
    });
  });

  describe('the month’s allowance', () => {
    it('refuses whole a sale that would pass it, says what is left, and starts again next month', async () => {
      const giver = await person();
      const seller = await person();
      const gift = await give(giver, seller, CROWN, { quantity: 3, daysAgo: 8 });
      expect((await sell(seller, CROWN, 2)).json()).toMatchObject({ zer: 700, allowance: { paid: 700, left: 300 } });

      const over = await sell(seller, CROWN, 1);
      expect(over.statusCode).toBe(409);
      const resetsAt = vaultResetsAt(new Date()).toISOString();
      expect(over.json()).toMatchObject({ code: 'VAULT_OVER_ALLOWANCE', details: { cap: VAULT_MONTHLY_ZER, paid: 700, left: 300, zer: 350, resetsAt } });
      expect(await soldOf(gift)).toBe(2);
      expect(await zer(seller)).toBe(700);
      expect((await viewOf(seller)).allowance).toEqual({ cap: VAULT_MONTHLY_ZER, paid: 700, left: 300, resetsAt });

      // the first moment of next month, the allowance is whole again
      const next = new Date(Date.parse(resetsAt) + 60_000);
      expect((await vault.view(seller.id, next)).allowance).toMatchObject({ paid: 0, left: VAULT_MONTHLY_ZER });
      const later = await vault.sell({ userId: seller.id, sku: CROWN, units: 1, idempotencyKey: key() }, next);
      expect(later).toMatchObject({ zer: 350, allowance: { paid: 350, left: 650 } });
      expect(await soldOf(gift)).toBe(3);
      expect((await viewOf(seller)).allowance).toMatchObject({ paid: 700 });
    });
  });

  describe('a sale made once', () => {
    it('pays once for a retry or a second tap, and answers the first sale again', async () => {
      const giver = await person();
      const seller = await person();
      const gift = await give(giver, seller, ROSE, { quantity: 3 });
      const tap = key();
      const first = (await sell(seller, ROSE, 2, tap)).json() as VaultSellResult;
      const again = await sell(seller, ROSE, 2, tap);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual({ ...first, duplicate: true });
      expect(await soldOf(gift)).toBe(2);
      expect(await zer(seller)).toBe(34);

      const reused = await sell(seller, ROSE, 1, tap);
      expect(reused.statusCode).toBe(409);
      expect(reused.json().code).toBe('IDEMPOTENCY_REUSED');
      expect(await soldOf(gift)).toBe(2);
    });

    it('pays once when the same sale races itself', async () => {
      const giver = await person();
      const seller = await person();
      const gift = await give(giver, seller, ROSE, { quantity: 5 });
      const tap = key();
      const answers = await Promise.all(Array.from({ length: 5 }, () => sell(seller, ROSE, 2, tap)));
      expect(answers.map((a) => a.statusCode)).toEqual([200, 200, 200, 200, 200]);
      expect(answers.filter((a) => a.json().duplicate === false)).toHaveLength(1);
      expect(new Set(answers.map((a) => a.json().saleId)).size).toBe(1);
      expect(await soldOf(gift)).toBe(2);
      expect(await zer(seller)).toBe(34);
      expect(await ledgerOf(seller)).toHaveLength(1);
    });

    it('sells the last unit once when two sales race for it', async () => {
      const giver = await person();
      const seller = await person();
      const gift = await give(giver, seller, ROSE);
      const answers = await Promise.all([sell(seller, ROSE, 1), sell(seller, ROSE, 1)]);
      expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 404]);
      expect(answers.find((a) => a.statusCode === 404)!.json().code).toBe('VAULT_NOT_HELD');
      expect(await soldOf(gift)).toBe(1);
      expect(await zer(seller)).toBe(17);
    });
  });

  describe('after a sale', () => {
    it('takes what was sold off the collection, the gift wall and the received gifts, while the giver’s giving still counts', async () => {
      const giver = await person();
      const kind = await person();
      const seller = await person();
      await give(giver, seller, ROSE, { quantity: 3 });
      await give(kind, seller, LAMP);
      const collection = async (who: Account, of: Account): Promise<CollectionResponse> => (await call('GET', `/users/${of.id}/collection`, who)).json();

      const before = await collection(seller, seller);
      expect(before.received.items.map((i) => [i.sku, i.count])).toEqual(expect.arrayContaining([[ROSE, 3], [LAMP, 1]]));
      expect(before.standing).toMatchObject({ receivedFrom: 2, topGivers: [{ person: { id: giver.id }, count: 3 }, { person: { id: kind.id }, count: 1 }] });

      expect((await sell(seller, ROSE, 2)).statusCode).toBe(200);
      const partly = await collection(seller, seller);
      expect(partly.received.items.find((i) => i.sku === ROSE)?.count).toBe(1);
      expect(partly.standing?.topGivers.map((t) => t.count)).toEqual([1, 1]);

      expect((await sell(seller, ROSE, 1)).statusCode).toBe(200);
      const after = await collection(seller, seller);
      expect(after.received.items.map((i) => i.sku)).toEqual([LAMP]);
      expect(after.received.total).toBe(1);
      expect(after.standing).toMatchObject({ receivedFrom: 1, topGivers: [{ person: { id: kind.id }, count: 1 }] });
      // a stranger looking at the wall sees the same
      expect((await collection(kind, seller)).received.items.map((i) => i.sku)).toEqual([LAMP]);
      // the giver gave three, and that stays theirs
      const givers = await collection(giver, giver);
      expect(givers.sent?.items).toMatchObject([{ sku: ROSE, count: 3 }]);
      expect(givers.standing).toMatchObject({ given: 3, givenTo: 1 });
      // the shop's received gifts and the inventory let it go too
      const received = (await call('GET', '/me/gifts', seller)).json().gifts as Array<{ sku: string }>;
      expect(received.map((g) => g.sku)).toEqual([LAMP]);
      expect(await owned(seller, ROSE)).toBe(0);
      expect((await viewOf(seller)).items.map((i) => i.sku)).toEqual([LAMP]);
    });

    it('lists the sales newest first, a page at a time, and only the person’s own', async () => {
      const giver = await person();
      const seller = await person();
      const other = await person();
      await give(giver, seller, ROSE, { quantity: 3 });
      await give(giver, seller, LAMP);
      const ids: string[] = [];
      for (const [item, units] of [
        [ROSE, 1],
        [LAMP, 1],
        [ROSE, 2],
      ] as const) {
        ids.push(((await sell(seller, item, units)).json() as VaultSellResult).saleId);
      }
      const first = (await call('GET', '/me/vault/sales?limit=2', seller)).json();
      expect(first.sales.map((s: { id: string }) => s.id)).toEqual([ids[2], ids[1]]);
      expect(first.sales[0]).toMatchObject({ sku: ROSE, name: ROSE, units: 2, zer: 34, rate: 0.7, at: expect.any(String) });
      expect(first.next).toBe(ids[1]);
      const rest = (await call('GET', `/me/vault/sales?limit=2&before=${first.next}`, seller)).json();
      expect(rest).toMatchObject({ sales: [{ id: ids[0], sku: ROSE, units: 1, zer: 17 }], next: null });
      // nobody reads another person's sales, nor pages from one
      expect((await call('GET', '/me/vault/sales', other)).json()).toEqual({ sales: [], next: null });
      expect((await call('GET', `/me/vault/sales?before=${ids[2]}`, other)).json()).toEqual({ sales: [], next: null });
    });

    it('is in the seller’s data export', async () => {
      const giver = await person();
      const seller = await person();
      await give(giver, seller, ROSE, { quantity: 2 });
      expect((await sell(seller, ROSE, 1)).statusCode).toBe(200);
      const gifts = [{ receivedAt: expect.any(String), units: 1, unitPrice: 25, zer: 17 }];
      expect(await exportVault(pool, seller.id)).toEqual({ sales: [{ sku: ROSE, item: ROSE, units: 1, zer: 17, rate: 0.7, soldAt: expect.any(Date), gifts }] });
      expect((await exportGifts(pool, seller.id)).received).toMatchObject([{ sku: ROSE, quantity: 2, soldInVault: 1 }]);
    });

    it('stands when the giver is later held, and shows in the giver’s review', async () => {
      const giver = await person();
      const seller = await person();
      await give(giver, seller, LAMP);
      const sale = (await sell(seller, LAMP, 1)).json() as VaultSellResult;
      const fraud = new FraudService(pool, wallet);
      const client = await pool.connect();
      try {
        await fraud.hold(client, { userId: giver.id, receiptId: null, flags: ['REFUNDED_AFTER_SPEND'], evidence: { shortfall: 500 } });
      } finally {
        client.release();
      }
      const review = (await fraud.pendingReviews()).find((r) => r.userId === giver.id)!;
      expect(review.evidence).toEqual({
        shortfall: 500,
        vaultSales: {
          units: 1,
          zer: 100,
          recent: [{ saleId: sale.saleId, soldBy: seller.username, sku: LAMP, units: 1, zer: 100, soldAt: expect.any(String) }],
        },
      });
      expect(await zer(seller)).toBe(100);
      expect((await call('GET', '/me/vault/sales', seller)).json().sales).toHaveLength(1);
    });
  });

  describe('a gift sent through the app', () => {
    it('sells once held a week, at 70% of what was paid', async () => {
      const gul = giftSku('gul');
      const price = (await pool.query<{ price: number }>(`SELECT price FROM shop_items WHERE sku = $1`, [gul])).rows[0]!.price;
      const giver = await person();
      const seller = await person();
      const { lo, hi } = canonicalPair(giver.id, seller.id);
      await pool.query(
        `INSERT INTO friendships (user_lo, user_hi, status, requested_by, created_at, responded_at)
         VALUES ($1, $2, 'accepted', $3, now() - interval '2 days', now() - interval '2 days')`,
        [lo, hi, giver.id],
      );
      await wallet.credit({ userId: giver.id, currency: 'zer', amount: 1000, reason: 'admin_adjustment' });
      const chat = { kind: 'dm', userId: seller.id };
      const sent = await call('POST', '/gifts', giver, { sku: gul, quantity: 3, toUserIds: [seller.id], chat, idempotencyKey: key() });
      expect(sent.statusCode).toBe(200);
      expect((await itemOf(seller, gul))!).toMatchObject({ units: 3, sellableNow: 0, sellable: true });
      expect((await sell(seller, gul, 1)).json().code).toBe('VAULT_NOT_READY');

      await pool.query(`UPDATE gifts SET created_at = now() - interval '8 days' WHERE to_user_id = $1`, [seller.id]);
      const sale = (await sell(seller, gul, 2)).json() as VaultSellResult;
      expect(sale).toMatchObject({ units: 2, zer: 2 * Math.floor((price * 7) / 10), duplicate: false });
      expect(await owned(seller, gul)).toBe(1);
    });
  });
});
