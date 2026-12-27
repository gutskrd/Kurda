import type pg from 'pg';
import {
  askingOf,
  VISIT_HELPS_GIVEN,
  VISIT_HELPS_TAKEN,
  VISIT_WATER_DROPS,
  VISIT_WATER_GEWHER,
  drinks,
  gardenGlimpse,
  isGardenReaction,
  pourGarden,
  type FriendGarden,
  type FriendGardenAnswer,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { earnGewherWithin, lockPurse } from '../earn/gewher.js';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import { areFriendsSql, closedHereSql } from '../users/age.js';
import type { ProgressNotices } from '../notifications/progress-notices.js';
import { localDate } from '../streaks/streak-logic.js';
import type { WalletService } from '../wallet/service.js';
import { GARDEN_COLUMNS, THING_COLUMNS, TILES_SQL, cameTo, floorOf, looksOf, save, stateOf, type GardenRow, type ThingRow, type TileRow } from './service.js';

/**
 * Friends visiting a garden (shared `garden-visits.ts`): a friend sees it as it stands, leaves a warm word, and may water
 * one thing there a day for a couple of gems. Only friends visit, never a child's garden, and the day's help is held
 * both ways, so it stays a kindness rather than a farm. A friend's drop grows what it falls on but leaves the owner's
 * own water and their count of drops poured, which open land, as the owner's learning made them. The owner hears of a
 * visit by push at most once a day of theirs, and only of a word or a watering, never of a look round.
 */

type Executor = Pick<pg.PoolClient, 'query'>;

const NOT_THERE = (): AppError => new AppError('GARDEN_NOT_FOUND', 404, 'no garden to visit there');

/**
 * The visitor's own day, when `ownerId` is a friend of theirs with a garden they may visit; 404 otherwise, the same for
 * every reason, so a refusal says nothing about anyone. `lock` takes the garden's row lock in the caller's transaction.
 */
async function reach(db: Executor, visitorId: string, ownerId: string, now: Date, lock = false): Promise<string> {
  if (visitorId === ownerId) throw NOT_THERE();
  const found = await db.query<{ zone: string | null }>(
    `SELECT (SELECT timezone FROM users WHERE id = $1) AS zone
       FROM gardens g JOIN users o ON o.id = g.user_id
      WHERE g.user_id = $2 AND o.deleted_at IS NULL AND ${availableSql('o')} AND o.kind <> 'child'
        AND ${areFriendsSql('$1::uuid', '$2::uuid')} AND ${notBlockedSql('$1::uuid', '$2::uuid')}
        -- nor where either one's country keeps friends from their age
        AND NOT ${closedHereSql('o', 'friends')}
        AND NOT EXISTS (SELECT 1 FROM users v WHERE v.id = $1 AND ${closedHereSql('v', 'friends')})
      ${lock ? 'FOR UPDATE OF g' : ''}`,
    [visitorId, ownerId],
  );
  if (!found.rows[0]) throw NOT_THERE();
  return localDate(now, found.rows[0].zone ?? 'UTC');
}

/** Waterings the visitor has given on `day`, anywhere. */
async function helpsGiven(db: Executor, visitorId: string, day: string): Promise<number> {
  const n = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM garden_visits WHERE visitor_id = $1 AND day = $2::date AND watered`, [visitorId, day]);
  return n.rows[0]!.n;
}

/** The friend's garden as the visitor sees it on their `day`, with what they did there and the help they have left. */
async function friendGarden(db: Executor, visitorId: string, ownerId: string, day: string): Promise<FriendGarden> {
  const g = await db.query<GardenRow & { theme: string }>(`SELECT ${GARDEN_COLUMNS}, theme FROM gardens WHERE user_id = $1`, [ownerId]);
  const things = await db.query<ThingRow>(`SELECT ${THING_COLUMNS} FROM garden_things WHERE user_id = $1 ORDER BY seq`, [ownerId]);
  const tiles = await db.query<TileRow>(TILES_SQL, [ownerId]);
  const looks = await looksOf(db, ownerId, g.rows[0]!.theme);
  const state = stateOf(g.rows[0]!, things.rows);
  const floor = floorOf(tiles.rows);
  const visit = await db.query<{ reaction: string | null; watered: boolean }>(
    `SELECT reaction, watered FROM garden_visits WHERE owner_id = $1 AND visitor_id = $2 AND day = $3::date`,
    [ownerId, visitorId, day],
  );
  const said = visit.rows[0]?.reaction;
  const owner = await db.query<{ name: string; username: string }>(
    `SELECT COALESCE(display_name, username::text) AS name, username::text AS username FROM users WHERE id = $1`,
    [ownerId],
  );
  return {
    name: owner.rows[0]!.name,
    username: owner.rows[0]!.username,
    garden: gardenGlimpse(state, floor.tiles, looks.theme, askingOf(g.rows[0]!.asking).stones, cameTo(g.rows[0]!.visitors, state, floor)),
    thirsty: state.things.filter((t) => t.u !== null && t.v !== null && drinks(t)).map((t) => ({ u: t.u!, v: t.v! })),
    reaction: isGardenReaction(said) ? said : null,
    watered: visit.rows[0]?.watered ?? false,
    helpsLeft: Math.max(0, VISIT_HELPS_GIVEN - (await helpsGiven(db, visitorId, day))),
  };
}

/** The in-app list's words for a visit, in English as every notice is; the push is worded again in the reader's language (push/texts.ts). */
const VISIT_NEWS = {
  watered: (name: string) => ({ title: 'Help in your garden', body: `${name} came by and watered your garden. Your plants say thank you.` }),
  word: (name: string) => ({ title: 'A visit to your garden', body: `${name} came by your garden and left you a kind word. The flowers read it first.` }),
};

export class GardenVisits {
  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
    private readonly notices?: Pick<ProgressNotices, 'push'>,
  ) {}

  /** Tells the owner of a visit, unless they were told of one already on their day. */
  private async tell(ownerId: string, visitorId: string, what: keyof typeof VISIT_NEWS, now: Date): Promise<void> {
    if (!this.notices) return;
    const who = await this.pool.query<{ zone: string | null; name: string }>(
      `SELECT (SELECT timezone FROM users WHERE id = $1) AS zone, COALESCE(display_name, username::text) AS name FROM users WHERE id = $2`,
      [ownerId, visitorId],
    );
    const day = localDate(now, who.rows[0]?.zone ?? 'UTC');
    const claimed = await this.pool.query(`UPDATE gardens SET told_on = $2::date WHERE user_id = $1 AND (told_on IS NULL OR told_on < $2::date)`, [ownerId, day]);
    if ((claimed.rowCount ?? 0) === 0) return;
    const name = who.rows[0]?.name ?? '';
    await this.notices.push(ownerId, { category: 'garden', ...VISIT_NEWS[what](name), data: { kind: 'garden_visit', what, fromName: name, fromId: visitorId } });
  }

  /** A friend's garden as the visitor sees it today. 404 GARDEN_NOT_FOUND. */
  async see(visitorId: string, ownerId: string, now: Date = new Date()): Promise<FriendGardenAnswer> {
    const day = await reach(this.pool, visitorId, ownerId, now);
    return { ...(await friendGarden(this.pool, visitorId, ownerId, day)), gewher: 0 };
  }

  /** Leaves a warm word in a friend's garden, one a day, which a later word replaces. 400 GARDEN_REACTION_UNKNOWN, 404 GARDEN_NOT_FOUND. */
  async react(visitorId: string, ownerId: string, reaction: string, now: Date = new Date()): Promise<FriendGardenAnswer> {
    if (!isGardenReaction(reaction)) throw new AppError('GARDEN_REACTION_UNKNOWN', 400, 'no such word to leave');
    const day = await reach(this.pool, visitorId, ownerId, now);
    await this.pool.query(
      `INSERT INTO garden_visits (owner_id, visitor_id, day, reaction) VALUES ($1, $2, $3::date, $4)
       ON CONFLICT (owner_id, visitor_id, day) DO UPDATE SET reaction = EXCLUDED.reaction, at = now()`,
      [ownerId, visitorId, day, reaction],
    );
    await this.tell(ownerId, visitorId, 'word', now);
    return { ...(await friendGarden(this.pool, visitorId, ownerId, day)), gewher: 0 };
  }

  /**
   * Waters the thirsty thing on a square of a friend's garden with a bucket, once a garden a day, and gives the helper
   * their gems. Takes the helper's purse lock before the friend's garden row, the order every garden change keeps.
   * 404 GARDEN_NOT_FOUND, 409 GARDEN_NOT_THIRSTY, GARDEN_HELPED, GARDEN_HELPS_USED or GARDEN_HELPS_FULL.
   */
  async water(visitorId: string, ownerId: string, u: number, v: number, now: Date = new Date()): Promise<FriendGardenAnswer> {
    const client = await this.pool.connect();
    let answer: FriendGardenAnswer;
    try {
      await client.query('BEGIN');
      await lockPurse(client, visitorId);
      const day = await reach(client, visitorId, ownerId, now, true);
      const g = await client.query<GardenRow>(`SELECT ${GARDEN_COLUMNS} FROM gardens WHERE user_id = $1`, [ownerId]);
      const things = await client.query<ThingRow>(`SELECT ${THING_COLUMNS} FROM garden_things WHERE user_id = $1 ORDER BY seq`, [ownerId]);
      const s = stateOf(g.rows[0]!, things.rows);
      const done = await client.query<{ watered: boolean }>(`SELECT watered FROM garden_visits WHERE owner_id = $1 AND visitor_id = $2 AND day = $3::date`, [
        ownerId,
        visitorId,
        day,
      ]);
      if (done.rows[0]?.watered) throw new AppError('GARDEN_HELPED', 409, 'this garden has had your help today');
      if ((await helpsGiven(client, visitorId, day)) >= VISIT_HELPS_GIVEN) throw new AppError('GARDEN_HELPS_USED', 409, 'you have helped all you can today');
      const taken = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM garden_visits WHERE owner_id = $1 AND day = $2::date AND watered`, [ownerId, day]);
      if (taken.rows[0]!.n >= VISIT_HELPS_TAKEN) throw new AppError('GARDEN_HELPS_FULL', 409, 'this garden has had all the help it takes today');
      const thing = s.things.find((t) => t.u === u && t.v === v);
      if (!thing || !drinks(thing)) throw new AppError('GARDEN_NOT_THIRSTY', 409, 'nothing there is thirsty now');
      const pour = pourGarden({ ...s, water: VISIT_WATER_DROPS }, VISIT_WATER_DROPS, thing.id);
      await save(client, ownerId, s, { ...pour.state, water: s.water, poured: s.poured });
      await client.query(
        `INSERT INTO garden_visits (owner_id, visitor_id, day, watered) VALUES ($1, $2, $3::date, true)
         ON CONFLICT (owner_id, visitor_id, day) DO UPDATE SET watered = true, at = now()`,
        [ownerId, visitorId, day],
      );
      const gems = await earnGewherWithin(client, this.wallet, {
        userId: visitorId,
        amount: VISIT_WATER_GEWHER,
        source: 'help',
        refId: ownerId,
        idempotencyKey: `garden-help:${ownerId}:${visitorId}:${day}`,
      });
      const seen = await friendGarden(client, visitorId, ownerId, day);
      await client.query('COMMIT');
      answer = { ...seen, gewher: gems.granted };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    await this.tell(ownerId, visitorId, 'watered', now);
    return answer;
  }
}
