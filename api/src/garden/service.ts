import type pg from 'pg';
import {
  FIRST_CHEST_GEWHER,
  GARDEN_FIRST_PATCH,
  GARDEN_FIRST_WATER,
  GARDEN_KINDS,
  GARDEN_MIDDLE,
  GARDEN_WATER_MOST,
  GARDEN_WATER_PER_LESSON,
  TREE_HARVEST_ZER,
  gardenGlimpse,
  gardenNewDay,
  harvestThing,
  isGardenKey,
  keepsakesDue,
  landingFor,
  moveThing,
  nextLevel,
  pourGarden,
  thingView,
  type GardenGlimpse,
  type GardenKey,
  type GardenLevel,
  type GardenState,
  type GardenThing,
  type KeepsakeKey,
  type GardenAnswer,
  type GardenWater,
  type MyGarden,
} from '@kurda/shared';
import { roadDone } from '../certificates/service.js';
import { AppError } from '../plugins/errors.js';
import { earnWithin } from '../earn/service.js';
import { GARDEN_BUY_REASON, GARDEN_LAND_REASON, earnGewherWithin, firstGewherKey, lockPurse } from '../earn/gewher.js';
import { grantBagGiftWithin } from '../gifts/bag.js';
import { localDate } from '../streaks/streak-logic.js';
import type { WalletService } from '../wallet/service.js';

/**
 * The learner's garden (shared `garden.ts`): lessons earn its water, water grows what is planted, and its grown harvest
 * kinds gather gems on each of the learner's days that they come. Every change runs in one transaction that takes the
 * purse's locks first and the garden's row after (earn/gewher.ts), loads the garden, counts a new day, applies the
 * shared rules, and writes back only what changed.
 */

type Executor = Pick<pg.PoolClient, 'query'>;

/** The Zêr ledger reason of a grown tree's harvest, as the tree paid it before. */
export const TREE_HARVEST_REASON = 'tree_harvest';

/** How a thing came to the garden, as `garden_things.source` keeps it. */
type Source = 'start' | 'tree' | 'bought' | 'keepsake';

interface GardenRow {
  level: number;
  water: number;
  earned: number;
  poured: number;
  tended_on: string | null;
}

interface ThingRow {
  id: string;
  kind: string;
  u: number | null;
  v: number | null;
  growth: number;
  harvests: number;
  held: number;
}

/** What a finished lesson reports about the garden, and what a change answers: the garden after it and what it did. */
export type WaterEarned = GardenWater;
export type GardenChange = GardenAnswer;

const NOTHING: Omit<GardenChange, 'garden'> = { grew: [], ready: [], poured: 0, gewher: 0, zer: 0, placed: null, arrived: [], bagGift: null };

const levelOf = (n: number): GardenLevel => (n >= 3 ? 3 : n <= 1 ? 1 : 2);

function stateOf(g: GardenRow, rows: ThingRow[]): GardenState {
  const things: GardenThing[] = [];
  for (const r of rows) {
    // a kind this server no longer knows stays stored and untouched, out of the rules' sight
    if (!isGardenKey(r.kind)) continue;
    things.push({ id: r.id, kind: r.kind, u: r.u, v: r.v, growth: r.growth, harvests: r.harvests, held: r.held });
  }
  return { level: levelOf(g.level), water: g.water, earned: g.earned, poured: g.poured, things };
}

/** Creates the learner's garden when it is missing, with the first sapling and the tomato patch; true when it was made now. */
async function ensureGarden(db: Executor, userId: string): Promise<boolean> {
  const made = await db.query(`INSERT INTO gardens (user_id, water) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`, [userId, GARDEN_FIRST_WATER]);
  if ((made.rowCount ?? 0) === 0) return false;
  const patch = GARDEN_FIRST_PATCH;
  await db.query(
    `INSERT INTO garden_things (user_id, kind, u, v, growth, source) VALUES ($1, 'beru', $2, $2, 0, 'start'), ($1, $3, $4, $5, $6, 'start')`,
    [userId, GARDEN_MIDDLE, patch.kind, patch.u, patch.v, patch.growth],
  );
  return true;
}

const GARDEN_COLUMNS = `level, water, earned, poured, tended_on::text AS tended_on`;
const THING_COLUMNS = `id, kind, u, v, growth, harvests, held`;

/** A garden loaded under its lock, and today as the learner counts it. */
interface Loaded {
  state: GardenState;
  /** the learner's own day, 'YYYY-MM-DD' in their timezone, which this request counts for */
  day: string;
  /** things a new day brought ready to pick */
  gathered: string[];
}

/**
 * Loads the garden under its row lock, inside the caller's transaction, after the purse's locks, and counts the
 * learner's day once: the first visit or lesson of each of their own days gathers for every grown harvest kind, and the
 * days they did not come count for nothing.
 */
async function load(db: Executor, userId: string, now: Date): Promise<Loaded> {
  const g = await db.query<GardenRow & { timezone: string }>(
    `SELECT ${GARDEN_COLUMNS}, (SELECT timezone FROM users WHERE id = $1) AS timezone FROM gardens WHERE user_id = $1 FOR UPDATE`,
    [userId],
  );
  const row = g.rows[0]!;
  const things = await db.query<ThingRow>(`SELECT ${THING_COLUMNS} FROM garden_things WHERE user_id = $1 ORDER BY seq`, [userId]);
  const state = stateOf(row, things.rows);
  const day = localDate(now, row.timezone ?? 'UTC');
  if (row.tended_on !== null && day <= row.tended_on) return { state, day: row.tended_on, gathered: [] };
  const fresh = gardenNewDay(state);
  await save(db, userId, state, fresh.state);
  await db.query(`UPDATE gardens SET tended_on = $2::date WHERE user_id = $1`, [userId, day]);
  return { state: fresh.state, day, gathered: fresh.ready };
}

/**
 * Writes back what changed between two states of one garden. Moves clear their squares first, so a swap never meets
 * the one-thing-a-square index half done.
 */
async function save(db: Executor, userId: string, before: GardenState, after: GardenState): Promise<void> {
  await db.query(`UPDATE gardens SET level = $2, water = $3, earned = $4, poured = $5, updated_at = now() WHERE user_id = $1`, [
    userId,
    after.level,
    after.water,
    after.earned,
    after.poured,
  ]);
  const was = new Map(before.things.map((t) => [t.id, t]));
  const gone = before.things.filter((t) => !after.things.some((a) => a.id === t.id)).map((t) => t.id);
  if (gone.length > 0) await db.query(`DELETE FROM garden_things WHERE user_id = $1 AND id = ANY($2::uuid[])`, [userId, gone]);
  const changed = after.things.filter((t) => {
    const b = was.get(t.id);
    return b && (b.u !== t.u || b.v !== t.v || b.growth !== t.growth || b.harvests !== t.harvests || b.held !== t.held);
  });
  const moved = changed.filter((t) => was.get(t.id)!.u !== t.u || was.get(t.id)!.v !== t.v).map((t) => t.id);
  if (moved.length > 0) await db.query(`UPDATE garden_things SET u = NULL, v = NULL WHERE user_id = $1 AND id = ANY($2::uuid[])`, [userId, moved]);
  if (changed.length > 0) {
    await db.query(
      `UPDATE garden_things g SET u = c.u, v = c.v, growth = c.growth, harvests = c.harvests, held = c.held
         FROM unnest($2::uuid[], $3::smallint[], $4::smallint[], $5::int[], $6::int[], $7::int[]) AS c(id, u, v, growth, harvests, held)
        WHERE g.user_id = $1 AND g.id = c.id`,
      [
        userId,
        changed.map((t) => t.id),
        changed.map((t) => t.u),
        changed.map((t) => t.v),
        changed.map((t) => t.growth),
        changed.map((t) => t.harvests),
        changed.map((t) => t.held),
      ],
    );
  }
}

/** Sets something new down where `landingFor` puts it, the shed when the open land is full; returns its id and the state with it. */
async function setDown(
  db: Executor,
  userId: string,
  s: GardenState,
  kind: GardenKey,
  source: Source,
  want?: readonly [number, number] | null,
): Promise<{ id: string; state: GardenState } | null> {
  const square = landingFor(s, want);
  const res = await db.query<{ id: string }>(
    `INSERT INTO garden_things (user_id, kind, u, v, source) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, kind) WHERE source = 'keepsake' DO NOTHING
     RETURNING id`,
    [userId, kind, square?.[0] ?? null, square?.[1] ?? null, source],
  );
  const id = res.rows[0]?.id;
  if (!id) return null;
  const thing: GardenThing = { id, kind, u: square?.[0] ?? null, v: square?.[1] ?? null, growth: 0, harvests: 0, held: 0 };
  return { id, state: { ...s, things: [...s.things, thing] } };
}

/**
 * Sets down the keepsakes the learner has come to and does not hold: a week's and a month's streak at their longest,
 * a hundred drops earned, a league promotion and the whole lesson road finished. Asked whenever the garden is opened or
 * watered, so a keepsake earned elsewhere arrives the next time the learner is here. The road is only asked about while
 * its trophy is still to come, since it is the dearest of these to work out.
 */
async function bringKeepsakes(db: Executor, userId: string, s: GardenState): Promise<{ state: GardenState; arrived: string[]; kinds: KeepsakeKey[] }> {
  const facts = await db.query<{ longest: number | null; promoted: boolean }>(
    `SELECT (SELECT longest_streak FROM user_streaks WHERE user_id = $1) AS longest,
            EXISTS (SELECT 1 FROM league_weeks WHERE user_id = $1 AND outcome = 'promoted') AS promoted`,
    [userId],
  );
  const held = await db.query<{ kind: string }>(`SELECT kind FROM garden_things WHERE user_id = $1 AND source = 'keepsake'`, [userId]);
  const holds = new Set(held.rows.map((r) => r.kind).filter(isGardenKey));
  const due = keepsakesDue(holds, {
    streak: facts.rows[0]?.longest ?? 0,
    earned: s.earned,
    promoted: facts.rows[0]?.promoted ?? false,
    road: !holds.has('appleCup') && (await roadDone(db, userId)),
  });
  let state = s;
  const arrived: string[] = [];
  const kinds: KeepsakeKey[] = [];
  for (const key of due) {
    const set = await setDown(db, userId, state, key, 'keepsake');
    if (!set) continue;
    state = set.state;
    arrived.push(set.id);
    kinds.push(key);
  }
  return { state, arrived, kinds };
}

/**
 * Water for a completed lesson or practice session, inside the completion's transaction, once per completion; a lesson
 * counts the learner's day as a visit does. A learner's first lesson makes their garden. A child's profile, who has no
 * chests, is given the first chest's gems with it, under the same key, so nobody is given them twice.
 */
export async function earnWater(
  db: pg.PoolClient,
  wallet: WalletService,
  userId: string,
  amount = GARDEN_WATER_PER_LESSON,
  now: Date = new Date(),
): Promise<WaterEarned> {
  await lockPurse(db, userId);
  if (await ensureGarden(db, userId)) await welcomeChild(db, wallet, userId);
  const res = await db.query<{ water: number; was: number; earned: number }>(
    `UPDATE gardens g SET water = LEAST($3::int, g.water + $2::int), earned = g.earned + $2::int, updated_at = now()
       FROM (SELECT water FROM gardens WHERE user_id = $1 FOR UPDATE) old
      WHERE g.user_id = $1
      RETURNING g.water, old.water AS was, g.earned`,
    [userId, amount, GARDEN_WATER_MOST],
  );
  const row = res.rows[0]!;
  const kept = await bringKeepsakes(db, userId, (await load(db, userId, now)).state);
  return { gained: row.water - row.was, water: row.water, keepsakes: kept.kinds };
}

/** The first chest's gems for a child's profile, on the day its garden is made. */
async function welcomeChild(db: pg.PoolClient, wallet: WalletService, userId: string): Promise<void> {
  const who = await db.query<{ child: boolean }>(`SELECT kind = 'child' AS child FROM users WHERE id = $1`, [userId]);
  if (!who.rows[0]?.child) return;
  await earnGewherWithin(db, wallet, { userId, amount: FIRST_CHEST_GEWHER, source: 'first_chest', idempotencyKey: firstGewherKey(userId) });
}

export class GardenService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
  ) {}

  /**
   * Runs `work` on the learner's locked garden in one transaction: purse first (Zêr too when asked), then the garden,
   * with the learner's day counted.
   */
  private async change<T>(userId: string, withZer: boolean, now: Date, work: (db: pg.PoolClient, s: GardenState, at: Loaded) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await lockPurse(client, userId, withZer);
      if (await ensureGarden(client, userId)) await welcomeChild(client, this.wallet, userId);
      const at = await load(client, userId, now);
      const out = await work(client, at.state, at);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  private async view(db: Executor, userId: string, s: GardenState): Promise<MyGarden> {
    const [purse, who] = await Promise.all([
      db.query<{ currency: string; balance: number }>(`SELECT currency, balance FROM wallet_balances WHERE user_id = $1 AND currency IN ('zer', 'gewher')`, [userId]),
      db.query<{ child: boolean }>(`SELECT kind = 'child' AS child FROM users WHERE id = $1`, [userId]),
    ]);
    const held = (c: string): number => purse.rows.find((r) => r.currency === c)?.balance ?? 0;
    return {
      level: s.level,
      water: s.water,
      earned: s.earned,
      poured: s.poured,
      things: s.things.map((t) => thingView(s, t)),
      next: nextLevel(s),
      gewher: held('gewher'),
      zer: held('zer'),
      zerBuys: who.rows[0]?.child === false,
    };
  }

  /**
   * The garden, made on first sight, with any keepsake that has arrived since it was last opened; `ready` names what the
   * day's first visit found gathered.
   */
  async mine(userId: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      const kept = await bringKeepsakes(db, userId, s);
      return { ...NOTHING, ready: at.gathered, arrived: kept.arrived, garden: await this.view(db, userId, kept.state) };
    });
  }

  /**
   * Pours held water, `count` drops or all there are, over everything that drinks, or onto the one thing `id` names.
   * 409 GARDEN_NO_WATER when nothing could be poured: no water, or nothing growing.
   */
  async water(userId: string, count: number, id?: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s) => {
      if (id !== undefined && !s.things.some((t) => t.id === id)) throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      if (s.water <= 0) throw new AppError('GARDEN_NO_WATER', 409, 'there is no water to pour: a lesson earns some');
      const pour = pourGarden(s, count, id);
      if (pour.poured === 0) throw new AppError('GARDEN_NO_WATER', 409, 'nothing here is thirsty now');
      await save(db, userId, s, pour.state);
      return { ...NOTHING, grew: pour.grew, ready: pour.ready, poured: pour.poured, garden: await this.view(db, userId, pour.state) };
    });
  }

  /**
   * Picks what stands ready: the gems a harvest kind has gathered, paid to everyone, and a tree's crop, which pays a
   * member Zêr and may put a gift in the bag, as the tree did. The gems are keyed by thing and the learner's day, which
   * gathers once, and the crop by thing and crop, so a retry pays once. 404 GARDEN_NOT_FOUND, 409 GARDEN_NOT_READY.
   */
  async harvest(userId: string, id: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, true, now, async (db, s, at) => {
      const thing = s.things.find((t) => t.id === id);
      if (!thing) throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      const picked = harvestThing(s, id);
      if (!picked) throw new AppError('GARDEN_NOT_READY', 409, 'there is nothing to pick here yet');
      await save(db, userId, s, picked.state);
      const round = String(picked.state.things.find((t) => t.id === id)?.harvests ?? 1);
      let zer = 0;
      let bagGift: GardenChange['bagGift'] = null;
      if (picked.tree) {
        const paid = await earnWithin(db, this.wallet, {
          userId,
          amount: TREE_HARVEST_ZER,
          reason: TREE_HARVEST_REASON,
          refId: id,
          idempotencyKey: `garden-tree:${id}:${round}`,
          now,
        });
        zer = paid.granted;
        const bag = await grantBagGiftWithin(db, { userId, source: 'harvest', ref: `${id}:${round}` });
        bagGift = bag ? { sku: bag.sku, name: bag.name } : null;
      }
      const gems = await earnGewherWithin(db, this.wallet, {
        userId,
        amount: picked.gewher,
        source: thing.kind === 'beehive' ? 'honey' : 'harvest',
        refId: id,
        idempotencyKey: `garden-pick:${id}:${at.day}`,
      });
      return { ...NOTHING, gewher: gems.granted, zer, bagGift, garden: await this.view(db, userId, picked.state) };
    });
  }

  /**
   * Buys a kind and sets it down on `at` when that square is open and free, else on the first free square, else in the
   * shed. Gems for nearly everything, Zêr for the rare trees, which a child's profile does not buy; a keepsake is never
   * sold. `requestId` makes a retried purchase buy once. 404 GARDEN_KIND_NOT_FOUND, 409 GARDEN_NOT_SOLD, 403
   * CHILD_PROFILE, 402 INSUFFICIENT_FUNDS.
   */
  async buy(userId: string, key: string, at?: readonly [number, number] | null, requestId?: string): Promise<GardenChange> {
    if (!isGardenKey(key)) throw new AppError('GARDEN_KIND_NOT_FOUND', 404, 'no such thing to plant');
    const kind = GARDEN_KINDS[key];
    if (kind.currency === null) throw new AppError('GARDEN_NOT_SOLD', 409, 'a keepsake is earned, never bought');
    const currency = kind.currency;
    return this.change(userId, currency === 'zer', new Date(), async (db, s) => {
      if (currency === 'zer') {
        const who = await db.query<{ child: boolean }>(`SELECT kind = 'child' AS child FROM users WHERE id = $1`, [userId]);
        if (who.rows[0]?.child !== false) throw new AppError('CHILD_PROFILE', 403, 'this part of Hevalo is not for child profiles');
      }
      const paid = await this.wallet.debitWithin(db, {
        userId,
        currency,
        amount: kind.price,
        reason: GARDEN_BUY_REASON,
        refId: key,
        idempotencyKey: requestId ? `garden-buy:${userId}:${requestId}` : undefined,
      });
      if (paid.duplicate) return { ...NOTHING, garden: await this.view(db, userId, s) };
      const set = await setDown(db, userId, s, key, 'bought', at);
      return { ...NOTHING, placed: set?.id ?? null, garden: await this.view(db, userId, set?.state ?? s) };
    });
  }

  /** Moves a thing to an open square, swapping with what stands there, or to the shed with null. 404, 409 GARDEN_CLOSED. */
  async move(userId: string, id: string, to: readonly [number, number] | null): Promise<GardenChange> {
    return this.change(userId, false, new Date(), async (db, s) => {
      const moved = moveThing(s, id, to);
      if (moved === 'missing') throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      if (moved === 'closed') throw new AppError('GARDEN_CLOSED', 409, 'that land is not open yet');
      await save(db, userId, s, moved);
      return { ...NOTHING, garden: await this.view(db, userId, moved) };
    });
  }

  /**
   * Opens the next ring of land, for its gems, once enough drops have been earned by learning. 409 GARDEN_ALL_OPEN,
   * 409 GARDEN_LAND_LOCKED, 402 INSUFFICIENT_FUNDS.
   */
  async open(userId: string): Promise<GardenChange> {
    return this.change(userId, false, new Date(), async (db, s) => {
      const step = nextLevel(s);
      if (!step) throw new AppError('GARDEN_ALL_OPEN', 409, 'the whole hill is open');
      if (s.earned < step.earned) throw new AppError('GARDEN_LAND_LOCKED', 409, 'more lessons open this land');
      await this.wallet.debitWithin(db, {
        userId,
        currency: 'gewher',
        amount: step.price,
        reason: GARDEN_LAND_REASON,
        refId: String(step.to),
        idempotencyKey: `garden-land:${userId}:${step.to}`,
      });
      const opened: GardenState = { ...s, level: step.to };
      await save(db, userId, s, opened);
      return { ...NOTHING, garden: await this.view(db, userId, opened) };
    });
  }

  /** Someone's garden as their profile shows it; null before their first lesson made one. */
  async glimpse(userId: string): Promise<GardenGlimpse | null> {
    const g = await this.pool.query<GardenRow>(`SELECT ${GARDEN_COLUMNS} FROM gardens WHERE user_id = $1`, [userId]);
    if (!g.rows[0]) return null;
    const things = await this.pool.query<ThingRow>(`SELECT ${THING_COLUMNS} FROM garden_things WHERE user_id = $1 ORDER BY seq`, [userId]);
    return gardenGlimpse(stateOf(g.rows[0], things.rows));
  }
}
