/**
 * Gifted Hevalo+ on its recipient's membership. A gift's time waits in their bank while a plan that will renew covers
 * them (their own store subscription, or their family's), so it never runs down under a plan someone pays for; otherwise
 * it is laid on `users.premium_until` after whatever covers them now (a grant, or a plan that will not renew), gift after
 * gift in the order given, so no gifted day is wasted. `settlePlusGiftTime` works all of it out again from the rows
 * whenever what covers someone changes: a gift given, a renewal switched off or on, a lapse, a revoke, a family change,
 * a refund, and once a day besides. Repeating it changes nothing.
 *
 * Each gift keeps its own stretch of the membership (`starts_at`..`ends_at`) and the premium_until it was laid on
 * (`prior_until`), so a stretch not yet begun can be taken off again exactly: when the plan renews again, when the
 * coverage it waited behind was revoked, or when the gift is refunded. Everything runs under the recipient's user row
 * lock, taken before their gifts' rows, which is the order every path here takes.
 */
import type pg from 'pg';
import { ACCESS_STATES_SQL } from '../iap/plan-sql.js';
import type { Executor } from '../moderation/tx.js';

export const DAY_MS = 86_400_000;

interface CoverRow {
  premium_until: Date | null;
  plus_store_until: Date | null;
  family_until: Date | null;
  renews: boolean;
}

interface TimeRow {
  id: string;
  banked_ms: string;
  used_ms: string;
  taken_back_ms: string;
  starts_at: Date | null;
  ends_at: Date | null;
  prior_until: Date | null;
}

/** A gift's time as this module moves it, in milliseconds. */
interface Gift {
  id: string;
  banked: number;
  used: number;
  takenBack: number;
  start: number | null;
  end: number | null;
  prior: number | null;
  was: string;
}

const ms = (d: Date | null): number | null => (d ? d.getTime() : null);
const at = (t: number | null): Date | null => (t === null ? null : new Date(t));
const key = (g: Omit<Gift, 'was'>): string => [g.banked, g.used, g.takenBack, g.start, g.end, g.prior].join('|');

/** SQL: a store subscription `s` gives Hevalo+ now and will renew. Its time is at `$2`. */
const RENEWS = (s: string): string => `${s}.auto_renews AND ${s}.state IN (${ACCESS_STATES_SQL}) AND ${s}.expires_at > $2`;

/**
 * The person's user row, held for the transaction, with what covers them besides gifts and whether any of it renews:
 * a subscription of their own, or their family owner's family plan.
 */
async function cover(db: Executor, userId: string, now: Date): Promise<CoverRow | null> {
  const r = await db.query<CoverRow>(
    `SELECT u.premium_until, u.plus_store_until,
            (SELECT f.plus_until FROM family_members fm JOIN families f ON f.id = fm.family_id WHERE fm.user_id = u.id) AS family_until,
            (EXISTS (SELECT 1 FROM plus_subscriptions s WHERE s.user_id = u.id AND ${RENEWS('s')})
             OR EXISTS (SELECT 1 FROM family_members fm JOIN families f ON f.id = fm.family_id
                          JOIN plus_subscriptions s ON s.user_id = f.owner_id AND s.plan = 'family'
                         WHERE fm.user_id = u.id AND ${RENEWS('s')})) AS renews
       FROM users u WHERE u.id = $1 FOR UPDATE OF u`,
    [userId, now],
  );
  return r.rows[0] ?? null;
}

/** Holds the person's gifted time for the transaction (their user row), as every change to it does first. */
export async function lockPlusGiftTime(db: Executor, userId: string): Promise<void> {
  await db.query(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, [userId]);
}

/**
 * Lays the person's gifted time out again as what covers them now says, inside the caller's transaction. With `drop`,
 * that gift is taken back first (a refund): whatever of it is unused, its bank and then its stretch still to come, and
 * the time taken back is returned. Never takes back time already used, and never touches anything but gifted time.
 */
export async function settlePlusGiftTime(db: Executor, userId: string, opts: { now?: Date; drop?: string } = {}): Promise<number> {
  const now = opts.now ?? new Date();
  const t = now.getTime();
  const covered = await cover(db, userId, now);
  if (!covered) return 0;
  const rows = await db.query<TimeRow>(
    `SELECT id, banked_ms, used_ms, taken_back_ms, starts_at, ends_at, prior_until FROM plus_gifts
      WHERE recipient_id = $1 AND ((state = 'given' AND (banked_ms > 0 OR ends_at > $2)) OR id = $3)
      ORDER BY given_at, id
      FOR UPDATE`,
    [userId, now, opts.drop ?? null],
  );
  if (rows.rows.length === 0) return 0;
  const gifts: Gift[] = rows.rows.map((r) => {
    const g = { id: r.id, banked: Number(r.banked_ms), used: Number(r.used_ms), takenBack: Number(r.taken_back_ms), start: ms(r.starts_at), end: ms(r.ends_at), prior: ms(r.prior_until) };
    return { ...g, was: key(g) };
  });
  const premium = ms(covered.premium_until);

  // The stretches still to come. Those not begun come off to be laid again; so does the running one while a renewing
  // plan covers them (the rest of it goes back to the bank), and the one taken back.
  const ahead = gifts.filter((g) => g.end !== null && g.end > t);
  const off = ahead.filter((g) => g.start! > t || covered.renews || g.id === opts.drop);
  let base = premium;
  if (off.length > 0) {
    // what a grant added after the gifts were laid stays the person's, from now
    const tail = premium === null ? 0 : Math.max(0, premium - Math.max(...ahead.map((g) => g.end!)));
    const first = off.reduce((a, b) => (a.start! <= b.start! ? a : b));
    base = tail > 0 ? Math.max(first.prior ?? t, t) + tail : first.prior;
    for (const g of off) {
      if (g.start! < t) g.used += t - g.start!;
      g.banked += g.end! - Math.max(g.start!, t);
      g.start = g.end = g.prior = null;
    }
  }

  let takenBack = 0;
  const dropped = gifts.find((g) => g.id === opts.drop);
  if (dropped) {
    takenBack = dropped.banked;
    dropped.takenBack += dropped.banked;
    dropped.banked = 0;
  }

  // Not covered by a plan that renews: the bank goes on after whatever covers them now, in the order given.
  let until = base;
  if (!covered.renews) {
    let cursor = Math.max(t, base ?? t, ms(covered.plus_store_until) ?? t, ms(covered.family_until) ?? t);
    let prior = base;
    for (const g of gifts) {
      if (g.banked === 0 || g.id === opts.drop) continue;
      g.start = cursor;
      g.end = cursor + g.banked;
      g.prior = prior;
      g.banked = 0;
      prior = cursor = until = g.end;
    }
  }

  for (const g of gifts) {
    if (key(g) === g.was) continue;
    await db.query(
      `UPDATE plus_gifts SET banked_ms = $2, used_ms = $3, taken_back_ms = $4, starts_at = $5, ends_at = $6, prior_until = $7 WHERE id = $1`,
      [g.id, g.banked, g.used, g.takenBack, at(g.start), at(g.end), at(g.prior)],
    );
  }
  if (until !== premium) await db.query(`UPDATE users SET premium_until = $2 WHERE id = $1`, [userId, at(until)]);
  return takenBack;
}

/** The gifted time the person has still to come, banked and laid together, in milliseconds. */
export async function giftedTimeAhead(db: Executor, userId: string, now: Date = new Date()): Promise<number> {
  const r = await db.query<{ ahead: string }>(
    `SELECT COALESCE(sum(banked_ms + GREATEST(0, (extract(epoch FROM ends_at - GREATEST(starts_at, $2::timestamptz)) * 1000)::bigint)), 0)::text AS ahead
       FROM plus_gifts WHERE recipient_id = $1 AND state = 'given'`,
    [userId, now],
  );
  return Number(r.rows[0]?.ahead ?? 0);
}

/** Settles each of these people, one after another, in id order so two such calls cannot wait on each other. */
export async function settleEach(db: Executor, userIds: readonly string[], now: Date = new Date()): Promise<void> {
  for (const id of [...new Set(userIds)].sort()) await settlePlusGiftTime(db, id, { now });
}

/** Everyone in the family `familyId` but its children's profiles, who are never given Hevalo+ as a gift. */
export async function familyPeople(db: Executor, familyId: string): Promise<string[]> {
  const r = await db.query<{ user_id: string }>(`SELECT user_id FROM family_members WHERE family_id = $1 AND role <> 'child'`, [familyId]);
  return r.rows.map((row) => row.user_id);
}

/**
 * After a store subscription of `ownerId` changed: their own gifted time, and, when they own a family, each member's,
 * since their family's plan covers them too.
 */
export async function settleAfterSubscription(db: Executor, ownerId: string, now: Date = new Date()): Promise<void> {
  const family = await db.query<{ id: string }>(`SELECT id FROM families WHERE owner_id = $1`, [ownerId]);
  const members = family.rows[0] ? await familyPeople(db, family.rows[0].id) : [];
  await settleEach(db, [ownerId, ...members], now);
}

/**
 * Everyone whose gifted time may need laying out again by now, for the daily safety net: time still banked, or a stretch
 * not begun yet. A page of at most `limit`, in id order after `after`, so a run reaches everyone however many wait.
 */
export async function peopleToSettle(db: Executor, now: Date, after: string | null, limit = 500): Promise<string[]> {
  const r = await db.query<{ recipient_id: string }>(
    `SELECT DISTINCT recipient_id FROM plus_gifts
      WHERE state = 'given' AND recipient_id IS NOT NULL AND (banked_ms > 0 OR starts_at > $1)
        AND ($2::uuid IS NULL OR recipient_id > $2::uuid)
      ORDER BY recipient_id LIMIT $3`,
    [now, after, limit],
  );
  return r.rows.map((row) => row.recipient_id);
}

/** People the daily safety net settles a page at a time. */
const SETTLE_PAGE = 500;

/**
 * The daily safety net: everyone with gifted time banked or waiting, each in a short transaction of their own, so a plan
 * whose renewal or end no store notice reported still starts their gift, and a stretch laid behind coverage since
 * revoked moves up. One person who fails is passed over and counted, so the rest are still settled tonight.
 */
export async function settleEveryone(pool: pg.Pool, now: Date = new Date()): Promise<{ seen: number; failed: number }> {
  let after: string | null = null;
  let seen = 0;
  let failed = 0;
  for (;;) {
    const page = await peopleToSettle(pool, now, after, SETTLE_PAGE);
    for (const userId of page) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await settlePlusGiftTime(client, userId, { now });
        await client.query('COMMIT');
      } catch {
        await client.query('ROLLBACK').catch(() => undefined);
        failed += 1;
      } finally {
        client.release();
      }
    }
    seen += page.length;
    if (page.length < SETTLE_PAGE) return { seen, failed };
    after = page[page.length - 1]!;
  }
}
