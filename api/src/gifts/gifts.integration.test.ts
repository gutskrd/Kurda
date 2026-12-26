/**
 * Gifts in the chat and onto posts against real Postgres: every rule a send goes through, what it changes, who is told,
 * a retry that must not pay twice, two friends gifting at once, unwrapping, the gifts themselves and a member's free bouquets.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { FREE_GIFT_SKU, GIFT_DAY_CAPS, MAX_GIFT_QUANTITY, MEMBERS_BOX_FREE_GIFTS, drawnGifts, giftArtKey, giftInSeason, giftSku } from '@kurda/shared';
import { MembersBoxService } from '../plus/members-box.js';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { WalletService } from '../wallet/service.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { canonicalPair } from '../friends/pair.js';
import { SanctionsService } from '../moderation/sanctions-service.js';
import { inTransaction } from '../moderation/tx.js';
import { OFFENSE_PERM } from '../moderation/service.js';
import { queriesDuring } from '../test/query-count.js';
import { issueAccessToken } from '../auth/tokens.js';
import { GiftService, type GiftDeps } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Account {
  id: string;
  token: string;
  username: string;
}

/** The gifts these tests give, at their prices: 1, 2, 25 and 150 Zêr. */
const CAY = giftSku('cay');
const QEHWE = giftSku('qehwe');
const GUL = giftSku('gul');
const PISIK = giftSku('pisik');
const PRICE: Record<string, number> = { [CAY]: 1, [QEHWE]: 2, [GUL]: 15, [PISIK]: 40 };

type Event = Record<string, unknown> & { type: string };

describe.skipIf(!DATABASE_URL)('gifts in the chat (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  let n = 0;
  const ip = (): string => `10.150.${Math.floor(++n / 250)}.${(n % 250) + 1}`;
  const groupIds: string[] = [];

  /** Every event pushed to a user's own channel, and every one published to a room. */
  let pushed: Array<{ to: string; ev: Event }> = [];
  let published: Array<{ room: string; ev: Event }> = [];
  const pushedTo = (to: string, type: string) => pushed.filter((p) => p.to === to && p.ev.type === type).map((p) => p.ev);

  const sku = (tag: string) => `gift_${tag}_${suffix}`;
  const BG = sku('bg'); // a background: unique, wearable, Zêr
  const POWER = sku('pw'); // not unique: can be given again and again
  const FREE = sku('free'); // costs nothing, so cannot be given
  const RACE = [sku('race1'), sku('race2'), sku('race3')];
  const BUY_RACE = sku('buyrace');

  const signUp = async (tag: string, birth = bornYearsAgo(30)): Promise<Account> => {
    const username = `gf_${tag}_${suffix}`.slice(0, 30);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `gf_${tag}_${suffix}@it.kurda.app`,
        username,
        password: 'a-strong-password1',
        acceptTerms: true,
        ...birth,
      },
      remoteAddress: ip(),
    });
    if (res.statusCode !== 201) throw new Error(`register ${tag}: ${res.statusCode} ${res.body}`);
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken, username };
  };

  /** Friends since `hoursAgo` — set straight in the table, as other suites do. */
  const befriend = async (a: Account, b: Account, hoursAgo = 0): Promise<void> => {
    const { lo, hi } = canonicalPair(a.id, b.id);
    await pool.query(
      `INSERT INTO friendships (user_lo, user_hi, status, requested_by, created_at, responded_at)
       VALUES ($1, $2, 'accepted', $3, now() - make_interval(hours => $4), now() - make_interval(hours => $4))
       ON CONFLICT (user_lo, user_hi) DO UPDATE
         SET status = 'accepted', created_at = EXCLUDED.created_at, responded_at = EXCLUDED.responded_at`,
      [lo, hi, a.id, hoursAgo],
    );
  };

  const call = (method: 'GET' | 'POST' | 'DELETE', url: string, who: Account, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${who.token}` },
      ...(payload === undefined ? {} : { payload: payload as object }),
      remoteAddress: ip(),
    });

  let keyN = 0;
  const key = () => `gift-key-${suffix}-${++keyN}`;

  const giftDm = (from: Account, to: Account, item: string, idempotencyKey = key()) =>
    call('POST', '/gifts', from, { sku: item, toUserIds: [to.id], chat: { kind: 'dm', userId: to.id }, idempotencyKey });

  const giftGroup = (from: Account, groupId: string, to: Account[], item: string, idempotencyKey = key()) =>
    call('POST', '/gifts', from, {
      sku: item,
      toUserIds: to.map((t) => t.id),
      chat: { kind: 'group', groupId },
      idempotencyKey,
    });

  const fund = (who: Account, amount = 10_000) =>
    wallet.credit({ userId: who.id, currency: 'zer', amount, reason: 'admin_adjustment' });
  const zer = async (who: Account) => (await wallet.balances(who.id)).zer;
  const owns = async (who: Account, item: string) =>
    (await pool.query<{ quantity: number; source: string }>(
      `SELECT quantity, source FROM user_entitlements WHERE user_id = $1 AND sku = $2`,
      [who.id, item],
    )).rows[0] ?? null;
  const giftRows = async (from: Account) =>
    (await pool.query<{ id: string; to_user_id: string; batch_id: string }>(
      `SELECT id, to_user_id, batch_id FROM gifts WHERE from_user_id = $1 ORDER BY created_at`,
      [from.id],
    )).rows;

  const group = async (name: string, owner: Account, members: Account[]) => {
    const id = (
      await pool.query<{ id: string }>(`INSERT INTO groups (name, owner_id) VALUES ($1, $2) RETURNING id`, [`${name} ${suffix}`, owner.id])
    ).rows[0]!.id;
    groupIds.push(id);
    await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'owner')`, [id, owner.id]);
    for (const m of members) {
      await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')`, [id, m.id]);
    }
    return id;
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);

    const items: Array<[string, string, string, number, boolean, string | null]> = [
      [BG, 'Gift Test Background', 'background', 100, true, 'backgrounds/background-01.webp'],
      [POWER, 'Gift Test Powerup', 'powerup', 20, false, null],
      [FREE, 'Gift Test Freebie', 'powerup', 0, false, null],
      [BUY_RACE, 'Gift Test Bought Or Given', 'background', 100, true, 'backgrounds/background-02.webp'],
      ...RACE.map((s, i): [string, string, string, number, boolean, string | null] => [
        s,
        `Gift Test Race ${i}`,
        'background',
        100,
        true,
        'backgrounds/background-03.webp',
      ]),
    ];
    for (const [s, name, category, price, unique, asset] of items) {
      await pool.query(
        `INSERT INTO shop_items (sku, name, category, currency, price, is_unique, active, in_stock, asset_key)
         VALUES ($1, $2, $3, 'zer', $4, $5, true, true, $6)`,
        [s, name, category, price, unique, asset],
      );
    }
  });

  beforeEach(() => {
    pushed = [];
    published = [];
    vi.restoreAllMocks();
    vi.spyOn(app.realtime, 'notifyUser').mockImplementation(async (to, ev) => {
      pushed.push({ to, ev: ev as Event });
    });
    vi.spyOn(app.realtime, 'publish').mockImplementation(async (room, ev) => {
      published.push({ room, ev: ev as Event });
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM groups WHERE id = ANY($1::uuid[])`, [groupIds]);
      await client.query(`DELETE FROM users WHERE email LIKE $1`, [`%_${suffix}@it.kurda.app`]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.query(`DELETE FROM shop_items WHERE sku LIKE $1`, [`gift_%_${suffix}`]);
    await pool.end();
    await app.close();
  });

  describe('a gift in a direct message', () => {
    let alan: Account;
    let bea: Account;
    let dev: Account;
    let giftId = '';
    let batchId = '';

    beforeAll(async () => {
      alan = await signUp('alan');
      bea = await signUp('bea');
      dev = await signUp('dev');
      await befriend(alan, bea); // friends since just now: both adults, so no wait
      await fund(alan);
    });

    it('charges the sender as a gift, gives the item, and posts one gift message', async () => {
      const before = await zer(alan);
      const res = await giftDm(alan, bea, BG);
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.sent).toEqual([bea.id]);
      expect(body.skipped).toEqual([]);
      expect(body.balance.zer).toBe(before - 100);
      batchId = body.batchId;

      const rows = await giftRows(alan);
      expect(rows).toHaveLength(1);
      giftId = rows[0]!.id;
      expect(rows[0]!.batch_id).toBe(batchId);

      // the ledger tells a gift from a purchase, and points at the gift
      const ledger = await pool.query(
        `SELECT reason, ref_id, amount FROM wallet_ledger WHERE user_id = $1 AND reason = 'gift'`,
        [alan.id],
      );
      expect(ledger.rows).toEqual([{ reason: 'gift', ref_id: giftId, amount: -100 }]);
      expect(await owns(bea, BG)).toEqual({ quantity: 1, source: 'gift' });

      const { lo, hi } = canonicalPair(alan.id, bea.id);
      const messages = await pool.query(
        `SELECT sender_id, kind, body, gift_batch_id FROM dm_messages WHERE user_lo = $1 AND user_hi = $2`,
        [lo, hi],
      );
      expect(messages.rows).toEqual([{ sender_id: alan.id, kind: 'gift', body: null, gift_batch_id: batchId }]);

      // the sender's own view of it comes back, to draw without a refetch
      expect(body.message).toMatchObject({ kind: 'gift', body: null, senderId: alan.id, game: null });
      expect(body.message.gift).toMatchObject({
        batchId,
        sku: BG,
        tier: 'common',
        myGiftId: null,
        equippable: null,
        recipients: [{ name: bea.username, isMe: false, opened: false }],
      });
      expect(body.message.gift).not.toHaveProperty('price');
    });

    it('reaches the recipient live, as a message and as a gift, and in their notifications', async () => {
      // The events of the send above were recorded before this test's reset, so send another non-unique item.
      const res = await giftDm(alan, bea, POWER);
      expect(res.statusCode).toBe(200);
      const { batchId: b2 } = res.json();
      const dm = pushedTo(bea.id, 'dm');
      expect(dm).toHaveLength(1);
      expect(dm[0]).toMatchObject({ from: alan.id, fromUsername: alan.username });
      expect((dm[0]!.message as { gift: { myGiftId: string | null } }).gift.myGiftId).not.toBeNull();

      const received = pushedTo(bea.id, 'gift_received');
      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({
        batchId: b2,
        from: { name: alan.username },
        chat: { kind: 'dm', userId: alan.id },
        card: { sku: POWER, myOpened: false, recipients: [{ isMe: true }] },
      });
      // nothing went to anyone else
      expect(pushed.every((p) => p.to === bea.id)).toBe(true);

      const note = await pool.query<{ category: string; title: string; body: string; data: Record<string, string> }>(
        `SELECT category, title, body, data FROM notifications WHERE user_id = $1 AND data->>'batchId' = $2`,
        [bea.id, b2],
      );
      expect(note.rows).toHaveLength(1);
      expect(note.rows[0]).toMatchObject({ category: 'friends', title: 'You have a gift' });
      expect(note.rows[0]!.body).toContain(alan.username);
      expect(note.rows[0]!.data).toMatchObject({
        kind: 'gift',
        giftId: received[0]!.giftId,
        batchId: b2,
        chat: `dm:${alan.id}`,
      });
    });

    it('shows the gift in the thread to each side as theirs to see', async () => {
      const asBea = (await call('GET', `/chat/${alan.id}/messages`, bea)).json().messages;
      const card = asBea.find((m: { gift: { batchId: string } | null }) => m.gift?.batchId === batchId);
      expect(card).toMatchObject({ kind: 'gift', body: null, game: null });
      expect(card.gift).toMatchObject({
        myGiftId: giftId,
        myOpened: false,
        equippable: 'background',
        recipients: [{ name: bea.username, isMe: true, opened: false }],
      });

      const asAlan = (await call('GET', `/chat/${bea.id}/messages`, alan)).json().messages;
      const sent = asAlan.find((m: { gift: { batchId: string } | null }) => m.gift?.batchId === batchId);
      expect(sent.gift).toMatchObject({ myGiftId: null, equippable: null, recipients: [{ isMe: false }] });

      // a text message keeps its shape, with the new fields saying so
      const text = await call('POST', `/chat/${bea.id}/messages`, alan, { body: 'Ji te re!' });
      expect(text.json()).toMatchObject({ kind: 'text', body: 'Ji te re!', gift: null, game: null });
    });

    it('lists the conversation by what its last message is', async () => {
      await giftDm(alan, bea, POWER);
      const convo = (await call('GET', '/chat/conversations', bea)).json().conversations.find(
        (c: { userId: string }) => c.userId === alan.id,
      );
      // the apps write their own line from the kind; old builds print the stand-in
      expect(convo).toMatchObject({ lastKind: 'gift', lastMessage: '🎁 Gift', lastFromMe: false });
    });

    it('opens once: opened and seen, the sender told, and opening again is harmless', async () => {
      const res = await call('POST', `/gifts/${giftId}/open`, bea);
      expect(res.statusCode).toBe(200);
      expect(res.json().equippable).toBe('background');
      expect(res.json().card).toMatchObject({ batchId, myGiftId: giftId, myOpened: true, recipients: [{ opened: true }] });
      // and says who it is from
      expect(res.json().card.from).toMatchObject({ userId: alan.id, username: alan.username });
      const row = await pool.query(`SELECT opened_at IS NOT NULL AS opened, seen_at IS NOT NULL AS seen FROM gifts WHERE id = $1`, [
        giftId,
      ]);
      expect(row.rows[0]).toEqual({ opened: true, seen: true });
      expect(pushedTo(alan.id, 'gift_opened')).toEqual([{ type: 'gift_opened', batchId, giftId }]);

      const again = await call('POST', `/gifts/${giftId}/open`, bea);
      expect(again.statusCode).toBe(200);
      expect(pushedTo(alan.id, 'gift_opened')).toHaveLength(1);

      // the sender's card says so when fetched again
      const card = await call('GET', `/gifts/batches/${batchId}`, alan);
      expect(card.json().card.recipients).toEqual([expect.objectContaining({ opened: true })]);
    });

    it('is opened only by its recipient, and its card shown only to the two of them', async () => {
      expect((await call('POST', `/gifts/${giftId}/open`, alan)).statusCode).toBe(404);
      expect((await call('POST', `/gifts/${giftId}/open`, dev)).statusCode).toBe(404);
      expect((await call('GET', `/gifts/batches/${batchId}`, dev)).statusCode).toBe(404);
    });

    it('refuses anyone who is not a friend, for the gift and for the picker', async () => {
      const res = await giftDm(alan, dev, POWER);
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('NOT_FRIENDS');
      expect((await call('GET', `/gifts/catalog?to=${dev.id}`, alan)).json().code).toBe('NOT_FRIENDS');
    });

    it('refuses a gift in a direct message to anyone but the person in it', async () => {
      const res = await call('POST', '/gifts', alan, {
        sku: POWER,
        toUserIds: [bea.id],
        chat: { kind: 'dm', userId: dev.id },
        idempotencyKey: key(),
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('BAD_RECIPIENTS');
    });

    it('refuses to give something that costs nothing', async () => {
      const before = await zer(alan);
      const res = await giftDm(alan, bea, FREE);
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('NOT_GIFTABLE');
      expect(await zer(alan)).toBe(before);
    });

    it('skips a friend who owns it already, and charges nothing for them', async () => {
      const before = await zer(alan);
      const res = await giftDm(alan, bea, BG);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ sent: [], skipped: [{ userId: bea.id, reason: 'already_owned' }], message: null });
      expect(await zer(alan)).toBe(before);
      expect(pushed).toEqual([]);
    });

    it('moves nothing when the sender cannot afford it', async () => {
      const poor = await signUp('poor');
      await befriend(poor, bea);
      const res = await giftDm(poor, bea, POWER);
      expect(res.statusCode).toBe(402);
      expect(await giftRows(poor)).toEqual([]);
      const { lo, hi } = canonicalPair(poor.id, bea.id);
      expect((await pool.query(`SELECT 1 FROM dm_messages WHERE user_lo = $1 AND user_hi = $2`, [lo, hi])).rowCount).toBe(0);
    });

    it('ends with a block, which ends the friendship', async () => {
      const ola = await signUp('ola');
      await befriend(alan, ola);
      await pool.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [ola.id, alan.id]);
      await pool.query(`DELETE FROM friendships WHERE user_lo = LEAST($1::uuid, $2::uuid) AND user_hi = GREATEST($1::uuid, $2::uuid)`, [
        ola.id,
        alan.id,
      ]);
      const res = await giftDm(alan, ola, POWER);
      // The answer any non-friend gets; nothing says it was a block.
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('NOT_FRIENDS');
    });

    it('is from a former member once the sender’s account is deleted', async () => {
      const gone = await signUp('gone');
      await befriend(gone, dev);
      await fund(gone);
      expect((await giftDm(gone, dev, POWER)).json().sent).toEqual([dev.id]);
      await pool.query(`UPDATE users SET deleted_at = now(), username = 'deleted_' || substr(id::text, 1, 8) WHERE id = $1`, [
        gone.id,
      ]);
      const list = (await call('GET', '/me/gifts', dev)).json().gifts;
      expect(list).toEqual([expect.objectContaining({ sku: POWER, from: null })]);
    });

    it('asks for the birth month first, as a message does', async () => {
      const unknown = await signUp('nobirth');
      await befriend(unknown, bea);
      await pool.query(`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [unknown.id]);
      expect((await giftDm(unknown, bea, POWER)).statusCode).toBe(428);
    });
  });

  describe('a gift that was given', () => {
    it('stays with whoever was given it, and can never be passed on to someone else', async () => {
      const giver = await signUp('passgiver');
      const taker = await signUp('passtaker');
      const third = await signUp('passthird');
      await befriend(giver, taker);
      await befriend(taker, third);
      await fund(giver);
      await pool.query(`INSERT INTO gift_bag (user_id, sku, count) VALUES ($1, $2, 2)`, [giver.id, CAY]);
      expect((await giftDm(giver, taker, GUL)).json().sent).toEqual([taker.id]);
      expect((await call('POST', '/gifts', giver, { sku: CAY, toUserIds: [taker.id], chat: { kind: 'dm', userId: taker.id }, idempotencyKey: key(), fromBag: true })).json().sent).toEqual([taker.id]);
      // what was given is the taker's to keep: it is owned, never put in their bag to give again
      expect(await owns(taker, GUL)).toMatchObject({ source: 'gift' });
      expect((await pool.query(`SELECT 1 FROM gift_bag WHERE user_id = $1 AND count > 0`, [taker.id])).rowCount).toBe(0);
      for (const sku of [GUL, CAY]) {
        const res = await call('POST', '/gifts', taker, { sku, toUserIds: [third.id], chat: { kind: 'dm', userId: third.id }, idempotencyKey: key(), fromBag: true });
        expect(res.json().code).toBe('BAG_EMPTY');
      }
      expect(await owns(third, GUL)).toBeNull();
    });
  });

  describe('a block after the gift', () => {
    // A block hides the direct messages from both sides, and a gift in them is part of that thread.
    let sid: Account;
    let ria: Account; // fifteen
    let batchId = '';
    let giftId = '';

    beforeAll(async () => {
      sid = await signUp('sid');
      ria = await signUp('ria', bornYearsAgo(15));
      await befriend(ria, sid, 25);
      await fund(sid);
      const res = await giftDm(sid, ria, BG);
      expect(res.json().sent).toEqual([ria.id]);
      batchId = res.json().batchId;
      giftId = (await giftRows(sid))[0]!.id;
      const block = await call('POST', `/friends/${sid.id}/block`, ria);
      expect(block.statusCode).toBe(200);
    });

    it('lets the recipient open it, and tells the person they blocked nothing', async () => {
      const res = await call('POST', `/gifts/${giftId}/open`, ria);
      expect(res.statusCode).toBe(200);
      expect(res.json().card).toMatchObject({ myGiftId: giftId, myOpened: true });
      expect(pushed).toEqual([]);
    });

    it('shows the card to neither of them, as the thread it was in', async () => {
      expect((await call('GET', `/chat/${ria.id}/messages`, sid)).json().messages).toEqual([]);
      const asSender = await call('GET', `/gifts/batches/${batchId}`, sid);
      expect(asSender.statusCode).toBe(404);
      expect(asSender.json().code).toBe('GIFT_NOT_FOUND');
      expect((await call('GET', `/gifts/batches/${batchId}`, ria)).statusCode).toBe(404);
    });

    it('and once it is lifted, the card is back', async () => {
      expect((await call('DELETE', `/friends/${sid.id}/block`, ria)).statusCode).toBe(200);
      const card = await call('GET', `/gifts/batches/${batchId}`, sid);
      expect(card.statusCode).toBe(200);
      expect(card.json().card.recipients).toEqual([expect.objectContaining({ name: ria.username, opened: true })]);
    });
  });

  describe('a retry', () => {
    let cal: Account;
    let dot: Account;

    beforeAll(async () => {
      cal = await signUp('cal');
      dot = await signUp('dot');
      await befriend(cal, dot);
      await fund(cal);
    });

    it('returns the stored result and pays, posts and tells nobody twice', async () => {
      const k = key();
      const before = await zer(cal);
      const first = await giftDm(cal, dot, POWER, k);
      const again = await giftDm(cal, dot, POWER, k);
      expect(first.statusCode).toBe(200);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ batchId: first.json().batchId, sent: [dot.id], skipped: [], message: null });
      expect(await zer(cal)).toBe(before - 20);
      expect(await giftRows(cal)).toHaveLength(1);
      const { lo, hi } = canonicalPair(cal.id, dot.id);
      expect((await pool.query(`SELECT 1 FROM dm_messages WHERE user_lo = $1 AND user_hi = $2`, [lo, hi])).rowCount).toBe(1);
      expect(pushedTo(dot.id, 'gift_received')).toHaveLength(1);
    });

    it('sent twice at once, still happens once — and both answers say it did', async () => {
      const k = key();
      const before = await zer(cal);
      const [a, b] = await Promise.all([giftDm(cal, dot, POWER, k), giftDm(cal, dot, POWER, k)]);
      expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
      expect(a.json().batchId).toBe(b.json().batchId);
      expect(a.json().sent).toEqual([dot.id]);
      expect(b.json().sent).toEqual([dot.id]);
      expect(await zer(cal)).toBe(before - 20);
      expect((await giftRows(cal)).filter((r) => r.batch_id === a.json().batchId)).toHaveLength(1);
    });

    it('cannot be reused for a different item', async () => {
      const k = key();
      expect((await giftDm(cal, dot, POWER, k)).statusCode).toBe(200);
      const other = await giftDm(cal, dot, BG, k);
      expect(other.statusCode).toBe(409);
      expect(other.json().code).toBe('IDEMPOTENCY_REUSED');
    });
  });

  describe('a failure after the gift is made', () => {
    it('still tells the recipient, before the answer to the sender is built', async () => {
      // The gift is committed by then and a retry replays it without telling anyone, so telling cannot wait on the answer.
      const tia = await signUp('tia');
      const uli = await signUp('uli');
      await befriend(tia, uli);
      await fund(tia);
      vi.spyOn(WalletService.prototype, 'balances').mockRejectedValueOnce(new Error('timeout exceeded when trying to connect'));
      const k = key();
      const res = await giftDm(tia, uli, POWER, k);
      expect(res.statusCode).toBe(503);

      expect(pushedTo(uli.id, 'dm')).toHaveLength(1);
      expect(pushedTo(uli.id, 'gift_received')).toHaveLength(1);
      const note = await pool.query(`SELECT 1 FROM notifications WHERE user_id = $1 AND data->>'kind' = 'gift'`, [uli.id]);
      expect(note.rowCount).toBe(1);

      // The retry gets the answer from what was done.
      const again = await giftDm(tia, uli, POWER, k);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ sent: [uli.id], skipped: [], balance: { zer: 10_000 - 20 } });
      expect(pushedTo(uli.id, 'gift_received')).toHaveLength(1);
    });
  });

  describe('a key used before in another chat', () => {
    // A retry must be the same request in the same chat; otherwise a key could add people to a gift posted elsewhere.
    let ole: Account;
    let pia: Account;
    let kit: Account; // fifteen; ole's friend, not pia's
    let g1 = '';
    let g2 = '';

    beforeAll(async () => {
      ole = await signUp('ole');
      pia = await signUp('pia');
      kit = await signUp('kit', bornYearsAgo(15));
      await befriend(ole, pia);
      await befriend(kit, ole, 25);
      await fund(ole);
      g1 = await group('Key club one', ole, [pia, kit]);
      g2 = await group('Key club two', ole, [pia, kit]);
    });

    // each test on a day of its own, so the caps stay out of it
    beforeEach(async () => {
      await pool.query(`UPDATE gifts SET created_at = created_at - interval '25 hours' WHERE from_user_id = $1`, [ole.id]);
    });

    /** Nothing more given, paid, posted or told than before the refused send. */
    const expectNothingMore = async (before: { zer: number; gifts: number; messages: number }) => {
      expect(await zer(ole)).toBe(before.zer);
      expect(await giftRows(ole)).toHaveLength(before.gifts);
      expect(await groupMessages()).toBe(before.messages);
      expect(pushed).toEqual([]);
      expect(published).toEqual([]);
    };
    const groupMessages = async () =>
      (await pool.query<{ n: number }>(`SELECT count(*)::int n FROM group_messages WHERE group_id = ANY($1::uuid[])`, [[g1, g2]]))
        .rows[0]!.n;
    const state = async () => ({ zer: await zer(ole), gifts: (await giftRows(ole)).length, messages: await groupMessages() });

    it('from a direct message, is refused in a group, and adds nobody to the first gift', async () => {
      const k = key();
      const first = await giftDm(ole, pia, POWER, k);
      expect(first.json().sent).toEqual([pia.id]);
      pushed = [];
      published = [];

      const before = await state();
      const res = await giftGroup(ole, g1, [pia, kit], POWER, k);
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('IDEMPOTENCY_REUSED');
      await expectNothingMore(before);

      // the direct message's card still lists pia alone, for pia
      const asPia = (await call('GET', `/chat/${ole.id}/messages`, pia)).json().messages;
      const card = asPia.find((m: { gift: { batchId: string } | null }) => m.gift?.batchId === first.json().batchId);
      expect(card.gift.recipients).toEqual([expect.objectContaining({ name: pia.username, isMe: true })]);
    });

    it('from one group, is refused in another', async () => {
      const k = key();
      expect((await giftGroup(ole, g1, [pia], POWER, k)).json().sent).toEqual([pia.id]);
      pushed = [];
      published = [];
      const before = await state();
      const res = await giftGroup(ole, g2, [pia, kit], POWER, k);
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('IDEMPOTENCY_REUSED');
      await expectNothingMore(before);
    });

    it('from a group, is refused in a direct message', async () => {
      const k = key();
      expect((await giftGroup(ole, g2, [kit], POWER, k)).json().sent).toEqual([kit.id]);
      pushed = [];
      published = [];
      const before = await state();
      const res = await giftDm(ole, kit, POWER, k);
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('IDEMPOTENCY_REUSED');
      await expectNothingMore(before);
    });

    it('is refused when it was used for two gifts, which no one request made', async () => {
      // One key, two sends in the same group to different friends: two gifts with their own messages, so a request
      // naming both retries neither.
      const k = key();
      const a = await giftGroup(ole, g1, [kit], POWER, k);
      const b = await giftGroup(ole, g1, [pia], POWER, k);
      expect(a.json().batchId).not.toBe(b.json().batchId);
      pushed = [];
      published = [];
      const res = await giftGroup(ole, g1, [kit, pia], POWER, k);
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('IDEMPOTENCY_REUSED');
    });

    it('whose gift has lost its message, is refused in a group and only answered from in a direct message', async () => {
      // The group is gone with its messages, so nothing says where the gift was.
      const gone = await group('Key club gone', ole, [pia, kit]);
      const k = key();
      const first = await giftGroup(ole, gone, [pia], POWER, k);
      expect(first.json().sent).toEqual([pia.id]);
      await pool.query(`DELETE FROM groups WHERE id = $1`, [gone]);
      pushed = [];
      published = [];
      const before = await state();

      // in a group it could add kit to a gift whose chat is not this one…
      const elsewhere = await giftGroup(ole, g1, [pia, kit], POWER, k);
      expect(elsewhere.statusCode).toBe(409);
      expect(elsewhere.json().code).toBe('IDEMPOTENCY_REUSED');
      // …to pia alone, who has it, so all it can do is say what was given.
      const again = await giftDm(ole, pia, POWER, k);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ batchId: first.json().batchId, sent: [pia.id], skipped: [], message: null });
      await expectNothingMore(before);
    });

    it('in the same group, still reaches a friend the first try skipped, on the message it posted', async () => {
      const k = key();
      // kit is skipped the first time (a friendship of an hour, with a minor)…
      await befriend(kit, ole, 1);
      const first = await giftGroup(ole, g2, [pia, kit], BG, k);
      expect(first.json()).toMatchObject({ sent: [pia.id], skipped: [{ userId: kit.id, reason: 'not_allowed' }] });
      // …and reached by the retry, once the day has passed
      await befriend(kit, ole, 25);
      const again = await giftGroup(ole, g2, [pia, kit], BG, k);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ batchId: first.json().batchId, sent: [pia.id, kit.id], message: null });
      const messages = await pool.query(`SELECT 1 FROM group_messages WHERE gift_batch_id = $1`, [first.json().batchId]);
      expect(messages.rowCount).toBe(1);
    });
  });

  describe('two friends gifting the same thing at once', () => {
    it('gives it once: one is sent, the other is told they own it, and only one pays', async () => {
      const rae = await signUp('rae');
      const sam = await signUp('sam');
      const tess = await signUp('tess');
      await befriend(sam, rae);
      await befriend(tess, rae);
      await fund(sam);
      await fund(tess);

      // a few rounds, each a fresh item, so the race is run more than once
      for (const item of RACE) {
        const [a, b] = await Promise.all([giftDm(sam, rae, item), giftDm(tess, rae, item)]);
        expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
        const results = [a.json(), b.json()];
        expect(results.filter((r) => r.sent.length === 1)).toHaveLength(1);
        expect(results.filter((r) => r.skipped[0]?.reason === 'already_owned')).toHaveLength(1);
        expect(await owns(rae, item)).toEqual({ quantity: 1, source: 'gift' });
        const paid = await pool.query(
          `SELECT count(*)::int n FROM gifts WHERE to_user_id = $1 AND sku = $2`,
          [rae.id, item],
        );
        expect(paid.rows[0].n).toBe(1);
      }
      // 3 items × 100 Zêr, paid between them, never twice for one item
      expect((await zer(sam)) + (await zer(tess))).toBe(20_000 - 3 * 100);
    });

    it('two people giving the same friends something, listed the other way round, both go through', async () => {
      // Not unique, so each friend gets two; without one lock order, each send would hold one friend's item while waiting
      // for the other's.
      const pat = await signUp('pat');
      const quin = await signUp('quin');
      const f0 = await signUp('wayf0');
      const f1 = await signUp('wayf1');
      for (const s of [pat, quin]) {
        for (const f of [f0, f1]) await befriend(s, f);
        await fund(s);
      }
      const gid = await group('Both ways', pat, [quin, f0, f1]);
      const rounds = 8;
      for (let i = 0; i < rounds; i++) {
        const [a, b] = await Promise.all([giftGroup(pat, gid, [f0, f1], POWER), giftGroup(quin, gid, [f1, f0], POWER)]);
        expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
        expect(a.json().sent).toEqual([f0.id, f1.id]);
        expect(b.json().sent).toEqual([f1.id, f0.id]);
        // the next round on another day, so the caps stay out of it
        await pool.query(
          `UPDATE gifts SET created_at = created_at - interval '25 hours' WHERE from_user_id = ANY($1::uuid[])`,
          [[pat.id, quin.id]],
        );
      }
      expect((await owns(f0, POWER))!.quantity).toBe(2 * rounds);
      expect((await owns(f1, POWER))!.quantity).toBe(2 * rounds);
    });

    it('and being given it while buying it: one of the two, never both', async () => {
      const uma = await signUp('uma');
      const vic = await signUp('vic');
      await befriend(vic, uma);
      await fund(uma);
      await fund(vic);
      const [gift, buy] = await Promise.all([
        giftDm(vic, uma, BUY_RACE),
        call('POST', '/shop/purchase', uma, { sku: BUY_RACE, idempotencyKey: key() }),
      ]);
      const gave = gift.statusCode === 200 && gift.json().sent.length === 1;
      const bought = buy.statusCode === 200;
      expect(gave !== bought).toBe(true);
      expect((await owns(uma, BUY_RACE))!.quantity).toBe(1);
      if (!bought) expect(buy.json().code).toBe('ALREADY_OWNED');
      if (!gave) expect(gift.json().skipped).toEqual([{ userId: uma.id, reason: 'already_owned' }]);
    });
  });

  describe('a friendship with someone who is not a known adult', () => {
    let wes: Account;
    let kid: Account;

    beforeAll(async () => {
      wes = await signUp('wes');
      kid = await signUp('kid', bornYearsAgo(15));
      await befriend(kid, wes); // the minor's own request, accepted just now
      await fund(wes);
      await fund(kid);
    });

    it('waits a day before a gift can pass, either way', async () => {
      const before = await zer(wes);
      const res = await giftDm(wes, kid, POWER);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ sent: [], skipped: [{ userId: kid.id, reason: 'not_allowed' }] });
      expect(await zer(wes)).toBe(before);
      expect((await giftDm(kid, wes, POWER)).json().skipped).toEqual([{ userId: wes.id, reason: 'not_allowed' }]);

      // the shop's button says so its own way
      const shop = await call('POST', '/shop/gift', wes, { sku: POWER, toUserId: kid.id, idempotencyKey: key() });
      expect(shop.statusCode).toBe(403);
      expect(shop.json().code).toBe('GIFT_NOT_ALLOWED');
    });

    it('and then lets it through', async () => {
      await befriend(kid, wes, 25);
      expect((await giftDm(wes, kid, POWER)).json().sent).toEqual([kid.id]);
      expect((await giftDm(kid, wes, POWER)).json().sent).toEqual([wes.id]);
    });

    it('never offers or lets go the clove apple, a token of courtship, where someone is under 18', async () => {
      const CLOVE = giftSku('sev-mexek');
      const offered = async (from: Account, to: Account) =>
        ((await call('GET', `/gifts/catalog?to=${to.id}`, from)).json().items as { sku: string }[]).map((i) => i.sku);
      expect(await offered(wes, kid)).not.toContain(CLOVE);
      expect(await offered(kid, wes)).not.toContain(CLOVE);
      const before = await zer(wes);
      expect((await giftDm(wes, kid, CLOVE)).json()).toMatchObject({ sent: [], skipped: [{ userId: kid.id, reason: 'not_allowed' }] });
      expect(await zer(wes)).toBe(before);
      expect((await giftDm(kid, wes, CLOVE)).json().code).toBe('ITEM_UNAVAILABLE');
      // between two adults it is on the shelf and goes
      const una = await signUp('una');
      await befriend(wes, una, 25);
      expect(await offered(wes, una)).toContain(CLOVE);
      expect((await giftDm(wes, una, CLOVE)).json().sent).toEqual([una.id]);
    });

    it('counts an account whose age is not on record as not known to be an adult', async () => {
      const xan = await signUp('xan');
      const yul = await signUp('yul');
      await befriend(xan, yul);
      await fund(xan);
      // an older account that never answered: it cannot send (428), but it can be sent to
      await pool.query(`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [yul.id]);
      expect((await giftDm(xan, yul, POWER)).json().skipped).toEqual([{ userId: yul.id, reason: 'not_allowed' }]);
    });
  });

  describe('the daily caps', () => {
    const { adult: ADULT, young: YOUNG } = GIFT_DAY_CAPS;
    /**
     * Gifts given earlier, a second apart, straight into the table, so a test starts near a cap without sending each one.
     * One statement for them all: thousands of round trips would outlast the test's time on a busy runner.
     */
    const pastGifts = async (from: Account, to: Account, n: number, hoursAgo = 1): Promise<void> => {
      await pool.query(
        `INSERT INTO gifts (from_user_id, to_user_id, sku, price, currency, created_at)
         SELECT $1, $2, $3, 20, 'zer', now() - make_interval(hours => $4) + make_interval(secs => i)
           FROM generate_series(0, $5::int - 1) AS i`,
        [from.id, to.id, POWER, hoursAgo, n],
      );
    };
    const dayLeft = async (from: Account, to: Account) =>
      (await call('GET', `/gifts/catalog?to=${to.id}`, from)).json().dayLeft as { userId: string; left: number; moreAt: string | null }[];

    it(`lets ${ADULT.perFriend} gifts reach one adult friend from another in 24 hours, then waits`, async () => {
      const zed = await signUp('zed');
      const ana = await signUp('ana');
      await befriend(zed, ana);
      await fund(zed);
      await pastGifts(zed, ana, ADULT.perFriend - 1, 2);
      // the sheet says what is left before anything is picked
      expect(await dayLeft(zed, ana)).toEqual([{ userId: ana.id, left: 1, moreAt: null }]);
      expect((await giftDm(zed, ana, POWER)).json().sent).toEqual([ana.id]);
      const full = await dayLeft(zed, ana);
      expect(full).toHaveLength(1);
      expect(full[0]!.left).toBe(0);
      // the oldest of the day's gifts to them, two hours old, frees a place in 22 hours
      const hours = (Date.parse(full[0]!.moreAt!) - Date.now()) / 3_600_000;
      expect(hours).toBeGreaterThan(21.9);
      expect(hours).toBeLessThan(22.1);

      const before = await zer(zed);
      const over = await giftDm(zed, ana, POWER);
      expect(over.json()).toMatchObject({ sent: [], skipped: [{ userId: ana.id, reason: 'daily_limit' }] });
      expect(await zer(zed)).toBe(before);
      expect((await call('POST', '/shop/gift', zed, { sku: POWER, toUserId: ana.id, idempotencyKey: key() })).json().code).toBe(
        'GIFT_DAILY_LIMIT',
      );

      // a rolling day: once the first is more than 24 hours old, there is room again
      await pool.query(
        `UPDATE gifts SET created_at = now() - interval '25 hours'
          WHERE id = (SELECT id FROM gifts WHERE from_user_id = $1 ORDER BY created_at LIMIT 1)`,
        [zed.id],
      );
      expect((await giftDm(zed, ana, POWER)).json().sent).toEqual([ana.id]);
    });

    it(`keeps a friend under 18 to ${YOUNG.perFriend} gifts a day from anyone, and an adult to ${YOUNG.perFriend} from them`, async () => {
      const ola = await signUp('capola');
      const teen = await signUp('capteen', bornYearsAgo(15));
      await befriend(teen, ola, 25);
      await fund(ola);
      await fund(teen);
      expect(await dayLeft(ola, teen)).toEqual([{ userId: teen.id, left: YOUNG.perFriend, moreAt: null }]);
      await pastGifts(ola, teen, YOUNG.perFriend - 1);
      expect((await giftDm(ola, teen, POWER)).json().sent).toEqual([teen.id]);
      expect((await giftDm(ola, teen, POWER)).json().skipped).toEqual([{ userId: teen.id, reason: 'daily_limit' }]);
      expect((await dayLeft(ola, teen))[0]!.left).toBe(0);
      // the other way the young caps hold too
      await pastGifts(teen, ola, YOUNG.perFriend - 1);
      expect((await giftDm(teen, ola, POWER)).json().sent).toEqual([ola.id]);
      expect((await giftDm(teen, ola, POWER)).json().skipped).toEqual([{ userId: ola.id, reason: 'daily_limit' }]);
    });

    it(`lets one adult give ${ADULT.sent} gifts in 24 hours, counting each friend`, async () => {
      const ben = await signUp('ben');
      await fund(ben);
      const friends: Account[] = [];
      for (let i = 0; i < 4; i++) {
        const f = await signUp(`benf${i}`);
        await befriend(ben, f);
        friends.push(f);
      }
      // Gifts given earlier today to friends outside this group, up to two short of the cap.
      const others: Account[] = [];
      for (let i = 0; i < Math.ceil((ADULT.sent - 2) / ADULT.perFriend); i++) {
        const o = await signUp(`beno${i}`);
        await befriend(ben, o);
        others.push(o);
      }
      const earlier = ADULT.sent - 2;
      for (const [j, o] of others.entries()) await pastGifts(ben, o, Math.ceil((earlier - j) / others.length));
      expect((await dayLeft(ben, friends[0]!))[0]!.left).toBe(2);
      const gid = await group('Cap club', ben, friends);
      const res = await giftGroup(ben, gid, friends, POWER);
      expect(res.statusCode).toBe(200);
      // in the order asked: the first two fit, the rest wait
      expect(res.json().sent).toEqual([friends[0]!.id, friends[1]!.id]);
      expect(res.json().skipped).toEqual([
        { userId: friends[2]!.id, reason: 'daily_limit' },
        { userId: friends[3]!.id, reason: 'daily_limit' },
      ]);
    });

    it(`lets one adult be given ${ADULT.received} gifts in 24 hours, from everyone together, and says no more without saying when`, async () => {
      // a farm of fresh accounts, each well inside its own caps, feeding one main account
      const main = await signUp('farmmain');
      const farm: Account[] = [];
      for (let i = 0; i < 3; i++) {
        const f = await signUp(`farm${i}`);
        await befriend(f, main);
        await fund(f);
        farm.push(f);
      }
      // what others gave earlier today, up to two short of the cap
      const earlier = await signUp('farmold');
      await pastGifts(earlier, main, ADULT.received - 2);
      let given = 0;
      for (const f of farm) {
        const res = await giftDm(f, main, POWER);
        expect(res.statusCode).toBe(200);
        given += res.json().sent.length;
      }
      expect(given).toBe(2);
      // a sender learns the day is full, but not when others' gifts to them were given
      expect(await dayLeft(farm[2]!, main)).toEqual([{ userId: main.id, left: 0, moreAt: null }]);

      // whoever tries next is told the day is full, and pays nothing
      const late = farm.at(-1)!;
      const before = await zer(late);
      const over = await call('POST', '/shop/gift', late, { sku: POWER, toUserId: main.id, idempotencyKey: key() });
      expect(over.statusCode).toBe(429);
      expect(over.json().code).toBe('GIFT_DAILY_LIMIT');
      expect(await zer(late)).toBe(before);
    });

    it('holds the count under concurrent senders: never more than the cap reaches one person', async () => {
      const main = await signUp('rushmain');
      const earlier = await signUp('rushold');
      await pastGifts(earlier, main, ADULT.received - 4);
      const senders: Account[] = [];
      for (let i = 0; i < 8; i++) {
        const f = await signUp(`rush${i}`);
        await befriend(f, main);
        await fund(f);
        senders.push(f);
      }
      const answers = await Promise.all(senders.map((f) => giftDm(f, main, POWER)));
      expect(answers.every((a) => a.statusCode === 200)).toBe(true);
      const sent = answers.reduce((n, a) => n + a.json().sent.length, 0);
      expect(sent).toBe(4);
      expect((await owns(main, POWER))!.quantity).toBe(4);
      // only the senders whose gift went were charged
      const charged = await pool.query<{ n: number }>(
        `SELECT count(*)::int n FROM wallet_ledger WHERE user_id = ANY($1::uuid[]) AND reason = 'gift'`,
        [senders.map((f) => f.id)],
      );
      expect(charged.rows[0]!.n).toBe(4);
    });
  });

  describe('accounts paused from moving value', () => {
    it('refuses a gift from an account on a payment-fraud hold, and from a confirmed bot, and charges nothing', async () => {
      const held = await signUp('heldgiver');
      const bot = await signUp('botgiver');
      const friend = await signUp('heldfriend');
      for (const a of [held, bot]) {
        await befriend(a, friend);
        await fund(a);
      }
      await pool.query(`INSERT INTO account_holds (user_id, reason) VALUES ($1, 'VELOCITY')`, [held.id]);
      await pool.query(
        `INSERT INTO bot_scores (user_id, score, tier, flagged, status) VALUES ($1, 0.99, 'flagged', true, 'confirmed')`,
        [bot.id],
      );
      for (const a of [held, bot]) {
        const before = await zer(a);
        const res = await giftDm(a, friend, POWER);
        expect(res.statusCode).toBe(403);
        expect(res.json().code).toBe('GIFTS_PAUSED');
        const shop = await call('POST', '/shop/gift', a, { sku: POWER, toUserId: friend.id, idempotencyKey: key() });
        expect(shop.statusCode).toBe(403);
        expect(await zer(a)).toBe(before);
      }
      expect(await owns(friend, POWER)).toBeNull();
    });

    it('refuses a gift to yourself', async () => {
      const solo = await signUp('selfgift');
      await fund(solo);
      const res = await giftDm(solo, solo, POWER);
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('GIFT_TO_SELF');
    });
  });

  describe('a child’s profile', () => {
    it('is given nothing, even by a friend, and gives nothing by any door', async () => {
      const giver = await signUp('kidgiver');
      await fund(giver);
      const kid = (
        await pool.query<{ id: string }>(
          `INSERT INTO users (email, username, display_name, birth_year, birth_month, kind, leagues_enabled, profile_visibility)
           VALUES (NULL, $1, 'Rojîn', extract(year FROM now())::int - 8, 1, 'child', false, 'nobody') RETURNING id`,
          [`gf_childp_${suffix}`.slice(0, 30)],
        )
      ).rows[0]!.id;
      const child: Account = { id: kid, token: await issueAccessToken(config, { sub: kid, ver: 0 }), username: '' };
      try {
        // A child has no friends; a friendship written straight in stands for one the app could never make.
        await befriend(giver, child, 48);
        const before = await zer(giver);
        const res = await giftDm(giver, child, POWER);
        expect(res.statusCode).toBe(200);
        expect(res.json()).toMatchObject({ sent: [], skipped: [{ userId: kid, reason: 'not_allowed' }] });
        expect(await owns(child, POWER)).toBeNull();
        expect(await zer(giver)).toBe(before);
        expect((await pool.query(`SELECT 1 FROM gifts WHERE to_user_id = $1 OR from_user_id = $1`, [kid])).rowCount).toBe(0);

        // The child gate refuses the child every door to giving, and the service refuses a child's send however it came.
        for (const [method, url, payload] of [
          ['POST', '/gifts', { sku: POWER, toUserIds: [giver.id], chat: { kind: 'dm', userId: giver.id }, idempotencyKey: key() }],
          ['GET', `/gifts/catalog?to=${giver.id}`, undefined],
          ['POST', '/shop/gift', { sku: POWER, toUserId: giver.id, idempotencyKey: key() }],
        ] as const) {
          const refused = await call(method, url, child, payload);
          expect(refused.statusCode, url).toBe(403);
          expect(refused.json().code, url).toBe('CHILD_PROFILE');
        }
        const service = new GiftService(pool, {} as GiftDeps);
        await expect(
          service.send({ fromId: kid, toIds: [giver.id], sku: POWER, chat: { kind: 'dm', userId: giver.id }, idempotencyKey: key() }),
        ).rejects.toMatchObject({ code: 'CHILD_PROFILE' });
      } finally {
        await pool.query(`DELETE FROM users WHERE id = $1`, [kid]);
      }
    });
  });

  describe('a gift in a group', () => {
    let gus: Account;
    let hal: Account;
    let ivy: Account;
    let jon: Account; // a member, not gus's friend
    let kai: Account; // gus's friend, not a member
    let gid = '';

    beforeAll(async () => {
      gus = await signUp('gus');
      hal = await signUp('hal');
      ivy = await signUp('ivy');
      jon = await signUp('jon');
      kai = await signUp('kai');
      for (const f of [hal, ivy, kai]) await befriend(gus, f);
      await fund(gus);
      gid = await group('Gift club', gus, [hal, ivy, jon]);
    });

    it('posts one message for every friend it reaches, and tells each of them', async () => {
      const before = await zer(gus);
      const run = await queriesDuring(app.db, () => giftGroup(gus, gid, [hal, ivy], POWER));
      const res = run.result;
      expect(res.statusCode).toBe(200);
      // The card is read once for the room, the sender and both recipients, and both are told in one statement, before
      // the giving badge is counted.
      const counting = run.statements.findIndex((sql) => sql.includes('badge_users'));
      const telling = counting < 0 ? run.statements : run.statements.slice(0, counting);
      expect(run.statements.filter((sql) => sql.includes('FROM gifts g JOIN shop_items i'))).toHaveLength(1);
      expect(telling.filter((sql) => sql.startsWith('INSERT INTO notifications'))).toHaveLength(1);
      const { batchId, sent, message } = res.json();
      expect(sent).toEqual([hal.id, ivy.id]);
      expect(await zer(gus)).toBe(before - 40);

      const messages = await pool.query(`SELECT kind, body, gift_batch_id FROM group_messages WHERE group_id = $1`, [gid]);
      expect(messages.rows).toEqual([{ kind: 'gift', body: null, gift_batch_id: batchId }]);
      expect(message).toMatchObject({ kind: 'gift', deleted: false, gift: { batchId } });

      // the room hears it once, on a card that is no one's in particular
      const room = published.filter((p) => p.room === `group:${gid}` && p.ev.type === 'group_msg');
      expect(room).toHaveLength(1);
      const roomCard = (room[0]!.ev.message as { gift: Record<string, unknown> }).gift;
      expect(roomCard).toMatchObject({
        myGiftId: null,
        recipients: [
          { name: hal.username, isMe: false },
          { name: ivy.username, isMe: false },
        ],
      });

      for (const to of [hal, ivy]) {
        const received = pushedTo(to.id, 'gift_received');
        expect(received).toHaveLength(1);
        expect(received[0]).toMatchObject({ batchId, chat: { kind: 'group', groupId: gid } });
        expect((received[0]!.card as { myGiftId: string | null }).myGiftId).not.toBeNull();
        const note = await pool.query<{ data: Record<string, string> }>(
          `SELECT data FROM notifications WHERE user_id = $1 AND data->>'batchId' = $2`,
          [to.id, batchId],
        );
        expect(note.rows[0]!.data.chat).toBe(`group:${gid}`);
      }
      // a group gift is not a direct message
      expect(pushed.some((p) => p.ev.type === 'dm')).toBe(false);
    });

    it('shows each member the card as theirs to see', async () => {
      const asHal = (await call('GET', `/groups/${gid}/chat`, hal)).json().messages;
      const forHal = asHal.find((m: { kind: string }) => m.kind === 'gift');
      expect(forHal).toMatchObject({ body: null, game: null });
      expect(forHal.gift.myGiftId).not.toBeNull();
      expect(forHal.gift.recipients.map((r: { isMe: boolean }) => r.isMe)).toEqual([true, false]);

      const asJon = (await call('GET', `/groups/${gid}/chat`, jon)).json().messages;
      const forJon = asJon.find((m: { kind: string }) => m.kind === 'gift');
      // an invite-only group's members see one another
      expect(forJon.gift).toMatchObject({
        myGiftId: null,
        recipients: [{ name: hal.username }, { name: ivy.username }],
      });
    });

    it('tells the group when one of them opens theirs', async () => {
      const halGift = (await pool.query<{ id: string; batch_id: string }>(
        `SELECT id, batch_id FROM gifts WHERE to_user_id = $1 AND from_user_id = $2`,
        [hal.id, gus.id],
      )).rows[0]!;
      const msg = (await pool.query<{ id: string }>(`SELECT id FROM group_messages WHERE gift_batch_id = $1`, [halGift.batch_id]))
        .rows[0]!;
      expect((await call('POST', `/gifts/${halGift.id}/open`, hal)).statusCode).toBe(200);
      expect(published.filter((p) => p.ev.type === 'group_msg_gift_opened')).toEqual([
        {
          room: `group:${gid}`,
          ev: { type: 'group_msg_gift_opened', groupId: gid, messageId: msg.id, batchId: halGift.batch_id },
        },
      ]);
      expect(pushedTo(gus.id, 'gift_opened')).toHaveLength(1);

      // a member fetches the card again and sees who opened theirs
      const card = (await call('GET', `/gifts/batches/${halGift.batch_id}`, jon)).json().card;
      expect(card.recipients.map((r: { opened: boolean }) => r.opened)).toEqual([true, false]);
      // and someone outside the group cannot
      expect((await call('GET', `/gifts/batches/${halGift.batch_id}`, kai)).statusCode).toBe(404);
    });

    it('skips a friend who is not in the group, and refuses a member who is not a friend', async () => {
      expect((await giftGroup(gus, gid, [kai], POWER)).json()).toMatchObject({
        sent: [],
        skipped: [{ userId: kai.id, reason: 'not_allowed' }],
      });
      const res = await giftGroup(gus, gid, [hal, jon], POWER);
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('NOT_FRIENDS');
    });

    it('is only for someone who may post in the group', async () => {
      // kai is hal's friend but not a member
      await befriend(kai, hal);
      await fund(kai);
      const outsider = await giftGroup(kai, gid, [hal], POWER);
      expect(outsider.statusCode).toBe(403);
      expect(outsider.json().code).toBe('NOT_A_MEMBER');

      await pool.query(`INSERT INTO group_mutes (group_id, user_id, muted_until) VALUES ($1, $2, NULL)`, [gid, gus.id]);
      const muted = await giftGroup(gus, gid, [hal], POWER);
      expect(muted.statusCode).toBe(403);
      expect(muted.json().code).toBe('MUTED');
      await pool.query(`DELETE FROM group_mutes WHERE group_id = $1 AND user_id = $2`, [gid, gus.id]);
    });

    it('keeps the message from a member with a block between them and the giver', async () => {
      // jon is in the group, not a recipient, and has blocked gus
      await pool.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [jon.id, gus.id]);
      try {
        expect((await giftGroup(gus, gid, [ivy], POWER)).statusCode).toBe(200);
        const room = published.filter((p) => p.room === `group:${gid}` && p.ev.type === 'group_msg');
        expect(room).toHaveLength(1);
        expect(room[0]!.ev.hiddenFrom).toEqual([jon.id]);
      } finally {
        await pool.query(`DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`, [jon.id, gus.id]);
      }
    });
  });

  describe('a sender muted from chat', () => {
    let mua: Account;
    let nel: Account;
    let gid = '';
    let sanctionId = '';
    const sanctions = () => new SanctionsService(pool);

    beforeAll(async () => {
      mua = await signUp('mua');
      nel = await signUp('nel');
      await befriend(mua, nel);
      await fund(mua);
      gid = await group('Muted club', mua, [nel]);
      const applied = await inTransaction(pool, (client) =>
        sanctions().apply(client, {
          userId: mua.id,
          kind: 'chat_mute',
          policy: 'harassment',
          statement: 'Insults in chat.',
          durationHours: 24,
          createdBy: null,
          origin: 'automatic',
          notify: false,
        }),
      );
      sanctionId = applied.sanction.id;
    });

    it('cannot send a gift into a chat, by any door, and is told as a message would be', async () => {
      const before = await zer(mua);
      for (const res of [
        await giftDm(mua, nel, POWER),
        await giftGroup(mua, gid, [nel], POWER),
        await call('POST', '/shop/gift', mua, { sku: POWER, toUserId: nel.id, idempotencyKey: key() }),
      ]) {
        expect(res.statusCode).toBe(403);
        expect(res.json()).toMatchObject({ code: 'MUTED', details: { scope: 'chat', until: expect.any(String) } });
      }
      // Nothing was bought, given or posted.
      expect(await zer(mua)).toBe(before);
      expect(await giftRows(mua)).toEqual([]);
      expect(pushedTo(nel.id, 'gift_received')).toEqual([]);
    });

    it('nor under the escalation mute, and gives again once both are lifted', async () => {
      await inTransaction(pool, (client) => sanctions().revoke(client, sanctionId, null, 'served', { notify: false }));
      await pool.query(
        `INSERT INTO chat_offenses (user_id, offense_count, perm_muted) VALUES ($1, $2, true)
         ON CONFLICT (user_id) DO UPDATE SET offense_count = EXCLUDED.offense_count, perm_muted = true`,
        [mua.id, OFFENSE_PERM],
      );
      expect((await giftDm(mua, nel, POWER)).json().code).toBe('CHAT_MUTED');
      expect((await giftGroup(mua, gid, [nel], POWER)).json().code).toBe('CHAT_MUTED');
      await pool.query(`DELETE FROM chat_offenses WHERE user_id = $1`, [mua.id]);
      expect((await giftDm(mua, nel, POWER)).statusCode).toBe(200);
    });
  });

  describe('the picker, the badge and the shop', () => {
    let lou: Account;
    let mae: Account;
    let ned: Account;

    beforeAll(async () => {
      lou = await signUp('lou');
      mae = await signUp('mae');
      ned = await signUp('ned');
      await befriend(lou, mae);
      await befriend(lou, ned);
      await fund(lou);
      await pool.query(`INSERT INTO user_entitlements (user_id, sku, source) VALUES ($1, $2, 'purchase')`, [mae.id, BG]);
      await pool.query(`INSERT INTO user_entitlements (user_id, sku, source) VALUES ($1, $2, 'purchase')`, [lou.id, RACE[0]]);
    });

    it('offers the drawn gifts, cheapest first, with the balance, the bag and what the send may cost', async () => {
      const res = await call('GET', `/gifts/catalog?to=${mae.id},${ned.id}`, lou);
      expect(res.statusCode).toBe(200);
      const { items, balance } = res.json();
      expect(items.map((i: { sku: string }) => i.sku)).toEqual(drawnGifts().map((g) => giftSku(g.id)).filter((sku) => giftInSeason(sku)));
      expect(items[0]).toMatchObject({ sku: CAY, name: 'Çay', category: 'gift', price: 1, tier: 'common', alreadyOwnedBy: [], freeGiftEligible: false });
      expect(items.at(-1)).toMatchObject({ sku: giftSku('kadiz'), price: 500, tier: 'grand', freeGiftEligible: false });
      // a free gift from the members' box pays for the bouquet of roses and nothing else
      expect(items.filter((i: { freeGiftEligible: boolean }) => i.freeGiftEligible).map((i: { sku: string }) => i.sku)).toEqual([FREE_GIFT_SKU]);
      // what is worn is bought in the shop and given from there, not from a chat's gift sheet
      expect(items.some((i: { sku: string }) => i.sku === BG || i.sku === POWER)).toBe(false);
      expect(balance).toEqual({ zer: 10_000, gewher: 0 });
      expect(res.json()).toMatchObject({ freeGifts: 0, bag: [], limits: { maxPrice: null, left: null, confirmFrom: 500 }, nudges: true });
    });

    it('shows each gift with its drawn picture, leaves out the retired stickers and what is out of season, and never sells one to oneself', async () => {
      type Item = { sku: string; category: string; price: number; assetUrl: string };
      const { items } = (await call('GET', `/gifts/catalog?to=${mae.id}`, lou)).json() as { items: Item[] };
      expect(items[0]!.assetUrl).toBe(`/cosmetics/${giftArtKey('cay')}`);
      expect(items.every((i) => i.assetUrl.startsWith('/cosmetics/gifts/'))).toBe(true);
      expect(items.some((i) => i.category === 'sticker')).toBe(false);
      expect(items.some((i) => i.sku === giftSku('pet'))).toBe(giftInSeason(giftSku('pet')));
      const shop = (await call('GET', '/shop', lou)).json().items as Item[];
      expect(shop.some((i) => i.category === 'sticker' || i.category === 'gift')).toBe(false);
      const bought = await call('POST', '/shop/purchase', lou, { sku: CAY, idempotencyKey: key() });
      expect(bought.statusCode).toBe(409);
      expect(bought.json().code).toBe('GIFT_ONLY');
      // and a retired sticker can no longer be given
      expect((await giftDm(lou, mae, 'sticker-kevok')).json().code).toBe('ITEM_UNAVAILABLE');
    });

    it('sends a gift to a friend, as many as the day allows', async () => {
      const before = await zer(lou);
      for (let i = 0; i < 2; i++) expect((await giftDm(lou, mae, GUL)).statusCode).toBe(200);
      expect(await zer(lou)).toBe(before - 2 * PRICE[GUL]!);
      expect(await owns(mae, GUL)).toMatchObject({ quantity: 2, source: 'gift' });
    });

    it('refuses to pick for yourself', async () => {
      const res = await call('GET', `/gifts/catalog?to=${lou.id}`, lou);
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('GIFT_TO_SELF');
    });

    it('a gift from the shop arrives in the chat too, with the answer the shop always gave', async () => {
      const res = await call('POST', '/shop/gift', lou, { sku: POWER, toUserId: ned.id, idempotencyKey: key() });
      expect(res.statusCode).toBe(200);
      // the two roses lou gave above, and this
      expect(res.json()).toEqual({ gifted: true, duplicate: false, sku: POWER, balance: 10_000 - 2 * PRICE[GUL]! - 20 });
      const { lo, hi } = canonicalPair(lou.id, ned.id);
      const m = await pool.query(`SELECT kind FROM dm_messages WHERE user_lo = $1 AND user_hi = $2`, [lo, hi]);
      expect(m.rows).toEqual([{ kind: 'gift' }]);
      expect(pushedTo(ned.id, 'dm')).toHaveLength(1);
      expect(pushedTo(ned.id, 'gift_received')[0]).toMatchObject({ chat: { kind: 'dm', userId: lou.id } });
    });

    it('puts the unopened count on the social rail, cleared by seeing them', async () => {
      const before = (await call('GET', '/me/social', ned)).json();
      expect(before.unread.gifts).toBe(1);
      await call('POST', '/me/gifts/seen', ned);
      expect((await call('GET', '/me/social', ned)).json().unread.gifts).toBe(0);
    });
  });
  describe('a gift onto a post', () => {
    let author: Account;
    let friend: Account;
    let newFriend: Account;
    let stranger: Account;
    let teen: Account;
    let postId = '';

    const giftPost = (from: Account, item: string, extra: Record<string, unknown> = {}) =>
      call('POST', '/gifts', from, { sku: item, post: { type: 'library', id: postId }, idempotencyKey: key(), ...extra });

    beforeAll(async () => {
      author = await signUp('pauthor');
      friend = await signUp('pfriend');
      newFriend = await signUp('pnew', bornYearsAgo(15));
      stranger = await signUp('pstranger');
      teen = await signUp('pteen', bornYearsAgo(15));
      await befriend(author, friend, 48);
      await befriend(author, newFriend, 2);
      await befriend(author, teen, 48);
      for (const who of [friend, newFriend, stranger, teen]) await fund(who);
      postId = (
        await pool.query<{ id: string }>(
          `INSERT INTO library_posts (author_id, author_role, type, title, body, language, status, published_at)
           VALUES ($1, 'user', 'poem', $2, 'Helbesteke kurt.', 'kmr', 'published', now()) RETURNING id`,
          [author.id, `Gifted ${suffix}`],
        )
      ).rows[0]!.id;
    });

    it('takes a gift from a friend of a day or more, tells the author, and posts nothing in a chat', async () => {
      const sticker = { sku: GUL, price: PRICE[GUL]! };
      const res = await giftPost(friend, sticker.sku);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ sent: [author.id], skipped: [], message: null });
      expect(await zer(friend)).toBe(10_000 - sticker.price);
      expect(await owns(author, sticker.sku)).toMatchObject({ quantity: 1 });
      expect(pushedTo(author.id, 'post_gift')[0]).toMatchObject({ postType: 'library', postId, sku: sticker.sku });
      const note = await pool.query(`SELECT body, data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'post_gift'`, [author.id]);
      expect(note.rows[0]!.data).toMatchObject({ postId, sku: sticker.sku, fromUserId: friend.id });
      // the English line says the amount, one included
      expect(note.rows[0]!.body).toMatch(/ gave your post 1 × Gul\.$/);
      const { lo, hi } = canonicalPair(friend.id, author.id);
      expect((await pool.query(`SELECT 1 FROM dm_messages WHERE user_lo = $1 AND user_hi = $2`, [lo, hi])).rowCount).toBe(0);
      // the notice names the author's own gift, which opens on the post as any gift does
      const giftId = note.rows[0]!.data.giftId as string;
      expect(pushedTo(author.id, 'post_gift')[0]).toMatchObject({ giftId });
      const opened = await call('POST', `/gifts/${giftId}/open`, author);
      expect(opened.statusCode, opened.body).toBe(200);
      expect(opened.json().card).toMatchObject({ sku: sticker.sku, name: 'Gul', myOpened: true, from: { userId: friend.id } });
    });

    it('takes one from anyone when both are known adults, and from nobody else not yet a day a friend', async () => {
      expect((await giftPost(stranger, CAY)).json()).toMatchObject({ sent: [author.id], skipped: [] });
      // a minor a friend for two hours, and a minor who is a friend of two days
      expect((await giftPost(newFriend, CAY)).json()).toMatchObject({ sent: [], skipped: [{ userId: author.id, reason: 'not_allowed' }] });
      expect(await zer(newFriend)).toBe(10_000);
      expect((await giftPost(teen, QEHWE)).json()).toMatchObject({ sent: [author.id] });
    });

    it('shows the post’s gifts on the wall, and who gave them, as each reader may see them', async () => {
      type Card = { id: string; gifts: { count: number; senders: number; from: { userId: string } | null; items: Array<{ sku: string; count: number }> } };
      const wall = (await call('GET', '/feed?limit=50', stranger)).json().items as Card[];
      const card = wall.find((i) => i.id === postId)!;
      expect(card.gifts).toMatchObject({ count: 3, senders: 3 });
      expect(card.gifts.items.map((i) => i.count).reduce((a, b) => a + b, 0)).toBe(3);
      // the latest giver is the teen, whom a stranger may not see, so the line names the latest one they may
      expect(card.gifts.from).toMatchObject({ userId: stranger.id });
      const authorsWall = (await call('GET', '/feed?limit=50', author)).json().items as Card[];
      expect(authorsWall.find((i) => i.id === postId)!.gifts.from).toMatchObject({ userId: teen.id });

      const list = (await call('GET', `/gifts/posts/library/${postId}`, stranger)).json();
      expect(list.gifts.count).toBe(3);
      expect(list.senders).toHaveLength(3);
      // each send says how many it gave, one included
      expect(list.senders.map((s: { quantity: number }) => s.quantity)).toEqual([1, 1, 1]);
      // a minor who gave is not a name a stranger can read: "a Hevalo learner"
      const teenGift = list.senders.find((s: { sku: string }) => s.sku === QEHWE);
      expect(teenGift.from).toBeNull();
      expect(list.senders.find((s: { from: { userId: string } | null }) => s.from?.userId === stranger.id).from).toMatchObject({ username: stranger.username });
      // and a giver the reader has blocked is never named to them
      await pool.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [author.id, friend.id]);
      const blocked = (await call('GET', `/gifts/posts/library/${postId}`, author)).json();
      expect(blocked.senders.find((s: { sku: string }) => s.sku === GUL).from).toBeNull();
      await pool.query(`DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`, [author.id, friend.id]);
    });

    it('lists how many of a gift each send onto the post gave', async () => {
      const res = await giftPost(stranger, CAY, { quantity: 4 });
      expect(res.statusCode, res.body).toBe(200);
      const list = (await call('GET', `/gifts/posts/library/${postId}`, stranger)).json();
      expect(list.gifts.count).toBe(7);
      expect(list.senders[0]).toMatchObject({ sku: CAY, quantity: 4, from: { userId: stranger.id } });
      expect(list.senders.slice(1).map((s: { quantity: number }) => s.quantity)).toEqual([1, 1, 1]);
    });

    it('says before anything is picked when a gift cannot go yet', async () => {
      expect((await call('GET', `/gifts/catalog?post=library:${postId}`, stranger)).json().hold).toBeNull();
      expect((await call('GET', `/gifts/catalog?post=library:${postId}`, newFriend)).json().hold).toBe('new_friend');
      const outsider = await signUp('poutsider', bornYearsAgo(15));
      expect((await call('GET', `/gifts/catalog?post=library:${postId}`, outsider)).json().hold).toBe('friends_only');
    });

    it('refuses a gift onto your own post, or one nobody can read', async () => {
      expect((await giftPost(author, CAY)).json().code).toBe('GIFT_TO_SELF');
      const nowhere = { type: 'library', id: '00000000-0000-4000-8000-000000000000' };
      const gone = await call('POST', '/gifts', friend, { sku: CAY, post: nowhere, idempotencyKey: key() });
      expect(gone.statusCode).toBe(404);
      expect(gone.json().code).toBe('POST_NOT_FOUND');
    });

    it('counts toward the day’s limits like any gift', async () => {
      const giver = await signUp('plimit');
      await fund(giver);
      // two adults: a day's gifts to them but one, given earlier, then one onto the post, and the cap is reached
      for (let i = 0; i < GIFT_DAY_CAPS.adult.perFriend - 1; i++) {
        await pool.query(
          `INSERT INTO gifts (from_user_id, to_user_id, sku, price, currency, created_at) VALUES ($1, $2, $3, 1, 'zer', now() - interval '1 hour')`,
          [giver.id, author.id, CAY],
        );
      }
      expect((await giftPost(giver, CAY)).json().sent).toEqual([author.id]);
      expect((await giftPost(giver, CAY)).json().skipped).toEqual([{ userId: author.id, reason: 'daily_limit' }]);
    });
  });

  describe('a member’s free gifts', () => {
    let member: Account;
    let pal: Account;
    let pal2: Account;
    const freeGift = (item: string, to: Account) =>
      call('POST', '/gifts', member, { sku: item, toUserIds: [to.id], chat: { kind: 'dm', userId: to.id }, idempotencyKey: key(), useFreeGift: true });

    beforeAll(async () => {
      member = await signUp('freegift');
      pal = await signUp('freepal');
      pal2 = await signUp('freepal2');
      await befriend(member, pal, 48);
      await befriend(member, pal2, 48);
      await pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = $1`, [member.id]);
      await new MembersBoxService(pool, wallet).ensure(member.id);
      await pool.query(
        `INSERT INTO shop_items (sku, name, category, currency, price, is_unique, active, in_stock)
         VALUES ($1, 'Gift Test Dear', 'powerup', 'zer', 900, false, true, true)`,
        [sku('dear')],
      );
    });

    it('pays for a bouquet of roses instead of Zêr, three a box', async () => {
      const before = await zer(member);
      expect((await call('GET', `/gifts/catalog?to=${pal.id}`, member)).json().freeGifts).toBe(MEMBERS_BOX_FREE_GIFTS);
      const sent = await freeGift(FREE_GIFT_SKU, pal);
      expect(sent.statusCode).toBe(200);
      expect(sent.json()).toMatchObject({ sent: [pal.id], freeGifts: MEMBERS_BOX_FREE_GIFTS - 1, balance: { zer: before } });
      const row = await pool.query(`SELECT paid_with FROM gifts WHERE from_user_id = $1`, [member.id]);
      expect(row.rows).toEqual([{ paid_with: 'free_gift' }]);
    });

    it('does not pay for any other gift, dear or small, or more bouquets than are left', async () => {
      for (const other of [sku('dear'), PISIK, CAY]) {
        expect((await freeGift(other, pal)).json().code).toBe('NOT_A_FREE_GIFT');
      }
      for (let i = 0; i < MEMBERS_BOX_FREE_GIFTS - 1; i++) {
        expect((await freeGift(FREE_GIFT_SKU, pal)).statusCode).toBe(200);
      }
      // to another friend, since the day's three to one friend are given
      const none = await freeGift(FREE_GIFT_SKU, pal2);
      expect(none.json().code).toBe('NO_FREE_GIFTS');
    });
  });
  describe('several of one gift at once', () => {
    const many = (from: Account, to: Account, item: string, quantity: number, idempotencyKey = key()) =>
      call('POST', '/gifts', from, { sku: item, quantity, toUserIds: [to.id], chat: { kind: 'dm', userId: to.id }, idempotencyKey });
    const dayLeft = async (from: Account, to: Account) => (await call('GET', `/gifts/catalog?to=${to.id}`, from)).json().dayLeft[0].left as number;

    it('gives a friend that many in one gift, paid once for all of them', async () => {
      const ava = await signUp('qava');
      const bo = await signUp('qbo');
      await befriend(ava, bo);
      await fund(ava, 1_000);
      const before = await dayLeft(ava, bo);
      const res = await many(ava, bo, GUL, 5);
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json()).toMatchObject({ sent: [bo.id], skipped: [], balance: { zer: 1_000 - 5 * PRICE[GUL]! } });
      // one gift row, and the five are theirs
      const rows = await pool.query(`SELECT quantity, price FROM gifts WHERE from_user_id = $1`, [ava.id]);
      expect(rows.rows).toEqual([{ quantity: 5, price: PRICE[GUL] }]);
      expect((await owns(bo, GUL))?.quantity).toBe(5);
      // the friend's list of gifts given to them says how many came
      expect((await call('GET', '/me/gifts', bo)).json().gifts).toEqual([expect.objectContaining({ sku: GUL, quantity: 5 })]);
      // the card says how many, for both of them and live to the friend
      const card = (await call('GET', `/chat/${bo.id}/messages`, ava)).json().messages.find((m: { kind: string }) => m.kind === 'gift').gift;
      expect(card.quantity).toBe(5);
      expect((pushedTo(bo.id, 'gift_received')[0]?.card as { quantity?: number } | undefined)?.quantity).toBe(5);
      // the day's caps count all five
      expect(await dayLeft(ava, bo)).toBe(before - 5);
    });

    it('replays the same send, and refuses its key for a different number', async () => {
      const cy = await signUp('qcy');
      const di = await signUp('qdi');
      await befriend(cy, di);
      await fund(cy, 1_000);
      const k = key();
      expect((await many(cy, di, GUL, 3, k)).statusCode).toBe(200);
      const again = await many(cy, di, GUL, 3, k);
      expect(again.statusCode).toBe(200);
      expect(again.json().sent).toEqual([di.id]);
      expect(await zer(cy)).toBe(1_000 - 3 * PRICE[GUL]!);
      const other = await many(cy, di, GUL, 4, k);
      expect(other.statusCode).toBe(409);
      expect(other.json().code).toBe('IDEMPOTENCY_REUSED');
      expect(await zer(cy)).toBe(1_000 - 3 * PRICE[GUL]!);
    });

    it('gives only one of something there is only one of, and never more than the most a send holds', async () => {
      const ed = await signUp('qed');
      const fa = await signUp('qfa');
      await befriend(ed, fa);
      await fund(ed);
      const unique = await many(ed, fa, BG, 2);
      expect(unique.statusCode).toBe(400);
      expect(unique.json().code).toBe('BAD_QUANTITY');
      expect((await many(ed, fa, GUL, MAX_GIFT_QUANTITY + 1)).statusCode).toBe(400);
      expect((await many(ed, fa, GUL, 0)).statusCode).toBe(400);
      expect(await zer(ed)).toBe(10_000);
    });

    it('turns away a number that would pass the day’s cap, and lets the rest of the day’s gifts go', async () => {
      const { adult } = GIFT_DAY_CAPS;
      const gu = await signUp('qgu');
      const ha = await signUp('qha');
      await befriend(gu, ha);
      await fund(gu);
      expect((await many(gu, ha, CAY, 5)).json().sent).toEqual([ha.id]);
      const before = await zer(gu);
      // five already given: one more than what is left is turned away whole, and costs nothing
      const over = await many(gu, ha, CAY, adult.perFriend - 5 + 1);
      expect(over.json()).toMatchObject({ sent: [], skipped: [{ userId: ha.id, reason: 'daily_limit' }] });
      expect(await zer(gu)).toBe(before);
      // so many at once is a big gift, which goes once it is confirmed
      const k = key();
      const { confirmToken } = (await many(gu, ha, CAY, adult.perFriend - 5, k)).json().details;
      const rest = { sku: CAY, quantity: adult.perFriend - 5, toUserIds: [ha.id], chat: { kind: 'dm', userId: ha.id }, idempotencyKey: k, confirmToken };
      expect((await call('POST', '/gifts', gu, rest)).json().sent).toEqual([ha.id]);
      expect(await dayLeft(gu, ha)).toBe(0);
    });

    it('keeps a friend under 18 to their few a day, however many one send asks for', async () => {
      const { young } = GIFT_DAY_CAPS;
      const ivy = await signUp('qivy');
      const teen = await signUp('qteen', bornYearsAgo(15));
      await befriend(ivy, teen, 25);
      await fund(ivy);
      const over = await many(ivy, teen, CAY, young.perFriend + 1);
      expect(over.json().skipped).toEqual([{ userId: teen.id, reason: 'daily_limit' }]);
      expect((await many(ivy, teen, CAY, young.perFriend)).json().sent).toEqual([teen.id]);
      expect(await dayLeft(ivy, teen)).toBe(0);
    });

    it('gives each friend in a group that many, paid for each of them', async () => {
      const jo = await signUp('qjo');
      const ka = await signUp('qka');
      const li = await signUp('qli');
      await befriend(jo, ka);
      await befriend(jo, li);
      await fund(jo, 1_000);
      const groupId = await group('Several', jo, [ka, li]);
      const res = await call('POST', '/gifts', jo, { sku: QEHWE, quantity: 3, toUserIds: [ka.id, li.id], chat: { kind: 'group', groupId }, idempotencyKey: key() });
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json().sent).toEqual([ka.id, li.id]);
      expect(await zer(jo)).toBe(1_000 - 2 * 3 * PRICE[QEHWE]!);
      expect((await owns(ka, QEHWE))?.quantity).toBe(3);
      expect((await owns(li, QEHWE))?.quantity).toBe(3);
    });
  });
});
