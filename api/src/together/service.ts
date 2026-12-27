/**
 * Learning together (shared `together.ts`): small circles of friends or family who share a weekly goal, and cheers for
 * friends' and family's milestones. Who may sit in a circle together is decided pair by pair: family always, otherwise
 * two people who are not children and are friends or in the same age band as letters keep (13 to 15, 16 and 17,
 * adults), and never two with a block between them; so a circle with a child in it stays inside that child's family. Goals are counted from `learning_weeks`
 * (together/goal.ts), and a met goal pays each person who learned that week the same gems once. With the days its people
 * learn a circle also builds something it chose, which then stands in all their gardens (together/works.ts).
 */
import type pg from 'pg';
import {
  CIRCLE_ASK_DAYS,
  CIRCLE_MAX,
  CIRCLE_MIN,
  CIRCLES_EACH,
  MILESTONE_DAYS,
  TOGETHER_GEWHER,
  isCheer,
  previousWeek,
  togetherWeek,
  type Cheer,
  type CircleWorkKey,
  type FriendMilestone,
  type MilestoneKind,
  type ReceivedCheer,
  type TogetherCircle,
  type TogetherClaimAnswer,
  type TogetherCollectAnswer,
  type TogetherFriend,
  type TogetherPerson,
  type TogetherRefusal,
  type TogetherView,
} from '@kurda/shared';
import { earnGewherWithin, lockPurse } from '../earn/gewher.js';
import { nameOf } from '../family/common.js';
import { notBlockedSql } from '../friends/blocked.js';
import { resolveAvatarUrl } from '../cosmetics/access.js';
import type { ProgressNotices } from '../notifications/progress-notices.js';
import { parentalAllows } from '../parental/supervision.js';
import { AppError } from '../plugins/errors.js';
import { localDate } from '../streaks/streak-logic.js';
import { areFriendsSql, closedHereSql } from '../users/age.js';
import type { WalletService } from '../wallet/service.js';
import { mayShareSql, sameFamilySql } from './fit.js';
import { dayShare, goalFor, helped, type PersonWeeks, type WeekCounts } from './goal.js';
import { buildOn, nextWork, seenWork, worksOf, type Builder, type NextWork } from './works.js';

type Executor = Pick<pg.PoolClient, 'query'>;
type PublicUrl = (key: string) => string | null;

/** A row still counts while its person joined, or was asked within the last `CIRCLE_ASK_DAYS`. */
const LIVE = (alias: string): string => `(${alias}.joined_at IS NOT NULL OR ${alias}.asked_at > now() - interval '${CIRCLE_ASK_DAYS} days')`;

/** What the lesson and practice services tell learning together after a learner's session is recorded. */
export interface LearningTogether {
  /** `circles` are those `countLearningWeek` found still without this day's piece; left out, they are read here. */
  afterLearning(userId: string, circles?: readonly string[]): Promise<void>;
}

const notFound = (): AppError => new AppError('TOGETHER_NOT_FOUND', 404, 'no such circle here');
const settled = (): AppError => new AppError('TOGETHER_SETTLED', 409, 'the circle builds something else now');
const nothingToClaim = (what: string): AppError => new AppError('TOGETHER_NOTHING_TO_CLAIM', 409, what);
const cantAsk = (reason: TogetherRefusal): AppError => new AppError('TOGETHER_CANT_ASK', 403, 'this person cannot be asked into this circle', { reason });

interface PersonRow {
  id: string;
  username: string;
  display_name: string | null;
  profile_photo_key: string | null;
  selected_avatar_key: string | null;
}

const PERSON_COLUMNS = `u.id, u.username::text AS username, u.display_name, u.profile_photo_key, u.selected_avatar_key`;

interface MemberRow extends PersonRow {
  circle_id: string;
  joined_at: Date | null;
  asked_at: Date;
  asker_name: string | null;
}

/** The weeks from `week` back four, the most any goal on show counts from. */
function weeksBack(week: string): string {
  let w = week;
  for (let i = 0; i < 4; i += 1) w = previousWeek(w);
  return w;
}

/** The weeks of `ids` from `from` to `to`, by person and week key. */
async function weeksOf(db: Executor, ids: readonly string[], from: string, to: string): Promise<Map<string, Map<string, WeekCounts>>> {
  const out = new Map<string, Map<string, WeekCounts>>();
  if (ids.length === 0) return out;
  const rows = await db.query<{ user_id: string; week: string; days: number; sessions: number }>(
    `SELECT user_id, to_char(week, 'YYYY-MM-DD') AS week, days, sessions FROM learning_weeks
      WHERE user_id = ANY($1::uuid[]) AND week BETWEEN $2::date AND $3::date`,
    [ids, from, to],
  );
  for (const r of rows.rows) {
    const person = out.get(r.user_id) ?? new Map<string, WeekCounts>();
    person.set(r.week, { days: r.days, sessions: r.sessions });
    out.set(r.user_id, person);
  }
  return out;
}

/** The circles a person is in or still asked to, counted against `CIRCLES_EACH`. */
async function circlesHeld(db: Executor, userId: string, except?: string): Promise<number> {
  const n = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM together_members m WHERE m.user_id = $1 AND ${LIVE('m')} AND m.circle_id IS DISTINCT FROM $2::uuid`,
    [userId, except ?? null],
  );
  return n.rows[0]!.n;
}

/** The members of a circle a goal counts: joined, and for a past week joined before it ended. */
function joinedFor(members: readonly MemberRow[], weeks: Map<string, Map<string, WeekCounts>>, before?: Date): Map<string, PersonWeeks> {
  const joined = new Map<string, PersonWeeks>();
  for (const m of members) {
    if (!m.joined_at || (before && m.joined_at >= before)) continue;
    joined.set(m.id, weeks.get(m.id) ?? new Map());
  }
  return joined;
}

export class TogetherService implements LearningTogether {
  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
    private readonly publicUrl: PublicUrl,
    private readonly notices?: Pick<ProgressNotices, 'push'>,
  ) {}

  private personOf(row: PersonRow): { id: string; username: string; name: string; avatarUrl: string | null } {
    return { id: row.id, username: row.username, name: nameOf(row), avatarUrl: resolveAvatarUrl(row.profile_photo_key, row.selected_avatar_key, this.publicUrl) };
  }

  /** The members of `circleIds`, joined or still asked, with the name of whoever asked each. */
  private async membersOf(db: Executor, circleIds: readonly string[]): Promise<Map<string, MemberRow[]>> {
    const out = new Map<string, MemberRow[]>();
    if (circleIds.length === 0) return out;
    const rows = await db.query<MemberRow>(
      `SELECT m.circle_id, m.joined_at, m.asked_at, COALESCE(a.display_name, a.username::text) AS asker_name, ${PERSON_COLUMNS}
         FROM together_members m JOIN users u ON u.id = m.user_id LEFT JOIN users a ON a.id = m.asked_by
        WHERE m.circle_id = ANY($1::uuid[]) AND u.deleted_at IS NULL AND ${LIVE('m')}
        ORDER BY m.joined_at NULLS LAST, m.asked_at`,
      [circleIds],
    );
    for (const r of rows.rows) out.set(r.circle_id, [...(out.get(r.circle_id) ?? []), r]);
    return out;
  }

  /** Everything about learning together for this learner. */
  async view(userId: string, now: Date = new Date()): Promise<TogetherView> {
    await this.pool.query(`DELETE FROM together_members WHERE user_id = $1 AND joined_at IS NULL AND asked_at <= now() - interval '${CIRCLE_ASK_DAYS} days'`, [userId]);
    const mine = await this.pool.query<{ circle_id: string }>(`SELECT circle_id FROM together_members WHERE user_id = $1 ORDER BY joined_at NULLS LAST, asked_at DESC`, [
      userId,
    ]);
    const circleIds = mine.rows.map((r) => r.circle_id);
    const members = await this.membersOf(this.pool, circleIds);
    const week = togetherWeek(now);
    const last = previousWeek(week);
    const ids = [...new Set([...members.values()].flat().map((m) => m.id))];
    const weeks = await weeksOf(this.pool, ids, weeksBack(week), week);
    const claims = await this.pool.query<{ circle_id: string; week: string }>(
      `SELECT circle_id, to_char(week, 'YYYY-MM-DD') AS week FROM together_claims WHERE user_id = $1 AND week IN ($2::date, $3::date)`,
      [userId, week, last],
    );
    const claimed = new Set(claims.rows.map((r) => `${r.circle_id}:${r.week}`));
    const works = await worksOf(this.pool, circleIds, userId);
    const weekStarted = new Date(`${week}T00:00:00Z`);

    const circles: TogetherCircle[] = [];
    for (const id of circleIds) {
      const people = members.get(id) ?? [];
      const me = people.find((p) => p.id === userId);
      if (!me) continue;
      const lastGoal = goalFor(last, joinedFor(people, weeks, weekStarted), userId, claimed.has(`${id}:${last}`));
      circles.push({
        id,
        people: people.map(
          (p): TogetherPerson => ({
            ...this.personOf(p),
            you: p.id === userId,
            joined: p.joined_at !== null,
            helped: p.joined_at !== null && helped(weeks.get(p.id), week),
          }),
        ),
        goal: goalFor(week, joinedFor(people, weeks), userId, claimed.has(`${id}:${week}`)),
        last: lastGoal.claimable ? lastGoal : null,
        work: me.joined_at === null ? null : seenWork(id, works.get(id), buildersOf(people, weeks, week), now),
        asked: me.joined_at === null,
        askedBy: me.joined_at === null ? me.asker_name : null,
      });
    }
    circles.sort((a, b) => Number(a.asked) - Number(b.asked));
    return {
      circles,
      canStart: (await circlesHeld(this.pool, userId)) < CIRCLES_EACH,
      milestones: await this.milestones(userId),
      received: await this.received(userId),
    };
  }

  /** Friends' and family's milestones from the last days that this learner may see, newest first, with their own cheer. */
  private async milestones(userId: string): Promise<FriendMilestone[]> {
    const rows = await this.pool.query<PersonRow & { milestone_id: string; kind: MilestoneKind; value: number; at: Date; mine: string | null }>(
      `WITH conn AS (
         SELECT CASE WHEN fr.user_lo = $1 THEN fr.user_hi ELSE fr.user_lo END AS id, false AS family
           FROM friendships fr WHERE fr.status = 'accepted' AND (fr.user_lo = $1 OR fr.user_hi = $1)
         UNION ALL
         SELECT fb.user_id, true FROM family_members fa JOIN family_members fb ON fb.family_id = fa.family_id WHERE fa.user_id = $1 AND fb.user_id <> $1),
       people AS (SELECT id, bool_or(family) AS family FROM conn GROUP BY id)
       SELECT fm.id AS milestone_id, fm.kind, fm.value, fm.at, mc.cheer AS mine, ${PERSON_COLUMNS}
         FROM friend_milestones fm JOIN people p ON p.id = fm.user_id JOIN users u ON u.id = fm.user_id
         LEFT JOIN milestone_cheers mc ON mc.milestone_id = fm.id AND mc.from_id = $1
        WHERE fm.at > now() - interval '${MILESTONE_DAYS} days' AND u.deleted_at IS NULL
          AND (p.family OR (u.profile_visibility <> 'nobody' AND NOT ${closedHereSql('u', 'friends')})) AND ${notBlockedSql('$1::uuid', 'u.id')}
        ORDER BY fm.at DESC LIMIT 30`,
      [userId],
    );
    return rows.rows.map((r) => ({
      id: r.milestone_id,
      who: this.personOf(r),
      kind: r.kind,
      value: r.value,
      at: r.at.toISOString(),
      mine: isCheer(r.mine) ? r.mine : null,
    }));
  }

  /** Cheers this learner was given in the last days, newest first. */
  private async received(userId: string): Promise<ReceivedCheer[]> {
    const rows = await this.pool.query<PersonRow & { cheer: string; at: Date; kind: MilestoneKind; value: number }>(
      `SELECT mc.cheer, mc.at, fm.kind, fm.value, ${PERSON_COLUMNS}
         FROM milestone_cheers mc JOIN friend_milestones fm ON fm.id = mc.milestone_id JOIN users u ON u.id = mc.from_id
        WHERE fm.user_id = $1 AND mc.at > now() - interval '${MILESTONE_DAYS} days' AND u.deleted_at IS NULL AND ${notBlockedSql('$1::uuid', 'u.id')}
        ORDER BY mc.at DESC LIMIT 30`,
      [userId],
    );
    return rows.rows.filter((r) => isCheer(r.cheer)).map((r) => ({ from: this.personOf(r), cheer: r.cheer as Cheer, kind: r.kind, value: r.value, at: r.at.toISOString() }));
  }

  /** Friends and family this learner may ask into a circle; a child's profile has only family. */
  async people(userId: string): Promise<{ people: TogetherFriend[] }> {
    const rows = await this.pool.query<PersonRow & { family: boolean; held: number }>(
      `WITH me AS (SELECT kind FROM users WHERE id = $1),
       conn AS (
         SELECT fb.user_id AS id, true AS family FROM family_members fa JOIN family_members fb ON fb.family_id = fa.family_id
          WHERE fa.user_id = $1 AND fb.user_id <> $1
         UNION ALL
         SELECT CASE WHEN fr.user_lo = $1 THEN fr.user_hi ELSE fr.user_lo END, false
           FROM friendships fr WHERE fr.status = 'accepted' AND (fr.user_lo = $1 OR fr.user_hi = $1) AND (SELECT kind FROM me) <> 'child'),
       people AS (SELECT id, bool_or(family) AS family FROM conn GROUP BY id)
       SELECT p.family, ${PERSON_COLUMNS},
              (SELECT count(*)::int FROM together_members m WHERE m.user_id = u.id AND ${LIVE('m')}) AS held
         FROM people p JOIN users u ON u.id = p.id
        WHERE u.deleted_at IS NULL AND NOT u.guest AND (p.family OR u.kind <> 'child') AND ${notBlockedSql('$1::uuid', 'u.id')}
        ORDER BY p.family DESC, lower(COALESCE(u.display_name, u.username::text)) LIMIT 300`,
      [userId],
    );
    return { people: rows.rows.map((r) => ({ ...this.personOf(r), family: r.family, full: r.held >= CIRCLES_EACH })) };
  }

  /**
   * Asks `targetId` into the circle inside the caller's transaction, after every check: a direct tie to the asker, a
   * parent's friends switch outside the family, a fit with everyone already there, and room on both sides. An ask that
   * ran out may be made again. 403 TOGETHER_CANT_ASK, 409 TOGETHER_THEY_HAVE_MANY, TOGETHER_FULL or TOGETHER_ALREADY_IN.
   */
  private async addAsked(client: Executor, circleId: string, askerId: string, targetId: string): Promise<void> {
    if (askerId === targetId) throw cantAsk('not_connected');
    const tie = await client.query<{ family: boolean; ok: boolean }>(
      `SELECT ${sameFamilySql('a.id', 't.id')} AS family, ${mayShareSql('a', 't')} AS ok
         FROM users a, users t WHERE a.id = $1 AND t.id = $2 AND t.deleted_at IS NULL AND NOT t.guest`,
      [askerId, targetId],
    );
    const direct = await client.query<{ friends: boolean }>(`SELECT ${areFriendsSql('$1::uuid', '$2::uuid')} AS friends`, [askerId, targetId]);
    const row = tie.rows[0];
    if (!row || !row.ok || !(row.family || direct.rows[0]!.friends)) throw cantAsk('not_connected');
    if (!row.family && (!(await parentalAllows(client, targetId, 'friends')) || !(await parentalAllows(client, askerId, 'friends')))) throw cantAsk('switch');
    const misfit = await client.query(
      `SELECT 1 FROM together_members m JOIN users o ON o.id = m.user_id, users t
        WHERE m.circle_id = $1 AND t.id = $2 AND m.user_id <> $2 AND o.deleted_at IS NULL AND ${LIVE('m')} AND NOT ${mayShareSql('t', 'o')} LIMIT 1`,
      [circleId, targetId],
    );
    if (misfit.rows[0]) throw cantAsk('not_with_everyone');
    const there = await client.query<{ joined: boolean; live: boolean }>(
      `SELECT m.joined_at IS NOT NULL AS joined, ${LIVE('m')} AS live FROM together_members m WHERE m.circle_id = $1 AND m.user_id = $2`,
      [circleId, targetId],
    );
    if (there.rows[0]?.live) throw new AppError('TOGETHER_ALREADY_IN', 409, 'this person is in this circle or asked already');
    if ((await circlesHeld(client, targetId, circleId)) >= CIRCLES_EACH) {
      throw new AppError('TOGETHER_THEY_HAVE_MANY', 409, `a person is in ${CIRCLES_EACH} circles at most`, { max: CIRCLES_EACH });
    }
    const size = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM together_members m WHERE m.circle_id = $1 AND ${LIVE('m')}`, [circleId]);
    if (size.rows[0]!.n >= CIRCLE_MAX) throw new AppError('TOGETHER_FULL', 409, `a circle holds ${CIRCLE_MAX} people at most`, { max: CIRCLE_MAX });
    await client.query(
      `INSERT INTO together_members (circle_id, user_id, asked_by, asked_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (circle_id, user_id) DO UPDATE SET asked_by = EXCLUDED.asked_by, asked_at = now(), joined_at = NULL`,
      [circleId, targetId, askerId],
    );
  }

  /** Runs `work` in a transaction holding the circle's row lock, when there is a circle. */
  private async inCircle<T>(circleId: string | null, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (circleId) {
        const found = await client.query(`SELECT 1 FROM together_circles WHERE id = $1 FOR UPDATE`, [circleId]);
        if (!found.rows[0]) throw notFound();
      }
      const out = await work(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Tells each person asked, by push and the in-app list; a failure leaves the ask in place. */
  private async tellAsked(askerId: string, circleId: string, asked: readonly string[]): Promise<void> {
    if (!this.notices || asked.length === 0) return;
    const who = await this.pool.query<{ name: string }>(`SELECT COALESCE(display_name, username::text) AS name FROM users WHERE id = $1`, [askerId]);
    const name = who.rows[0]?.name ?? '';
    for (const id of asked) {
      await this.notices
        .push(id, {
          category: 'friends',
          title: 'Learn together',
          body: `${name} asked you to learn together this week. Words are lighter when you carry them together.`,
          data: { kind: 'together_ask', circleId, fromName: name, fromUserId: askerId },
        })
        .catch(() => undefined);
    }
  }

  /** Starts a circle with the learner in it and asks `friendIds` to join. 409 TOGETHER_TOO_MANY, and what asking refuses. */
  async start(userId: string, friendIds: readonly string[], now: Date = new Date()): Promise<TogetherView> {
    const asked = [...new Set(friendIds)].filter((id) => id !== userId);
    const circleId = await this.inCircle(null, async (client) => {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('together:' || $1::text))`, [userId]);
      if ((await circlesHeld(client, userId)) >= CIRCLES_EACH) {
        throw new AppError('TOGETHER_TOO_MANY', 409, `you can be in ${CIRCLES_EACH} circles at once`, { max: CIRCLES_EACH });
      }
      const made = await client.query<{ id: string }>(`INSERT INTO together_circles (created_by) VALUES ($1) RETURNING id`, [userId]);
      const id = made.rows[0]!.id;
      await client.query(`INSERT INTO together_members (circle_id, user_id, joined_at) VALUES ($1, $2, now())`, [id, userId]);
      for (const friend of asked) await this.addAsked(client, id, userId, friend);
      return id;
    });
    await this.tellAsked(userId, circleId, asked);
    return this.view(userId, now);
  }

  /** Asks one more friend into a circle the learner is in. 404 TOGETHER_NOT_FOUND, and what asking refuses. */
  async ask(userId: string, circleId: string, friendId: string, now: Date = new Date()): Promise<TogetherView> {
    await this.inCircle(circleId, async (client) => {
      const me = await client.query(`SELECT 1 FROM together_members WHERE circle_id = $1 AND user_id = $2 AND joined_at IS NOT NULL`, [circleId, userId]);
      if (!me.rows[0]) throw notFound();
      await this.addAsked(client, circleId, userId, friendId);
    });
    await this.tellAsked(userId, circleId, [friendId]);
    return this.view(userId, now);
  }

  /** Joins a circle the learner was asked to, when they still fit with everyone there. 404 TOGETHER_NOT_FOUND, 403 TOGETHER_CANT_ASK. */
  async join(userId: string, circleId: string, now: Date = new Date()): Promise<TogetherView> {
    await this.inCircle(circleId, async (client) => {
      const me = await client.query(`SELECT 1 FROM together_members m WHERE m.circle_id = $1 AND m.user_id = $2 AND m.joined_at IS NULL AND ${LIVE('m')}`, [
        circleId,
        userId,
      ]);
      if (!me.rows[0]) throw notFound();
      const misfit = await client.query(
        `SELECT 1 FROM together_members m JOIN users o ON o.id = m.user_id, users t
          WHERE m.circle_id = $1 AND t.id = $2 AND m.user_id <> $2 AND m.joined_at IS NOT NULL AND o.deleted_at IS NULL AND NOT ${mayShareSql('t', 'o')} LIMIT 1`,
        [circleId, userId],
      );
      if (misfit.rows[0]) throw cantAsk('not_with_everyone');
      await client.query(`UPDATE together_members SET joined_at = now() WHERE circle_id = $1 AND user_id = $2`, [circleId, userId]);
    });
    return this.view(userId, now);
  }

  /** Leaves a circle, or says no to one asked; a circle nobody is left in ends. 404 TOGETHER_NOT_FOUND. */
  async leave(userId: string, circleId: string, now: Date = new Date()): Promise<TogetherView> {
    await this.inCircle(circleId, async (client) => {
      const gone = await client.query(`DELETE FROM together_members WHERE circle_id = $1 AND user_id = $2`, [circleId, userId]);
      if ((gone.rowCount ?? 0) === 0) throw notFound();
      await endEmpty(client, [circleId]);
    });
    return this.view(userId, now);
  }

  /**
   * Collects the gems of a goal met this week or last, once a person a goal, when they learned that week. Takes the
   * learner's purse lock before the circle's row, the order every gem payment keeps. 404 TOGETHER_NOT_FOUND, 409
   * TOGETHER_NOTHING_TO_CLAIM.
   */
  async claim(userId: string, circleId: string, week: string, now: Date = new Date()): Promise<TogetherClaimAnswer> {
    const thisWeek = togetherWeek(now);
    if (week !== thisWeek && week !== previousWeek(thisWeek)) throw nothingToClaim('there is nothing to collect for that week');
    const client = await this.pool.connect();
    let granted = 0;
    try {
      await client.query('BEGIN');
      await lockPurse(client, userId);
      const found = await client.query(`SELECT 1 FROM together_circles WHERE id = $1 FOR UPDATE`, [circleId]);
      if (!found.rows[0]) throw notFound();
      const members = (await this.membersOf(client, [circleId])).get(circleId) ?? [];
      if (!members.some((m) => m.id === userId && m.joined_at)) throw notFound();
      const weeks = await weeksOf(client, members.map((m) => m.id), weeksBack(week), week);
      const before = week === thisWeek ? undefined : new Date(`${thisWeek}T00:00:00Z`);
      const done = await client.query(`SELECT 1 FROM together_claims WHERE circle_id = $1 AND user_id = $2 AND week = $3::date`, [circleId, userId, week]);
      const goal = goalFor(week, joinedFor(members, weeks, before), userId, done.rows[0] !== undefined);
      if (!goal.claimable) throw nothingToClaim('there is nothing to collect for that week');
      granted = await this.payWeek(client, userId, circleId, week);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return { ...(await this.view(userId, now)), granted };
  }

  /**
   * Cheers a friend's or family member's milestone with one of the warm words; a later word replaces the first. The
   * owner hears of a cheer by push at most once a day of theirs. 400 TOGETHER_CHEER_UNKNOWN, 404 TOGETHER_NOT_FOUND.
   */
  async cheer(userId: string, milestoneId: string, cheer: string, now: Date = new Date()): Promise<{ mine: Cheer }> {
    if (!isCheer(cheer)) throw new AppError('TOGETHER_CHEER_UNKNOWN', 400, 'no such cheer');
    const seen = (await this.milestones(userId)).find((m) => m.id === milestoneId);
    if (!seen) throw notFound();
    const saved = await this.pool.query<{ fresh: boolean }>(
      `INSERT INTO milestone_cheers (milestone_id, from_id, cheer) VALUES ($1, $2, $3)
       ON CONFLICT (milestone_id, from_id) DO UPDATE SET cheer = EXCLUDED.cheer
       RETURNING (xmax = 0) AS fresh`,
      [milestoneId, userId, cheer],
    );
    if (saved.rows[0]?.fresh && this.notices) await this.tellCheered(seen.who.id, userId, now).catch(() => undefined);
    return { mine: cheer };
  }

  private async tellCheered(ownerId: string, fromId: string, now: Date): Promise<void> {
    const who = await this.pool.query<{ zone: string | null; name: string }>(
      `SELECT (SELECT timezone FROM users WHERE id = $1) AS zone, COALESCE(display_name, username::text) AS name FROM users WHERE id = $2`,
      [ownerId, fromId],
    );
    const day = localDate(now, who.rows[0]?.zone ?? 'UTC');
    const told = await this.pool.query(`INSERT INTO cheer_told_days (user_id, day) VALUES ($1, $2::date) ON CONFLICT DO NOTHING`, [ownerId, day]);
    if ((told.rowCount ?? 0) === 0) return;
    const name = who.rows[0]?.name ?? '';
    await this.notices!.push(ownerId, {
      category: 'friends',
      title: 'A cheer for you',
      body: `${name} cheered you on for your progress. We could hear it from here.`,
      data: { kind: 'together_cheer', fromName: name, fromUserId: fromId },
    });
  }

  /** The circle's joined people as builders and the work they are at, read under the circle's lock. */
  private async building(client: Executor, circleId: string, userId: string, now: Date): Promise<{ people: Builder[]; work: NextWork }> {
    const week = togetherWeek(now);
    const members = (await this.membersOf(client, [circleId])).get(circleId) ?? [];
    const weeks = await weeksOf(client, members.map((m) => m.id), weeksBack(week), week);
    const people = buildersOf(members, weeks, week);
    if (!people.some((p) => p.id === userId)) throw notFound();
    return { people, work: nextWork(circleId, (await worksOf(client, [circleId], userId)).get(circleId), people, now) };
  }

  /**
   * Chooses what the circle builds next, or changes that choice while the others still choose. 404 TOGETHER_NOT_FOUND,
   * 409 TOGETHER_SETTLED when the circle has settled, or is at another work by now.
   */
  async choose(userId: string, circleId: string, n: number, kind: CircleWorkKey, now: Date = new Date()): Promise<TogetherView> {
    const built = await this.inCircle(circleId, async (client) => {
      const { people, work } = await this.building(client, circleId, userId, now);
      if (work.n === n && work.kind !== null && work.choices.some((c) => c.id === userId && c.kind === kind)) return [];
      if (people.length < CIRCLE_MIN || work.n !== n || work.kind !== null || !work.offers.includes(kind)) throw settled();
      return buildOn(client, circleId, work, people, { by: userId, chooses: kind }, now);
    });
    await this.tellBuilt(circleId, userId, built);
    return this.view(userId, now);
  }

  /**
   * Takes home what the circle has built, once a person, with its gems for whoever laid a piece of it; the thing itself
   * is set down by the garden (garden/service.ts). Takes the learner's purse lock before the circle's row, the order
   * every gem payment keeps. 404 TOGETHER_NOT_FOUND, 409 TOGETHER_NOTHING_TO_CLAIM.
   */
  async collect(userId: string, circleId: string, n: number, now: Date = new Date()): Promise<TogetherCollectAnswer> {
    const client = await this.pool.connect();
    let granted = 0;
    let kind: CircleWorkKey;
    try {
      await client.query('BEGIN');
      await lockPurse(client, userId);
      const found = await client.query(`SELECT 1 FROM together_circles WHERE id = $1 FOR UPDATE`, [circleId]);
      if (!found.rows[0]) throw notFound();
      const taken = await client.query<{ kind: CircleWorkKey; week: string; helped: boolean }>(
        `UPDATE together_builders b SET taken_at = $4 FROM together_works w
          WHERE w.id = b.work_id AND w.circle_id = $2 AND w.n = $3 AND b.user_id = $1 AND b.taken_at IS NULL
         RETURNING w.kind, to_char(w.finished_week, 'YYYY-MM-DD') AS week,
                   EXISTS (SELECT 1 FROM together_pieces p WHERE p.work_id = w.id AND p.user_id = $1) AS helped`,
        [userId, circleId, n, now],
      );
      const it = taken.rows[0];
      if (!it) throw nothingToClaim('there is nothing here to take home');
      kind = it.kind;
      if (it.helped) granted = await this.payWeek(client, userId, circleId, it.week);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return { ...(await this.view(userId, now)), kind, granted };
  }

  /** The circle's gems of one week, paid to a person once, whether for its goal or for what it built. */
  private async payWeek(client: pg.PoolClient, userId: string, circleId: string, week: string): Promise<number> {
    const first = await client.query(`INSERT INTO together_claims (circle_id, user_id, week, gems) VALUES ($1, $2, $3::date, 0) ON CONFLICT DO NOTHING`, [
      circleId,
      userId,
      week,
    ]);
    if ((first.rowCount ?? 0) === 0) return 0;
    const paid = await earnGewherWithin(client, this.wallet, {
      userId,
      amount: TOGETHER_GEWHER,
      source: 'together',
      refId: circleId,
      idempotencyKey: `together:${circleId}:${userId}:${week}`,
    });
    await client.query(`UPDATE together_claims SET gems = $4 WHERE circle_id = $1 AND user_id = $2 AND week = $3::date`, [circleId, userId, week, paid.granted]);
    return paid.granted;
  }

  /**
   * After a lesson or practice session is recorded: the learner's day lays a piece of what each of their circles builds,
   * one a day in each, and everyone else in a circle hears when that finished it. Best-effort, outside the learning's
   * transaction.
   */
  async afterLearning(userId: string, circles?: readonly string[], now: Date = new Date()): Promise<void> {
    const mine =
      circles ??
      (await this.pool.query<{ circle_id: string }>(`SELECT circle_id FROM together_members WHERE user_id = $1 AND joined_at IS NOT NULL`, [userId])).rows.map(
        (r) => r.circle_id,
      );
    if (mine.length === 0) return;
    const last = await this.pool.query<{ day: string }>(
      `SELECT to_char(last_day, 'YYYY-MM-DD') AS day FROM learning_weeks WHERE user_id = $1 AND last_day IS NOT NULL ORDER BY week DESC LIMIT 1`,
      [userId],
    );
    const day = last.rows[0]?.day;
    if (!day) return;
    for (const circleId of mine) {
      const built = await this.inCircle(circleId, async (client) => {
        const { people, work } = await this.building(client, circleId, userId, now);
        return people.length < CIRCLE_MIN ? [] : buildOn(client, circleId, work, people, { by: userId, learned: day }, now);
      }).catch((err: unknown) => {
        // a circle left or ended since the lesson takes nothing from the others
        if (err instanceof AppError && err.code === 'TOGETHER_NOT_FOUND') return [];
        throw err;
      });
      await this.tellBuilt(circleId, userId, built);
    }
  }

  /** Tells everyone else who built a finished work that it waits for them; a failure leaves the work as it is. */
  private async tellBuilt(circleId: string, byId: string, builders: readonly string[]): Promise<void> {
    if (!this.notices) return;
    for (const id of builders) {
      if (id === byId) continue;
      await this.notices
        .push(id, {
          category: 'friends',
          title: 'You built it together',
          body: 'What your circle was building is finished, and every thumb survived the hammer. It is waiting for your garden.',
          data: { kind: 'together_built', circleId },
        })
        .catch(() => undefined);
    }
  }

  /**
   * A block parts the two people in every circle they share: an unanswered ask to the person blocked is taken back,
   * and otherwise the person who blocked leaves, so nobody is told who blocked whom.
   */
  async onBlock(blockerId: string, blockedId: string): Promise<void> {
    await this.inCircle(null, async (client) => {
      await client.query(
        `DELETE FROM together_members m WHERE m.user_id = $2 AND m.joined_at IS NULL
           AND EXISTS (SELECT 1 FROM together_members o WHERE o.circle_id = m.circle_id AND o.user_id = $1)`,
        [blockerId, blockedId],
      );
      const left = await client.query<{ circle_id: string }>(
        `DELETE FROM together_members m WHERE m.user_id = $1
           AND EXISTS (SELECT 1 FROM together_members o WHERE o.circle_id = m.circle_id AND o.user_id = $2)
         RETURNING m.circle_id`,
        [blockerId, blockedId],
      );
      await endEmpty(client, left.rows.map((r) => r.circle_id));
    });
  }

  /**
   * Removing a friend takes back what stood on the friendship. An unanswered ask between the two is withdrawn, since an
   * ask needs a direct tie; and where the two may no longer share a circle (an adult and a teen, say, who were there as
   * friends) the other person is taken out, so the one who ended the friendship keeps their circles. When the remover
   * was only asked, their ask goes instead. Family is untouched, and two adults may stay together, as strangers may.
   */
  async onUnfriend(userId: string, otherId: string): Promise<void> {
    await this.inCircle(null, async (client) => {
      const asks = await client.query<{ circle_id: string }>(
        `DELETE FROM together_members m
          WHERE m.joined_at IS NULL AND ((m.user_id = $1 AND m.asked_by = $2) OR (m.user_id = $2 AND m.asked_by = $1))
            AND NOT ${sameFamilySql('$1::uuid', '$2::uuid')}
         RETURNING m.circle_id`,
        [userId, otherId],
      );
      const parted = await client.query<{ circle_id: string }>(
        `DELETE FROM together_members m USING users a, users b
          WHERE a.id = $1 AND b.id = $2 AND NOT ${mayShareSql('a', 'b')}
            AND ((m.user_id = $2 AND EXISTS (SELECT 1 FROM together_members o WHERE o.circle_id = m.circle_id AND o.user_id = $1 AND o.joined_at IS NOT NULL))
              OR (m.user_id = $1 AND m.joined_at IS NULL AND EXISTS (SELECT 1 FROM together_members o WHERE o.circle_id = m.circle_id AND o.user_id = $2)))
         RETURNING m.circle_id`,
        [userId, otherId],
      );
      await endEmpty(client, [...asks.rows, ...parted.rows].map((r) => r.circle_id));
    });
  }
}

/** The joined people of a circle as builders: since when they are in it, and the days a week of theirs may bring. */
function buildersOf(members: readonly MemberRow[], weeks: Map<string, Map<string, WeekCounts>>, week: string): Builder[] {
  return members.flatMap((m) => (m.joined_at ? [{ id: m.id, joinedAt: m.joined_at, share: dayShare(weeks.get(m.id), week) }] : []));
}

/** Ends each of `circleIds` that nobody has joined any more; its open asks and what it had not finished go with it. */
export async function endEmpty(db: Executor, circleIds: readonly string[]): Promise<void> {
  if (circleIds.length === 0) return;
  const empty = `NOT EXISTS (SELECT 1 FROM together_members m WHERE m.circle_id = c.id AND m.joined_at IS NOT NULL)`;
  await db.query(`DELETE FROM together_works w USING together_circles c WHERE w.circle_id = c.id AND c.id = ANY($1::uuid[]) AND w.finished_at IS NULL AND ${empty}`, [
    circleIds,
  ]);
  await db.query(`DELETE FROM together_circles c WHERE c.id = ANY($1::uuid[]) AND ${empty}`, [circleIds]);
}
