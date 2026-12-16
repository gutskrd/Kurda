/**
 * The watch on an adult's gifts to minors, against real Postgres: three different minors or five gifts to one in 30 days
 * open a case for staff about the adult, a further gift raises it, family and supervised teens do not count, a teen's
 * gifts are not watched, a closed case starts the count again, and a gift sent through the app still goes.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { giftSku } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { canonicalPair } from '../friends/pair.js';
import { makeLearner } from '../test/progress.js';
import { WalletService } from '../wallet/service.js';
import { GIFT_WATCH_DAYS, watchGiftsToMinors } from './watch.js';

const DATABASE_URL = process.env.DATABASE_URL;
const CAY = giftSku('cay');

interface Account {
  id: string;
  username: string;
  token: string;
}

describe.skipIf(!DATABASE_URL)('the watch on gifts to minors (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  let n = 0;

  const person = async (age: number): Promise<Account> => {
    const who = await makeLearner(pool, `gw${++n}_${suffix}`, { age });
    return { id: who.id, username: who.username, token: await issueAccessToken(config, { sub: who.id, ver: 0 }) };
  };
  /** A gift row as a send leaves it, `daysAgo` back, in a batch of its own unless one is given. */
  const gave = async (from: Account, to: Account, opts: { daysAgo?: number; quantity?: number; batch?: string } = {}): Promise<string> => {
    const batch = opts.batch ?? randomUUID();
    await pool.query(
      `INSERT INTO gifts (from_user_id, to_user_id, sku, price, currency, created_at, batch_id, quantity)
       VALUES ($1, $2, $3, 5, 'zer', now() - make_interval(days => $4), $5, $6)`,
      [from.id, to.id, CAY, opts.daysAgo ?? 0, batch, opts.quantity ?? 1],
    );
    return batch;
  };
  const cases = async (adult: Account) =>
    (
      await pool.query<{ id: string; status: string; priority: number; category: string; minor_involved: boolean; target_id: string; evidence: Record<string, unknown> }>(
        `SELECT id, status, priority, category, minor_involved, target_id, evidence FROM moderation_cases WHERE source = 'report' AND source_ref = $1 ORDER BY created_at`,
        [`gifts:${adult.id}`],
      )
    ).rows;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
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
      await client.query(`DELETE FROM moderation_cases WHERE source_ref IN (SELECT 'gifts:' || id FROM users WHERE username LIKE $1)`, [`gw%\\_${suffix}`]);
      await client.query(`DELETE FROM users WHERE username LIKE $1`, [`gw%\\_${suffix}`]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('opens a case about an adult once their gifts reach three different minors, and raises it with the next', async () => {
    const adult = await person(35);
    const [a, b, c, d] = await Promise.all([person(15), person(14), person(16), person(15)]);
    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, a, { daysAgo: 10 }))).toBeNull();
    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, b, { daysAgo: 3 }))).toBeNull();
    // a gift to an adult is not counted, and a gift long ago is outside the window
    const grown = await person(30);
    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, grown))).toBeNull();
    await gave(adult, d, { daysAgo: GIFT_WATCH_DAYS + 2 });
    expect(await cases(adult)).toEqual([]);

    const opened = await watchGiftsToMinors(pool, adult.id, await gave(adult, c));
    expect(opened).not.toBeNull();
    const [made] = await cases(adult);
    expect(made).toMatchObject({ id: opened, status: 'open', priority: 1, category: 'child_safety', minor_involved: true, target_id: adult.id });
    expect(made!.evidence).toMatchObject({ giftsToMinors: { days: GIFT_WATCH_DAYS, minors: 3, mostToOne: 1 } });

    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, d))).toBe(opened);
    const raised = await cases(adult);
    expect(raised).toHaveLength(1);
    expect(raised[0]!.evidence).toMatchObject({ giftsToMinors: { minors: 4 } });
  });

  it('opens a case for five gifts to one minor, counting several at once as that many', async () => {
    const adult = await person(40);
    const teen = await person(15);
    await gave(adult, teen, { daysAgo: 20, quantity: 2 });
    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, teen, { daysAgo: 5 }))).toBeNull();
    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, teen, { quantity: 2 }))).not.toBeNull();
    expect((await cases(adult))[0]!.evidence).toMatchObject({ giftsToMinors: { minors: 1, mostToOne: 5 } });
  });

  it('does not count gifts within a family or to a teen the adult supervises, nor watch a teen’s gifts', async () => {
    const parent = await person(42);
    const [k1, k2, k3, k4] = await Promise.all([person(15), person(14), person(13), person(16)]);
    const family = (await pool.query<{ id: string }>(`INSERT INTO families (owner_id) VALUES ($1) RETURNING id`, [parent.id])).rows[0]!.id;
    await pool.query(`INSERT INTO family_members (user_id, family_id, role) VALUES ($1, $3, 'owner'), ($2, $3, 'teen')`, [parent.id, k1.id, family]);
    await pool.query(`INSERT INTO family_members (user_id, family_id, role) VALUES ($1, $2, 'teen')`, [k2.id, family]);
    await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parent.id, k3.id]);
    for (const k of [k1, k2, k3]) await gave(parent, k, { quantity: 2 });
    for (const k of [k1, k2]) await gave(parent, k, { quantity: 3 });
    expect(await watchGiftsToMinors(pool, parent.id, await gave(parent, k4))).toBeNull();
    expect(await cases(parent)).toEqual([]);

    const teen = await person(17);
    for (const k of [k1, k2]) await gave(teen, k);
    expect(await watchGiftsToMinors(pool, teen.id, await gave(teen, k4, { quantity: 5 }))).toBeNull();
    expect(await cases(teen)).toEqual([]);
  });

  it('starts the count again after staff close the case', async () => {
    const adult = await person(33);
    const [a, b, c, d] = await Promise.all([person(15), person(15), person(15), person(15)]);
    for (const k of [a, b]) await gave(adult, k, { daysAgo: 2 });
    const first = await watchGiftsToMinors(pool, adult.id, await gave(adult, c, { daysAgo: 1 }));
    expect(first).not.toBeNull();
    await pool.query(`UPDATE moderation_cases SET status = 'no_violation', resolution = 'no_violation', resolved_at = now() WHERE id = $1`, [first]);

    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, d))).toBeNull();
    expect(await watchGiftsToMinors(pool, adult.id, await gave(adult, a))).toBeNull();
    const again = await watchGiftsToMinors(pool, adult.id, await gave(adult, b));
    expect(again).not.toBeNull();
    expect(again).not.toBe(first);
    expect((await cases(adult)).map((r) => r.status)).toEqual(['no_violation', 'open']);
  });

  it('lets an adult’s gift through the app go, and opens the case after it', async () => {
    const adult = await person(38);
    const [a, b, c] = await Promise.all([person(15), person(16), person(14)]);
    for (const k of [a, b]) await gave(adult, k, { daysAgo: 4 });
    const { lo, hi } = canonicalPair(adult.id, c.id);
    await pool.query(
      `INSERT INTO friendships (user_lo, user_hi, status, requested_by, created_at, responded_at)
       VALUES ($1, $2, 'accepted', $3, now() - interval '2 days', now() - interval '2 days')`,
      [lo, hi, adult.id],
    );
    await wallet.credit({ userId: adult.id, currency: 'zer', amount: 1_000, reason: 'admin_adjustment' });
    const sent = await app.inject({
      method: 'POST',
      url: '/gifts',
      payload: { sku: CAY, toUserIds: [c.id], chat: { kind: 'dm', userId: c.id }, idempotencyKey: randomUUID() },
      headers: { authorization: `Bearer ${adult.token}` },
      remoteAddress: '10.165.0.1',
    });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sent.json().sent).toEqual([c.id]);
    expect(await cases(adult)).toMatchObject([{ status: 'open', category: 'child_safety' }]);
  });
});
