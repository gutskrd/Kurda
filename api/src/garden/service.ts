import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  askMore,
  bringPostcard,
  cameOf,
  cardsOf,
  cardsShown,
  askingOf,
  askingShown,
  finishMaking,
  gardenBeauty,
  giveWant,
  isGardenWant,
  startMaking,
  swapAsk,
  CHILD_LESSONS_A_DAY,
  CHILD_LESSON_GEWHER,
  FIRST_CHEST_GEWHER,
  FIRST_PATHS,
  GARDEN_FIRST_PATCH,
  GARDEN_FIRST_WELL,
  GARDEN_KINDS,
  GARDEN_MIDDLE,
  GARDEN_THEMES,
  GARDEN_THEME_KINDS,
  GARDEN_TILE_KEYS,
  GARDEN_WEEK,
  GARDEN_WEEK_DAYS,
  GARDEN_RAIN,
  GARDEN_RAIN_AFTER_DAYS,
  GARDEN_WATER_MOST,
  TREE_HARVEST_ZER,
  TREE_ZER_CROPS_A_DAY,
  TREE_GEM_CROPS_A_DAY,
  cartBrings,
  cartComes,
  cartsDone,
  changeFloor,
  fetchWater,
  gardenGlimpse,
  gardenNewDay,
  harvestEvery,
  harvestThing,
  isCircleWork,
  isGardenKey,
  isGardenReaction,
  isGardenTheme,
  isGiftFlower,
  roomFor,
  isGardenTileKey,
  keepsakesDue,
  landingFor,
  loadCart,
  newrozOn,
  newrozStart,
  soldOn,
  moveThing,
  nextLevel,
  noTileStock,
  openPostcard,
  pourGarden,
  pouredKeepsake,
  raiseThing,
  stageOf,
  topLevelOf,
  unpackCart,
  visitorsByBeauty,
  waitingVisitor,
  wearLook,
  wellAt,
  themeZerPrice,
  thingView,
  wellOf,
  wellReadyIn,
  zerForGems,
  zerPriceOf,
  type GardenFloor,
  type GardenPay,
  type GardenAskingKept,
  type GardenCardsKept,
  type GardenBuild,
  type GardenGlimpse,
  type GardenGood,
  type GardenKey,
  type GardenLevel,
  type GardenPostcard,
  type GardenState,
  type GardenThemeKey,
  type GardenThing,
  type GardenThingLevel,
  type GardenTileChange,
  type KeepsakeKey,
  type GardenAnswer,
  type GardenPicked,
  type GardenFestival,
  type GardenLesson,
  type GardenVisitNote,
  type GardenVisitorKey,
  type MyGarden,
} from '@kurda/shared';
import { roadDone } from '../certificates/service.js';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { earnWithin } from '../earn/service.js';
import {
  GARDEN_BUY_REASON,
  GARDEN_LAND_REASON,
  GARDEN_RAISE_REASON,
  GARDEN_THEME_REASON,
  GARDEN_TILES_REASON,
  earnGewherWithin,
  firstGewherKey,
  gewherPaidToday,
  lockPurse,
} from '../earn/gewher.js';
import { type PublicUrl, resolveAvatarUrl } from '../cosmetics/access.js';
import { grantBagGiftWithin } from '../gifts/bag.js';
import { availableSql } from '../moderation/availability.js';
import { areFriendsSql } from '../users/age.js';
import { assertParentalAllowed } from '../parental/supervision.js';
import { dayDiff, localDate } from '../streaks/streak-logic.js';
import { builtKindsSql, builtWith } from '../together/works.js';
import type { WalletService } from '../wallet/service.js';

/**
 * The learner's garden (shared `garden.ts`, `garden-tiles.ts`, `garden-themes.ts` and `garden-week.ts`): its well gives
 * water when fetched and then rests, water grows what is planted, its grown harvest kinds gather gems on each day the
 * learner learns, and gems make things finer, lay its floor and buy its looks. Every change runs in one transaction that
 * takes the purse's locks first and the garden's row after (earn/gewher.ts), loads the garden, applies the shared rules,
 * and writes back only what changed.
 */

type Executor = Pick<pg.PoolClient, 'query'>;

/** The Zêr ledger reason of a grown tree's harvest, as the tree paid it before. */
export const TREE_HARVEST_REASON = 'tree_harvest';

/** How a thing came to the garden, as `garden_things.source` keeps it. */
type Source = 'start' | 'tree' | 'bought' | 'keepsake' | 'gift';

export interface GardenRow {
  level: number;
  water: number;
  poured: number;
  fetched_at: Date | null;
  fetch_id: string | null;
  tended_on: string | null;
  rain_on: string | null;
  /** what Hevalo asks for and what the oven and the mill make, as stored */
  asking: unknown;
  /** the animals that came, as stored; null while nobody has written them down */
  visitors: unknown;
  /** the postcards that came, as stored; null while none has */
  cards: unknown;
  learned_days: number;
}

export interface ThingRow {
  id: string;
  kind: string;
  u: number | null;
  v: number | null;
  growth: number;
  harvests: number;
  held: number;
  level: number;
  worn: number | null;
}

export interface TileRow {
  u: number;
  v: number;
  kind: string;
}

interface StockRow {
  kind: string;
  count: number;
}

/** A change to the floor as a request names it, its kinds not yet known to be tiles. */
type TileChangeAsked = { lay: Array<{ u: number; v: number; kind: string }>; lift: GardenTileChange['lift'] };

/** What a change answers: the garden after it and what it did. */
export type GardenChange = GardenAnswer;

const NOTHING: Omit<GardenChange, 'garden'> = { grew: [], ready: [], poured: 0, gewher: 0, water: 0, zer: 0, placed: null, arrived: [], bagGift: null, cropLater: false };

const levelOf = (n: number): GardenLevel => (n >= 3 ? 3 : n <= 1 ? 1 : 2);
const thingLevelOf = (kind: GardenKey, n: number): GardenThingLevel => Math.min(topLevelOf(kind), Math.max(1, Math.trunc(n)));

export function stateOf(g: GardenRow, rows: ThingRow[]): GardenState {
  const things: GardenThing[] = [];
  for (const r of rows) {
    // a kind this server no longer knows stays stored and untouched, out of the rules' sight
    if (!isGardenKey(r.kind)) continue;
    const { id, kind, u, v, growth, harvests, held, worn } = r;
    things.push({ id, kind, u, v, growth, harvests, held, level: thingLevelOf(kind, r.level), worn: worn === null ? null : thingLevelOf(kind, worn) });
  }
  return { level: levelOf(g.level), water: g.water, poured: g.poured, fetchedAt: g.fetched_at ? g.fetched_at.getTime() : null, things };
}

/** Creates the learner's garden when it is missing, with the first sapling, the tomato patch and a full well; true when it was made now. */
async function ensureGarden(db: Executor, userId: string): Promise<boolean> {
  const made = await db.query(`INSERT INTO gardens (user_id, visitors) VALUES ($1, '[]') ON CONFLICT (user_id) DO NOTHING`, [userId]);
  if ((made.rowCount ?? 0) === 0) return false;
  const [patch, well] = [GARDEN_FIRST_PATCH, GARDEN_FIRST_WELL];
  await db.query(
    `INSERT INTO garden_things (user_id, kind, u, v, growth, source)
     VALUES ($1, 'beru', $2, $2, 0, 'start'), ($1, $3, $4, $5, $6, 'start'), ($1, 'well', $7, $8, 0, 'start')`,
    [userId, GARDEN_MIDDLE, patch.kind, patch.u, patch.v, patch.growth, well.u, well.v],
  );
  return true;
}

export const GARDEN_COLUMNS = `level, water, poured, fetched_at, fetch_id, tended_on::text AS tended_on, rain_on::text AS rain_on, asking, visitors, cards, learned_days`;
export const THING_COLUMNS = `id, kind, u, v, growth, harvests, held, level, worn`;
export const TILES_SQL = `SELECT u, v, kind FROM garden_tiles WHERE user_id = $1 ORDER BY v, u`;

/** The floor as stored; a tile kind this server no longer knows stays stored and untouched, out of the rules' sight. */
export function floorOf(tiles: TileRow[], stock: StockRow[] = []): GardenFloor {
  const floor: GardenFloor = { tiles: [], stock: noTileStock() };
  for (const r of tiles) if (isGardenTileKey(r.kind)) floor.tiles.push({ u: r.u, v: r.v, kind: r.kind });
  for (const r of stock) if (isGardenTileKey(r.kind)) floor.stock[r.kind] = r.count;
  return floor;
}

async function loadFloor(db: Executor, userId: string): Promise<GardenFloor> {
  const tiles = await db.query<TileRow>(TILES_SQL, [userId]);
  const stock = await db.query<StockRow>(`SELECT kind, count FROM garden_tile_stock WHERE user_id = $1`, [userId]);
  return floorOf(tiles.rows, stock.rows);
}

/** Writes back what changed between two floors: squares taken up go, squares laid or laid over are written, and the stock. */
async function saveFloor(db: Executor, userId: string, before: GardenFloor, after: GardenFloor): Promise<void> {
  const square = (t: { u: number; v: number }): string => `${t.u},${t.v}`;
  const was = new Map(before.tiles.map((t) => [square(t), t.kind]));
  const now = new Set(after.tiles.map(square));
  const lifted = before.tiles.filter((t) => !now.has(square(t)));
  const laid = after.tiles.filter((t) => was.get(square(t)) !== t.kind);
  if (lifted.length > 0) {
    await db.query(
      `DELETE FROM garden_tiles g USING unnest($2::smallint[], $3::smallint[]) AS c(u, v) WHERE g.user_id = $1 AND g.u = c.u AND g.v = c.v`,
      [userId, lifted.map((t) => t.u), lifted.map((t) => t.v)],
    );
  }
  if (laid.length > 0) {
    await db.query(
      `INSERT INTO garden_tiles (user_id, u, v, kind)
       SELECT $1::uuid, c.u, c.v, c.kind FROM unnest($2::smallint[], $3::smallint[], $4::text[]) AS c(u, v, kind)
       ON CONFLICT (user_id, u, v) DO UPDATE SET kind = EXCLUDED.kind, created_at = now()`,
      [userId, laid.map((t) => t.u), laid.map((t) => t.v), laid.map((t) => t.kind)],
    );
  }
  const kinds = GARDEN_TILE_KEYS.filter((k) => before.stock[k] !== after.stock[k]);
  if (kinds.length > 0) {
    await db.query(
      `INSERT INTO garden_tile_stock (user_id, kind, count)
       SELECT $1::uuid, c.kind, c.count FROM unnest($2::text[], $3::int[]) AS c(kind, count)
       ON CONFLICT (user_id, kind) DO UPDATE SET count = EXCLUDED.count`,
      [userId, kinds, kinds.map((k) => after.stock[k])],
    );
    await db.query(`DELETE FROM garden_tile_stock WHERE user_id = $1 AND count = 0`, [userId]);
  }
}

/** Whether a request's ledger key was already spent, so the request is a retry that answers the garden as it is now. */
async function spent(db: Executor, key: string): Promise<boolean> {
  const seen = await db.query(`SELECT 1 FROM wallet_ledger WHERE idempotency_key = $1`, [key]);
  return (seen.rowCount ?? 0) > 0;
}

/** A garden loaded under its lock, and today as the learner counts it. */
interface Loaded {
  state: GardenState;
  /** when it was loaded, in milliseconds, which says how long the well still rests */
  now: number;
  /** the learner's own day (YYYY-MM-DD) */
  day: string;
  /** the time zone that day is counted in */
  zone: string;
  /** a child's profile */
  child: boolean;
  /** the request that fetched the well last */
  fetchId: string | null;
  /** things a new day brought ready to pick */
  gathered: string[];
  /** today has been counted: a lesson finished today has woken the garden */
  woke: boolean;
  /** drops of rain that greeted the learner back today */
  rain: number;
  /** this load counted the day, so what it gathered is news to tell */
  counted: boolean;
  /** the learning day it counted, while the first week still has days to count */
  days: number | null;
  /** what Hevalo asks for, the stones laid for him, and what the oven and the mill make and have ready */
  asking: GardenAskingKept;
  /** the animals that came, and the one this lesson brought; null while nobody has written them down */
  visitors: GardenVisitorKey[] | null;
  came: GardenVisitorKey | null;
  /** the postcards opened, the one waiting and when the last came */
  cards: GardenCardsKept;
  /** what the oven and the mill finished with the lesson that loaded it */
  made: GardenGood[];
}

/** The animals that came: those written down, else those its beauty had brought before they came for a reason. */
export const cameTo = (raw: unknown, s: GardenState, floor: GardenFloor): GardenVisitorKey[] =>
  raw === null
    ? visitorsByBeauty(gardenBeauty({ level: s.level, things: s.things.map((t) => ({ ...t, stage: stageOf(t) })), tiles: floor.tiles, tileStock: floor.stock }))
    : cameOf(raw);

/**
 * Loads the garden under its row lock, inside the caller's transaction, after the purse's locks. A finished lesson or
 * practice (`learned`) counts the learner's day once: the first of each of their own days gathers for every grown harvest
 * kind, has Hevalo ask for something more, and counts a learning day of the first week, whose fifth brings stones to lay
 * the first paths with. Every one of them finishes what the oven and the mill were making, brings the village's cart and
 * the animal that found what it likes. A visit counts no day, so the garden's gems come from learning and never from coming by; the
 * first visit after a week or more without fetching water brings a shower of rain instead, once for each time away. A
 * garden somehow without its well is given one, so water can always be had.
 */
async function load(db: Executor, userId: string, now: Date, learned = false): Promise<Loaded> {
  const g = await db.query<GardenRow & { timezone: string | null; child: boolean }>(
    `SELECT ${GARDEN_COLUMNS}, (SELECT timezone FROM users WHERE id = $1) AS timezone, EXISTS (SELECT 1 FROM users WHERE id = $1 AND kind = 'child') AS child
       FROM gardens WHERE user_id = $1 FOR UPDATE`,
    [userId],
  );
  const row = g.rows[0]!;
  const things = await db.query<ThingRow>(`SELECT ${THING_COLUMNS} FROM garden_things WHERE user_id = $1 ORDER BY seq`, [userId]);
  let state = stateOf(row, things.rows);
  if (!wellOf(state)) state = (await setDown(db, userId, state, 'well', 'start', [GARDEN_FIRST_WELL.u, GARDEN_FIRST_WELL.v]))?.state ?? state;
  const zone = row.timezone ?? 'UTC';
  const day = localDate(now, zone);
  const woke = row.tended_on !== null && day <= row.tended_on;
  const base = { now: now.getTime(), day, zone, child: row.child, fetchId: row.fetch_id, gathered: [], woke, counted: false, days: null, asking: askingOf(row.asking), made: [], visitors: row.visitors === null ? null : cameOf(row.visitors), came: null, cards: cardsOf(row.cards) };
  if (!learned) {
    const fetchedOn = row.fetched_at ? localDate(row.fetched_at, zone) : null;
    const away = fetchedOn !== null && dayDiff(fetchedOn, day) >= GARDEN_RAIN_AFTER_DAYS && (row.rain_on === null || row.rain_on < fetchedOn);
    const rain = away ? Math.min(GARDEN_RAIN, GARDEN_WATER_MOST - state.water) : 0;
    if (rain <= 0) return { ...base, state, rain: row.rain_on === day ? GARDEN_RAIN : 0 };
    const wet = { ...state, water: state.water + rain };
    await save(db, userId, state, wet);
    await db.query(`UPDATE gardens SET rain_on = $2::date WHERE user_id = $1`, [userId, day]);
    return { ...base, state: wet, rain };
  }
  const rain = row.rain_on === day ? GARDEN_RAIN : 0;
  const baked = finishMaking(base.asking);
  const made = baked.made;
  const finished = cartComes(baked.asking, state.things);
  const before = base.visitors ?? cameTo(row.visitors, state, await loadFloor(db, userId));
  const next = row.learned_days >= GARDEN_WEEK.visitors ? waitingVisitor({ things: state.things.map((t) => ({ ...t, stage: stageOf(t) })), asking: finished }, before) : null;
  const came = next?.ready ? next.kind : null;
  const visitors = came ? [...before, came] : before;
  if (woke) {
    if (finished !== base.asking || came) await keepAsking(db, userId, finished, visitors);
    return { ...base, state, rain, asking: finished, made, visitors, came };
  }
  const fresh = gardenNewDay(state);
  await save(db, userId, state, fresh.state);
  const asking = askMore(finished, fresh.state.things, visitors);
  // A day past the first week counts no further, and tells of nothing new.
  const counted = await db.query<{ days: number; rose: boolean }>(
    `WITH was AS (SELECT learned_days FROM gardens WHERE user_id = $1)
     UPDATE gardens SET tended_on = $2::date, learned_days = LEAST(gardens.learned_days + 1, $3), asking = $4::jsonb, visitors = $5::jsonb FROM was
     WHERE user_id = $1 RETURNING gardens.learned_days AS days, gardens.learned_days > was.learned_days AS rose`,
    [userId, day, GARDEN_WEEK_DAYS, JSON.stringify(asking), JSON.stringify(visitors)],
  );
  const { days, rose } = counted.rows[0]!;
  if (rose && days === GARDEN_WEEK.paths) {
    await db.query(
      `INSERT INTO garden_tile_stock (user_id, kind, count) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, kind) DO UPDATE SET count = garden_tile_stock.count + EXCLUDED.count`,
      [userId, FIRST_PATHS.kind, FIRST_PATHS.count],
    );
  }
  return { ...base, state: fresh.state, gathered: fresh.ready, woke: true, rain, counted: true, days: rose ? days : null, asking, made, visitors, came };
}

/** Keeps what Hevalo asks for and what the places make, and the animals that came when a lesson brought one; the caller holds the garden's row. */
async function keepAsking(db: Executor, userId: string, asking: GardenAskingKept, visitors: GardenVisitorKey[] | null = null): Promise<void> {
  await db.query(`UPDATE gardens SET asking = $2::jsonb, visitors = COALESCE($3::jsonb, visitors), updated_at = now() WHERE user_id = $1`, [
    userId,
    JSON.stringify(asking),
    visitors && JSON.stringify(visitors),
  ]);
}

/** Keeps the postcards; the caller holds the garden's row. */
async function keepCards(db: Executor, userId: string, cards: GardenCardsKept): Promise<void> {
  await db.query(`UPDATE gardens SET cards = $2::jsonb WHERE user_id = $1`, [userId, JSON.stringify(cards)]);
}

/**
 * Writes back what changed between two states of one garden. Moves clear their squares first, so no write meets the
 * one-thing-a-square index half done.
 */
export async function save(db: Executor, userId: string, before: GardenState, after: GardenState): Promise<void> {
  await db.query(`UPDATE gardens SET level = $2, water = $3, poured = $4, updated_at = now() WHERE user_id = $1`, [userId, after.level, after.water, after.poured]);
  const was = new Map(before.things.map((t) => [t.id, t]));
  const gone = before.things.filter((t) => !after.things.some((a) => a.id === t.id)).map((t) => t.id);
  if (gone.length > 0) await db.query(`DELETE FROM garden_things WHERE user_id = $1 AND id = ANY($2::uuid[])`, [userId, gone]);
  const changed = after.things.filter((t) => {
    const b = was.get(t.id);
    return b && (b.u !== t.u || b.v !== t.v || b.growth !== t.growth || b.harvests !== t.harvests || b.held !== t.held || b.level !== t.level || b.worn !== t.worn);
  });
  const moved = changed.filter((t) => was.get(t.id)!.u !== t.u || was.get(t.id)!.v !== t.v).map((t) => t.id);
  if (moved.length > 0) await db.query(`UPDATE garden_things SET u = NULL, v = NULL WHERE user_id = $1 AND id = ANY($2::uuid[])`, [userId, moved]);
  if (changed.length > 0) {
    await db.query(
      `UPDATE garden_things g SET u = c.u, v = c.v, growth = c.growth, harvests = c.harvests, held = c.held, level = c.level, worn = c.worn
         FROM unnest($2::uuid[], $3::smallint[], $4::smallint[], $5::int[], $6::int[], $7::int[], $8::smallint[], $9::smallint[]) AS c(id, u, v, growth, harvests, held, level, worn)
        WHERE g.user_id = $1 AND g.id = c.id`,
      [
        userId,
        changed.map((t) => t.id),
        changed.map((t) => t.u),
        changed.map((t) => t.v),
        changed.map((t) => t.growth),
        changed.map((t) => t.harvests),
        changed.map((t) => t.held),
        changed.map((t) => t.level),
        changed.map((t) => t.worn),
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
  const square = landingFor(s, want, kind);
  const res = await db.query<{ id: string }>(
    `INSERT INTO garden_things (user_id, kind, u, v, source) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, kind) WHERE source = 'keepsake' DO NOTHING
     RETURNING id`,
    [userId, kind, square?.[0] ?? null, square?.[1] ?? null, source],
  );
  const id = res.rows[0]?.id;
  if (!id) return null;
  const thing: GardenThing = { id, kind, u: square?.[0] ?? null, v: square?.[1] ?? null, growth: 0, harvests: 0, held: 0, level: 1, worn: null };
  return { id, state: { ...s, things: [...s.things, thing] } };
}

/**
 * Sets down the keepsakes the learner has come to and does not hold: seven and thirty days learned, with breaks or without,
 * a hundred drops poured, a league promotion, the whole lesson road finished, a lesson during Newroz (`newroz`, which
 * only a finished lesson tells), the village's carts unpacked (`carts`), and what they built with a circle. Asked whenever the garden is opened or watered, so
 * a keepsake earned elsewhere arrives the next time the learner is here. The road is only asked about while its trophy
 * is still to come, since it is the dearest of these to work out.
 */
async function bringKeepsakes(
  db: Executor,
  userId: string,
  s: GardenState,
  { newroz = false, carts }: { newroz?: boolean; carts: number },
): Promise<{ state: GardenState; arrived: string[]; kinds: KeepsakeKey[]; days: number }> {
  const facts = await askOften<{ days: number | null; promoted: boolean; built: string[] }>(
    db,
    `SELECT (SELECT days_learned FROM user_streaks WHERE user_id = $1) AS days,
            EXISTS (SELECT 1 FROM league_weeks WHERE user_id = $1 AND outcome = 'promoted') AS promoted,
            ${builtKindsSql('$1')} AS built`,
    [userId],
  );
  const days = facts.rows[0]?.days ?? 0;
  const held = await db.query<{ kind: string }>(`SELECT kind FROM garden_things WHERE user_id = $1 AND source = 'keepsake'`, [userId]);
  const holds = new Set(held.rows.map((r) => r.kind).filter(isGardenKey));
  const due = keepsakesDue(holds, {
    days,
    poured: s.poured,
    promoted: facts.rows[0]?.promoted ?? false,
    road: !holds.has('appleCup') && (await roadDone(db, userId)),
    newroz,
    carts,
    built: new Set(facts.rows[0]?.built ?? []),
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
  return { state, arrived, kinds, days };
}

/**
 * A completed lesson or practice session, inside the completion's transaction: the day's first counts the learner's
 * day, which gathers for the garden, what the oven and the mill were making is ready, the animal that found what it likes
 * comes, keepsakes earned do too, and every eighth learning day the pigeon brings a postcard. It brings no water; the well does. A learner's first
 * lesson makes their garden. A child's profile has no chests, no daily claim and no league, so its lessons pay gems
 * themselves: the first chest's with the garden, under the same key, so nobody is given them twice, and a few for each of
 * the day's first `CHILD_LESSONS_A_DAY`. `refId` is the finished session, which pays once.
 */
export async function gardenLearned(db: pg.PoolClient, wallet: WalletService, userId: string, refId: string, now: Date = new Date()): Promise<GardenLesson> {
  await lockPurse(db, userId);
  const made = await ensureGarden(db, userId);
  const day = await load(db, userId, now, true);
  const gewher = day.child ? (made ? await welcomeChild(db, wallet, userId) : 0) + (await payChildLesson(db, wallet, userId, refId, day.zone)) : 0;
  const kept = await bringKeepsakes(db, userId, day.state, { newroz: newrozOn(day.day) !== null, carts: cartsDone(day.asking.cart) });
  const cards = bringPostcard(day.cards, kept.days, day.day);
  if (cards) await keepCards(db, userId, cards);
  return {
    woke: day.counted,
    keepsakes: kept.kinds,
    ...(day.days !== null ? { days: day.days } : {}),
    ...(gewher > 0 ? { gewher } : {}),
    ...(day.made.length > 0 ? { made: day.made } : {}),
    ...(day.came ? { came: day.came } : {}),
    ...(cards?.waiting ? { card: cards.waiting } : {}),
  };
}

/** The first chest's gems for a child's profile, with its garden. */
async function welcomeChild(db: pg.PoolClient, wallet: WalletService, userId: string): Promise<number> {
  const paid = await earnGewherWithin(db, wallet, { userId, amount: FIRST_CHEST_GEWHER, source: 'first_chest', idempotencyKey: firstGewherKey(userId) });
  return paid.granted;
}

/** What a finished lesson pays a child's profile, on the first few of its day. */
async function payChildLesson(db: pg.PoolClient, wallet: WalletService, userId: string, refId: string, zone: string): Promise<number> {
  const paid = await earnGewherWithin(db, wallet, {
    userId,
    amount: CHILD_LESSON_GEWHER,
    source: 'lesson',
    refId,
    idempotencyKey: `gewher-lesson:${userId}:${refId}`,
    perDay: { most: CHILD_LESSONS_A_DAY, zone },
  });
  return paid.granted;
}

/** The look a garden shows, and the looks its learner owns, the default first and the rest in the catalogue's order. */
export async function looksOf(db: Executor, userId: string, shown: string): Promise<{ theme: GardenThemeKey; themes: GardenThemeKey[] }> {
  const owned = await db.query<{ theme: string }>(`SELECT theme FROM garden_themes WHERE user_id = $1`, [userId]);
  const mine = new Set(owned.rows.map((r) => r.theme));
  const themes = GARDEN_THEMES.filter((k) => k === 'default' || mine.has(k));
  return { theme: isGardenTheme(shown) && themes.includes(shown) ? shown : 'default', themes };
}

/** How many unread visits the garden lists at most; the rest wait until these are read. */
const VISIT_NOTES_MOST = 20;

/** Friends' words and waterings the owner has not read yet, newest first, from friends they still have. */
async function visitNotes(db: Executor, userId: string, seen: Date | null, publicUrl: PublicUrl): Promise<GardenVisitNote[]> {
  const rows = await askOften<{
    id: string;
    username: string;
    name: string;
    photo: string | null;
    avatar: string | null;
    reaction: string | null;
    watered: boolean;
    at: Date;
  }>(
    db,
    `SELECT u.id, u.username::text AS username, COALESCE(u.display_name, u.username::text) AS name,
            u.profile_photo_key AS photo, u.selected_avatar_key AS avatar, gv.reaction, gv.watered, gv.at
       FROM garden_visits gv JOIN users u ON u.id = gv.visitor_id
      WHERE gv.owner_id = $1 AND gv.at > $2 AND (gv.seen_at IS NULL OR gv.at > gv.seen_at)
        AND u.deleted_at IS NULL AND ${availableSql('u')} AND ${areFriendsSql('gv.visitor_id', '$1')}
      ORDER BY gv.at DESC LIMIT ${VISIT_NOTES_MOST}`,
    [userId, seen ?? new Date(0)],
  );
  return rows.rows.map((r) => ({
    id: r.id,
    username: r.username,
    name: r.name,
    avatarUrl: resolveAvatarUrl(r.photo, r.avatar, publicUrl),
    reaction: isGardenReaction(r.reaction) ? r.reaction : null,
    watered: r.watered,
    at: r.at.toISOString(),
  }));
}

/**
 * Refuses Zêr spent from a child's profile, which neither earns nor spends it (403 CHILD_PROFILE), and by a teen whose
 * parent switched purchases off (403 PARENTAL_BLOCKED). Gems are only ever earned, so paying in them is not asked.
 */
async function mayPayZer(db: Executor, userId: string): Promise<void> {
  const who = await db.query<{ child: boolean }>(`SELECT kind = 'child' AS child FROM users WHERE id = $1`, [userId]);
  if (who.rows[0]?.child !== false) throw new AppError('CHILD_PROFILE', 403, 'this part of Hevalo is not for child profiles');
  await assertParentalAllowed(db, userId, 'purchases');
}

/** How long a count of the festival's gardens stands before it is counted again. */
const FESTIVAL_COUNT_MS = 5 * 60_000;

export class GardenService {
  /** The last count of gardens tended this Newroz, which every garden view shares for a few minutes. */
  private festivalCount: { year: number; at: number; gardens: number } | null = null;

  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
    private readonly publicUrl: PublicUrl = () => null,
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
      const made = await ensureGarden(client, userId);
      const at = await load(client, userId, now);
      if (made && at.child) await welcomeChild(client, this.wallet, userId);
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

  /** Newroz on the learner's day with the gardens tended since it began, or null on any other day. */
  private async festival(db: Executor, day: string): Promise<GardenFestival | null> {
    const on = newrozOn(day);
    if (!on) return null;
    const last = this.festivalCount;
    let gardens = last?.year === on.year && Date.now() - last.at < FESTIVAL_COUNT_MS ? last.gardens : null;
    if (gardens === null) {
      const c = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gardens WHERE tended_on >= $1::date`, [newrozStart(on.year)]);
      gardens = c.rows[0]!.n;
      this.festivalCount = { year: on.year, at: Date.now(), gardens };
    }
    return { key: 'newroz', year: on.year, stage: on.stage, gardens };
  }

  private async view(db: Executor, userId: string, s: GardenState, at: Loaded): Promise<MyGarden> {
    const [purse, who] = await Promise.all([
      db.query<{ currency: string; balance: number }>(`SELECT currency, balance FROM wallet_balances WHERE user_id = $1 AND currency IN ('zer', 'gewher')`, [userId]),
      db.query<{ child: boolean }>(`SELECT kind = 'child' AS child FROM users WHERE id = $1`, [userId]),
    ]);
    const floor = await loadFloor(db, userId);
    const g = await db.query<{ theme: string; learned_days: number; gift: boolean; seen: Date | null }>(
      `SELECT theme, learned_days, (gift_at IS NULL AND learned_days >= $2) AS gift, seen_visits_at AS seen FROM gardens WHERE user_id = $1`,
      [userId, GARDEN_WEEK.gift],
    );
    const row = g.rows[0]!;
    const looks = await looksOf(db, userId, row.theme);
    const held = (c: string): number => purse.rows.find((r) => r.currency === c)?.balance ?? 0;
    const well = wellOf(s);
    const readyIn = wellReadyIn(s, at.now);
    const cropsPay = (await gewherPaidToday(db, userId, 'crop', at.zone)) < TREE_GEM_CROPS_A_DAY;
    return {
      level: s.level,
      water: s.water,
      poured: s.poured,
      things: s.things.map((t) => thingView(s, t, at.now, cropsPay)),
      well: well ? { id: well.id, drops: wellAt(well.level).drops, rest: wellAt(well.level).rest, readyIn } : null,
      next: nextLevel(s),
      gewher: held('gewher'),
      zer: held('zer'),
      zerBuys: who.rows[0]?.child === false,
      tiles: floor.tiles,
      tileStock: floor.stock,
      woke: at.woke,
      rain: at.rain,
      theme: looks.theme,
      themes: looks.themes,
      days: row.learned_days,
      gift: row.gift,
      visits: await visitNotes(db, userId, row.seen, this.publicUrl),
      today: at.day,
      festival: await this.festival(db, at.day),
      builtWith: s.things.some((t) => isCircleWork(t.kind)) ? await builtWith(db, userId) : {},
      asking: askingShown(at.asking),
      visitors: at.visitors ?? cameTo(null, s, floor),
      cards: cardsShown(at.cards),
    };
  }

  /** The garden, made on first sight, with any keepsake that has arrived since it was last opened. */
  async mine(userId: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      const kept = await bringKeepsakes(db, userId, s, { carts: cartsDone(at.asking.cart) });
      return { ...NOTHING, arrived: kept.arrived, garden: await this.view(db, userId, kept.state, at) };
    });
  }

  /**
   * Pours held water, `count` drops or all there are, over everything that drinks, or onto the one thing `id` names.
   * 409 GARDEN_NO_WATER when nothing could be poured: no water, or nothing growing.
   */
  async water(userId: string, count: number, id?: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      if (id !== undefined && !s.things.some((t) => t.id === id)) throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      if (s.water <= 0) throw new AppError('GARDEN_NO_WATER', 409, 'there is no water to pour: the well gives some');
      const pour = pourGarden(s, count, id);
      if (pour.poured === 0) throw new AppError('GARDEN_NO_WATER', 409, 'nothing here is thirsty now');
      await save(db, userId, s, pour.state);
      // The keepsake for water poured comes with the drops that reach it, and is asked about on no other pour.
      const reached = pouredKeepsake(s.poured) !== pouredKeepsake(pour.state.poured);
      const kept = reached ? await bringKeepsakes(db, userId, pour.state, { carts: cartsDone(at.asking.cart) }) : { state: pour.state, arrived: [] };
      return { ...NOTHING, grew: pour.grew, ready: pour.ready, poured: pour.poured, arrived: kept.arrived, garden: await this.view(db, userId, kept.state, at) };
    });
  }

  /**
   * Fetches the well's water into the garden's store, as much as it has room for, and sets the well resting. `requestId`
   * makes a fetch tried again after a lost answer fetch once. 409 GARDEN_NO_WELL, GARDEN_WATER_FULL or GARDEN_WELL_RESTING.
   */
  async fetch(userId: string, requestId: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      if (at.fetchId === requestId) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      const got = fetchWater(s, at.now);
      if (got === 'nowell') throw new AppError('GARDEN_NO_WELL', 409, 'this garden has no well');
      if (got === 'full') throw new AppError('GARDEN_WATER_FULL', 409, 'the garden holds all the water it can: pour some first');
      if (got === 'resting') throw new AppError('GARDEN_WELL_RESTING', 409, 'the well is still filling');
      await save(db, userId, s, got.state);
      await db.query(`UPDATE gardens SET fetched_at = $2, fetch_id = $3 WHERE user_id = $1`, [userId, new Date(at.now), requestId]);
      return { ...NOTHING, water: got.drops, garden: await this.view(db, userId, got.state, at) };
    });
  }

  /**
   * Picks what stands ready, the one thing `id` names or everything when it is left out: the gems a harvest kind has
   * gathered, paid to everyone, and a tree's crop, which pays everyone its gems on `TREE_GEM_CROPS_A_DAY` crops a day, a
   * member Zêr on `TREE_ZER_CROPS_A_DAY`, and may put a gift in the bag. Picking empties the things in the same
   * transaction as the payment, so a retried request finds nothing to pick. Gathered gems are paid once a source, under a
   * new key for every pick, since a fruit tree counts only its crops; a crop's keys are by thing and crop.
   * 404 GARDEN_NOT_FOUND, 409 GARDEN_NOT_READY.
   */
  async harvest(userId: string, id?: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, true, now, async (db, s, at) => {
      if (id !== undefined && !s.things.some((t) => t.id === id)) throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      const one = id === undefined ? null : harvestThing(s, id);
      const every = id === undefined ? harvestEvery(s) : { state: one?.state ?? s, picks: one ? [{ id, gewher: one.gewher, tree: one.tree, crop: one.crop }] : [] };
      if (every.picks.length === 0) throw new AppError('GARDEN_NOT_READY', 409, 'there is nothing to pick here yet');
      await save(db, userId, s, every.state);
      const after = new Map(every.state.things.map((t) => [t.id, t]));
      const picked: GardenPicked[] = every.picks.map((p) => ({ id: p.id, gewher: 0, zer: 0, gift: null }));
      // Gathered gems, one payment for the beds and one for the hives; what the day's cap leaves goes to the first picked.
      for (const source of ['harvest', 'honey'] as const) {
        const its = every.picks.filter((p) => p.gewher > 0 && (after.get(p.id)!.kind === 'beehive') === (source === 'honey'));
        if (its.length === 0) continue;
        const gems = await earnGewherWithin(db, this.wallet, {
          userId,
          amount: its.reduce((sum, p) => sum + p.gewher, 0),
          source,
          refId: its[0]!.id,
          idempotencyKey: `garden-pick:${its[0]!.id}:${randomUUID()}`,
        });
        let left = gems.granted;
        for (const p of its) {
          const paid = Math.min(p.gewher, left);
          picked.find((x) => x.id === p.id)!.gewher += paid;
          left -= paid;
        }
      }
      let cropLater = false;
      for (const p of every.picks) {
        if (!p.tree) continue;
        const its = picked.find((x) => x.id === p.id)!;
        const round = String(after.get(p.id)!.harvests);
        const paid = await earnWithin(db, this.wallet, {
          userId,
          amount: TREE_HARVEST_ZER,
          reason: TREE_HARVEST_REASON,
          refId: p.id,
          idempotencyKey: `garden-tree:${p.id}:${round}`,
          perDay: TREE_ZER_CROPS_A_DAY,
          now,
        });
        its.zer = paid.granted;
        const bag = await grantBagGiftWithin(db, { userId, source: 'harvest', ref: `${p.id}:${round}` });
        its.gift = bag ? { sku: bag.sku, name: bag.name } : null;
        if (p.crop <= 0) continue;
        const crop = await earnGewherWithin(db, this.wallet, {
          userId,
          amount: p.crop,
          source: 'crop',
          refId: p.id,
          idempotencyKey: `garden-crop:${p.id}:${round}`,
          perDay: { most: TREE_GEM_CROPS_A_DAY, zone: at.zone },
        });
        its.gewher += crop.granted;
        cropLater ||= crop.cappedBy === 'daily_count';
      }
      const total = (key: 'gewher' | 'zer'): number => picked.reduce((sum, p) => sum + p[key], 0);
      const bagGift = picked.find((p) => p.gift)?.gift ?? null;
      return { ...NOTHING, gewher: total('gewher'), zer: total('zer'), picked, bagGift, cropLater, garden: await this.view(db, userId, every.state, at) };
    });
  }

  /**
   * Buys a kind and sets it down on `at` when that square is open and free, else on the first free square, else in the
   * shed. Gems for nearly everything, and a decoration for its Zêr instead when `pay` asks; the rare trees are Zêr
   * alone. A child's profile pays nothing in Zêr; a keepsake is never sold, nor a Newroz piece before the first Newroz on
   * the learner's own day, and a garden has no more of a kind than
   * `GARDEN_MOST` allows. `requestId` makes a retried purchase buy once. 404 GARDEN_KIND_NOT_FOUND, 409 GARDEN_NOT_SOLD,
   * GARDEN_GEMS_ONLY or GARDEN_ENOUGH, 403 CHILD_PROFILE, 402 INSUFFICIENT_FUNDS.
   */
  async buy(userId: string, key: string, at?: readonly [number, number] | null, requestId?: string, pay: GardenPay = 'gewher'): Promise<GardenChange> {
    if (!isGardenKey(key)) throw new AppError('GARDEN_KIND_NOT_FOUND', 404, 'no such thing to plant');
    const kind = GARDEN_KINDS[key];
    if (kind.currency === null) throw new AppError('GARDEN_NOT_SOLD', 409, 'a keepsake is earned, never bought');
    // anything that gathers gems is gems alone, so Zêr never turns into gems
    const zerInstead = pay === 'zer' && kind.currency === 'gewher' ? zerPriceOf(key) : null;
    if (pay === 'zer' && kind.currency === 'gewher' && zerInstead === null) throw new AppError('GARDEN_GEMS_ONLY', 409, 'this is sold for gems alone');
    const currency = zerInstead !== null ? 'zer' : kind.currency;
    const amount = zerInstead ?? kind.price;
    return this.change(userId, currency === 'zer', new Date(), async (db, s, day) => {
      if (currency === 'zer') await mayPayZer(db, userId);
      if (!soldOn(key, day.day)) throw new AppError('GARDEN_NOT_SOLD', 409, 'this comes to the stall with the first Newroz');
      const once = requestId ? `garden-buy:${userId}:${requestId}` : undefined;
      // a retry of a purchase that went through answers the garden, even now that the kind is at its most
      if (once && (await spent(db, once))) return { ...NOTHING, garden: await this.view(db, userId, s, day) };
      if (!roomFor(s, key)) throw new AppError('GARDEN_ENOUGH', 409, 'this garden has as many of these as it may');
      const paid = await this.wallet.debitWithin(db, {
        userId,
        currency,
        amount,
        reason: GARDEN_BUY_REASON,
        refId: key,
        idempotencyKey: once,
      });
      if (paid.duplicate) return { ...NOTHING, garden: await this.view(db, userId, s, day) };
      const set = await setDown(db, userId, s, key, 'bought', at);
      return { ...NOTHING, placed: set?.id ?? null, garden: await this.view(db, userId, set?.state ?? s, day) };
    });
  }

  /** Moves a thing to a free open square, or to the shed with null, which the well never goes to. 404, 409 GARDEN_CLOSED, GARDEN_TAKEN or GARDEN_WELL_STAYS. */
  async move(userId: string, id: string, to: readonly [number, number] | null): Promise<GardenChange> {
    return this.change(userId, false, new Date(), async (db, s, at) => {
      const moved = moveThing(s, id, to);
      if (moved === 'missing') throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      if (moved === 'closed') throw new AppError('GARDEN_CLOSED', 409, 'that land is not open yet');
      if (moved === 'taken') throw new AppError('GARDEN_TAKEN', 409, 'something already stands there');
      if (moved === 'stays') throw new AppError('GARDEN_WELL_STAYS', 409, 'the well stays in the garden');
      await save(db, userId, s, moved);
      return { ...NOTHING, garden: await this.view(db, userId, moved, at) };
    });
  }

  /**
   * Makes a grown thing, a well or a bench finer by one look for its gems, standing or in the shed, which a child's profile may do too.
   * `requestId` makes a retried raise pay once: a retry answers the garden as it is now. 404 GARDEN_NOT_FOUND, 409
   * GARDEN_KEEPSAKE, GARDEN_GROWING or GARDEN_AT_TOP, 402 INSUFFICIENT_FUNDS.
   */
  async raise(userId: string, id: string, requestId: string): Promise<GardenChange> {
    const key = `garden-raise:${userId}:${requestId}`;
    return this.change(userId, false, new Date(), async (db, s, at) => {
      if (await spent(db, key)) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      const raised = raiseThing(s, id);
      if (raised === 'missing') throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      if (raised === 'keepsake') throw new AppError('GARDEN_KEEPSAKE', 409, 'a keepsake is kept as it was earned and has no finer look');
      if (raised === 'growing') throw new AppError('GARDEN_GROWING', 409, 'it can be made finer once it has grown');
      if (raised === 'top') throw new AppError('GARDEN_AT_TOP', 409, 'it has its finest look');
      const paid = await this.wallet.debitWithin(db, {
        userId,
        currency: 'gewher',
        amount: raised.gewher,
        reason: GARDEN_RAISE_REASON,
        refId: `${id}:${raised.level}`,
        idempotencyKey: key,
      });
      if (paid.duplicate) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      await save(db, userId, s, raised.state);
      return { ...NOTHING, garden: await this.view(db, userId, raised.state, at) };
    });
  }

  /** Shows a thing in a look it has reached, standing or in the shed, for nothing. 404 GARDEN_NOT_FOUND, 409 GARDEN_LOOK_NOT_REACHED. */
  async wear(userId: string, id: string, level: number): Promise<GardenChange> {
    return this.change(userId, false, new Date(), async (db, s, at) => {
      const worn = wearLook(s, id, level);
      if (worn === 'missing') throw new AppError('GARDEN_NOT_FOUND', 404, 'nothing like that grows in this garden');
      if (worn === 'unreached') throw new AppError('GARDEN_LOOK_NOT_REACHED', 409, 'it has not reached that look yet');
      await save(db, userId, s, worn);
      return { ...NOTHING, garden: await this.view(db, userId, worn, at) };
    });
  }

  /**
   * Takes up and lays tiles on open squares, which a child's profile may do too: a tile taken up, or laid over, goes to
   * the stock, and one laid comes from the stock or is bought for gems. `requestId` makes a retried change pay once: a
   * retry of a paid change answers the garden as it is now. 400 GARDEN_TILE_UNKNOWN, 409 GARDEN_CLOSED,
   * GARDEN_TILE_TWICE or GARDEN_TILE_MANY, 402 INSUFFICIENT_FUNDS.
   */
  async tiles(userId: string, change: TileChangeAsked, requestId: string, pay: GardenPay = 'gewher'): Promise<GardenChange> {
    const key = `garden-tiles:${userId}:${requestId}`;
    return this.change(userId, pay === 'zer', new Date(), async (db, s, at) => {
      if (await spent(db, key)) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      const floor = await loadFloor(db, userId);
      // the kinds are as the request named them: the shared rules refuse one they do not know
      const done = changeFloor(floor, s.level, change as GardenTileChange);
      if (done === 'unknown') throw new AppError('GARDEN_TILE_UNKNOWN', 400, 'no such tile');
      if (done === 'closed') throw new AppError('GARDEN_CLOSED', 409, 'that land is not open yet');
      if (done === 'twice') throw new AppError('GARDEN_TILE_TWICE', 409, 'each square can be named once in a change');
      if (done === 'many') throw new AppError('GARDEN_TILE_MANY', 409, 'that is too many squares for one change');
      if (done.gewher > 0) {
        // tiles are a decoration, so a change may be paid in Zêr instead: `zerForGems` of its gems
        if (pay === 'zer') await mayPayZer(db, userId);
        const paid = await this.wallet.debitWithin(db, {
          userId,
          currency: pay,
          amount: pay === 'zer' ? zerForGems(done.gewher) : done.gewher,
          reason: GARDEN_TILES_REASON,
          refId: Object.entries(done.bought).map(([kind, n]) => `${kind}:${n}`).join(','),
          idempotencyKey: key,
        });
        if (paid.duplicate) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      }
      await saveFloor(db, userId, floor, done.floor);
      return { ...NOTHING, garden: await this.view(db, userId, s, at) };
    });
  }

  /**
   * Opens the next ring of land, for its gems, once enough drops have been poured into the garden. 409 GARDEN_ALL_OPEN,
   * 409 GARDEN_LAND_LOCKED, 402 INSUFFICIENT_FUNDS.
   */
  async open(userId: string): Promise<GardenChange> {
    return this.change(userId, false, new Date(), async (db, s, at) => {
      const step = nextLevel(s);
      if (!step) throw new AppError('GARDEN_ALL_OPEN', 409, 'the whole hill is open');
      if (s.poured < step.poured) throw new AppError('GARDEN_LAND_LOCKED', 409, 'more water poured opens this land');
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
      return { ...NOTHING, garden: await this.view(db, userId, opened, at) };
    });
  }

  /**
   * Buys a look and shows it at once, for its gems or, from an adult, its Zêr. A look already owned is put on and costs
   * nothing; the default is every garden's. `requestId` makes a retried purchase pay once. 404 GARDEN_THEME_NOT_FOUND,
   * 409 GARDEN_THEME_FREE, 403 CHILD_PROFILE, 402 INSUFFICIENT_FUNDS.
   */
  async buyTheme(userId: string, key: string, requestId: string, pay: GardenPay = 'gewher'): Promise<GardenChange> {
    if (!isGardenTheme(key)) throw new AppError('GARDEN_THEME_NOT_FOUND', 404, 'no such look');
    if (key === 'default') throw new AppError('GARDEN_THEME_FREE', 409, 'every garden has this look');
    const once = `garden-theme:${userId}:${requestId}`;
    return this.change(userId, pay === 'zer', new Date(), async (db, s, at) => {
      if (pay === 'zer') await mayPayZer(db, userId);
      if (await spent(db, once)) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      const owned = await db.query(`SELECT 1 FROM garden_themes WHERE user_id = $1 AND theme = $2`, [userId, key]);
      if ((owned.rowCount ?? 0) === 0) {
        const paid = await this.wallet.debitWithin(db, {
          userId,
          currency: pay,
          amount: pay === 'zer' ? themeZerPrice(key)! : GARDEN_THEME_KINDS[key].gewher,
          reason: GARDEN_THEME_REASON,
          refId: key,
          idempotencyKey: once,
        });
        if (paid.duplicate) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
        await db.query(`INSERT INTO garden_themes (user_id, theme) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, key]);
      }
      await db.query(`UPDATE gardens SET theme = $2 WHERE user_id = $1`, [userId, key]);
      return { ...NOTHING, garden: await this.view(db, userId, s, at) };
    });
  }

  /** Shows a look the learner owns, or the default. 404 GARDEN_THEME_NOT_FOUND, 409 GARDEN_THEME_NOT_OWNED. */
  async useTheme(userId: string, key: string): Promise<GardenChange> {
    if (!isGardenTheme(key)) throw new AppError('GARDEN_THEME_NOT_FOUND', 404, 'no such look');
    return this.change(userId, false, new Date(), async (db, s, at) => {
      if (key !== 'default') {
        const owned = await db.query(`SELECT 1 FROM garden_themes WHERE user_id = $1 AND theme = $2`, [userId, key]);
        if ((owned.rowCount ?? 0) === 0) throw new AppError('GARDEN_THEME_NOT_OWNED', 409, 'this look has not been bought');
      }
      await db.query(`UPDATE gardens SET theme = $2 WHERE user_id = $1`, [userId, key]);
      return { ...NOTHING, garden: await this.view(db, userId, s, at) };
    });
  }

  /**
   * Hands Hevalo one of the things ask `n` wants: a plant that is grown, which stays in the garden, or something the oven
   * or the mill made, which is used up. The last of them answers the ask, pays its gems and lays a stone. An ask already
   * given this, or answered altogether, is a request tried again and answers the garden as it is.
   * 404 GARDEN_ASK_NOT_FOUND, 409 GARDEN_NOT_READY.
   */
  async give(userId: string, n: number, want: string, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      const ask = at.asking.waiting.find((a) => a.n === n);
      if (isGardenWant(want) && (ask ? ask.given.includes(want) : n <= at.asking.asked)) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      const got = isGardenWant(want) ? giveWant(at.asking, s.things, n, want) : 'missing';
      if (got === 'missing' || !isGardenWant(want)) throw new AppError('GARDEN_ASK_NOT_FOUND', 404, 'he does not ask for this');
      if (got === 'unready') throw new AppError('GARDEN_NOT_READY', 409, 'this is not ready to hand over yet');
      await keepAsking(db, userId, got.asking);
      const paid = got.done
        ? await earnGewherWithin(db, this.wallet, { userId, amount: got.gewher, source: 'ask', refId: String(n), idempotencyKey: `garden-ask:${userId}:${n}` })
        : { granted: 0 };
      const { done, build, stands } = got;
      return { ...NOTHING, gewher: paid.granted, gave: { ask: n, want, done, build, stands }, garden: await this.view(db, userId, s, { ...at, asking: got.asking }) };
    });
  }

  /** Has Hevalo ask for something else in place of what ask `n` still wants, free and as often as liked. 404 GARDEN_ASK_NOT_FOUND, 409 GARDEN_NOTHING_ELSE. */
  async swap(userId: string, n: number, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      const asking = swapAsk(at.asking, s.things, n);
      if (asking === 'missing') throw new AppError('GARDEN_ASK_NOT_FOUND', 404, 'he does not ask for this');
      if (asking === 'only') throw new AppError('GARDEN_NOTHING_ELSE', 409, 'the garden has nothing else he could ask for');
      await keepAsking(db, userId, asking);
      return { ...NOTHING, garden: await this.view(db, userId, s, { ...at, asking }) };
    });
  }

  /**
   * Lights the oven or lets the water onto the mill; what it makes is ready with the next finished lesson. One already at
   * work is a request tried again and answers the garden as it is. 409 GARDEN_NOT_BUILT or GARDEN_SHELF_FULL.
   */
  async make(userId: string, build: GardenBuild, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      const started = startMaking(at.asking, build);
      if (started === 'busy') return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      if (started === 'unbuilt') throw new AppError('GARDEN_NOT_BUILT', 409, 'this is not built yet');
      if (started === 'full') throw new AppError('GARDEN_SHELF_FULL', 409, 'there is as much of this as can be kept');
      await keepAsking(db, userId, started.asking);
      return { ...NOTHING, garden: await this.view(db, userId, s, { ...at, asking: started.asking }) };
    });
  }

  /**
   * Loads the village's cart `n` with everything the garden has for it: plants, which stay, and what the oven or the mill
   * made, which is used up. Full, it drives off until the next finished lesson. One that has left already is a request
   * tried again and answers the garden as it is. 404 GARDEN_CART_NOT_HERE, 409 GARDEN_NOT_READY.
   */
  async loadCart(userId: string, n: number, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      const asking = loadCart(at.asking, s.things, n);
      if (asking === 'missing' && n <= (at.asking.cart?.n ?? 0)) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      if (asking === 'missing') throw new AppError('GARDEN_CART_NOT_HERE', 404, 'the cart is not here');
      if (asking === 'unready') throw new AppError('GARDEN_NOT_READY', 409, 'there is nothing to load yet');
      await keepAsking(db, userId, asking);
      return { ...NOTHING, garden: await this.view(db, userId, s, { ...at, asking }) };
    });
  }

  /**
   * Unpacks what the village's cart `n` brought back: its gems, and the keepsake when it completes the count. It then asks
   * for the next things. One unpacked before is a request tried again and answers the garden as it is.
   * 404 GARDEN_CART_NOT_HERE.
   */
  async unpackCart(userId: string, n: number, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      const got = unpackCart(at.asking, s.things, n);
      if (got === 'missing' && n <= cartsDone(at.asking.cart)) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      if (got === 'missing') throw new AppError('GARDEN_CART_NOT_HERE', 404, 'the cart has not brought anything');
      await keepAsking(db, userId, got.asking);
      const paid = await earnGewherWithin(db, this.wallet, { userId, amount: got.gewher, source: 'cart', refId: String(n), idempotencyKey: `garden-cart:${userId}:${n}` });
      const kept = cartBrings({ n }).keepsake ? await bringKeepsakes(db, userId, s, { carts: cartsDone(got.asking.cart) }) : { state: s, arrived: [] };
      return { ...NOTHING, gewher: paid.granted, arrived: kept.arrived, garden: await this.view(db, userId, kept.state, { ...at, asking: got.asking }) };
    });
  }

  /**
   * Plants the gift flower the first lesson brings, the one of three the learner chose, on `want` when that square is
   * open and free; it comes once. 400 GARDEN_GIFT_UNKNOWN, 409 GARDEN_NO_GIFT.
   */
  async gift(userId: string, kind: string, want?: readonly [number, number] | null): Promise<GardenChange> {
    if (!isGiftFlower(kind)) throw new AppError('GARDEN_GIFT_UNKNOWN', 400, 'the gift is one of three flowers');
    return this.change(userId, false, new Date(), async (db, s, at) => {
      const open = await db.query(`UPDATE gardens SET gift_at = now() WHERE user_id = $1 AND gift_at IS NULL AND learned_days >= $2`, [userId, GARDEN_WEEK.gift]);
      if ((open.rowCount ?? 0) === 0) throw new AppError('GARDEN_NO_GIFT', 409, 'no gift flower waits now');
      const set = await setDown(db, userId, s, kind, 'gift', want);
      return { ...NOTHING, placed: set?.id ?? null, garden: await this.view(db, userId, set?.state ?? s, at) };
    });
  }

  /** Opens the postcard waiting, which keeps it in the album with the learner's day; opened again, it changes nothing. 409 GARDEN_NO_CARD. */
  async openCard(userId: string, card: GardenPostcard, now: Date = new Date()): Promise<GardenChange> {
    return this.change(userId, false, now, async (db, s, at) => {
      if (at.cards.kept.some((k) => k.card === card)) return { ...NOTHING, garden: await this.view(db, userId, s, at) };
      const cards = openPostcard(at.cards, card, at.day);
      if (!cards) throw new AppError('GARDEN_NO_CARD', 409, 'the pigeon holds no such card');
      await keepCards(db, userId, cards);
      return { ...NOTHING, garden: await this.view(db, userId, s, { ...at, cards }) };
    });
  }

  /** Marks friends' visits read, those of `from` alone when given, and lets go of visits a month old, which nobody will read again. */
  async seenVisits(userId: string, from?: string): Promise<void> {
    if (from) await this.pool.query(`UPDATE garden_visits SET seen_at = now() WHERE owner_id = $1 AND visitor_id = $2`, [userId, from]);
    else await this.pool.query(`UPDATE gardens SET seen_visits_at = now() WHERE user_id = $1`, [userId]);
    await this.pool.query(`DELETE FROM garden_visits WHERE owner_id = $1 AND at < now() - interval '30 days'`, [userId]);
  }

  /** Someone's garden as their profile shows it, in the look they chose; null before their first lesson made one. */
  async glimpse(userId: string): Promise<GardenGlimpse | null> {
    const g = await this.pool.query<GardenRow & { theme: string }>(`SELECT ${GARDEN_COLUMNS}, theme FROM gardens WHERE user_id = $1`, [userId]);
    if (!g.rows[0]) return null;
    const things = await this.pool.query<ThingRow>(`SELECT ${THING_COLUMNS} FROM garden_things WHERE user_id = $1 ORDER BY seq`, [userId]);
    const tiles = await this.pool.query<TileRow>(TILES_SQL, [userId]);
    const looks = await looksOf(this.pool, userId, g.rows[0].theme);
    const [state, floor] = [stateOf(g.rows[0], things.rows), floorOf(tiles.rows)];
    return gardenGlimpse(state, floor.tiles, looks.theme, askingOf(g.rows[0].asking).stones, cameTo(g.rows[0].visitors, state, floor));
  }
}
