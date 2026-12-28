/**
 * The learner's garden: a 7 by 7 diamond of squares on a hilltop, what can grow or stand on it, how water grows it, and
 * what its harvest kinds gather in Gewher, the same on the server and in both apps (docs/garden.md). Water is fetched
 * from the garden's well, which then rests a while before it can be fetched again, or at once for a few gems; water grows
 * what is planted. Once grown, a harvest kind gathers a few gems each day the learner learns, only those days, and
 * decorations only make the hill beautiful. Nothing wilts or dies: a learner who is away comes back to the garden as
 * they left it.
 */
import { CIRCLE_WORKS, type CircleWorkKey } from './circle-works.js';
import type { GardenTile, GardenTileKey } from './garden-tiles.js';
import type { GardenThemeKey } from './garden-themes.js';
import type { GardenVisitNote } from './garden-visits.js';
import type { GardenFestival } from './garden-festival.js';
import type { GardenAsking, GardenBuild, GardenGood, GardenWant } from './garden-asks.js';
import type { GardenCards, GardenPostcard } from './garden-postcards.js';
import type { GardenVisitorKey } from './garden-visitors.js';
import { GEWHER_PER_ZER } from './shop-prices.js';
import { TREE_POUR_MOST, isTreeSpecies, type TreeSpecies } from './tree.js';

/** Squares along each side of the diamond, and the middle square's place on both axes. */
export const GARDEN_SIDE = 7;
export const GARDEN_MIDDLE = 3;

/** How much land is open: 1 the middle 3 by 3, 2 the middle 5 by 5, 3 all of it. */
export type GardenLevel = 1 | 2 | 3;

/**
 * What a kind is, which decides how it lives: flowers grow in a planter and vegetables in a soil bed, flowers bloom and
 * vegetables ripen, and both stay; trees grow up on the grass and then bear again and again; things and keepsakes stand.
 */
export const GARDEN_FAMILIES = ['flower', 'vegetable', 'tree', 'fruit', 'rare', 'thing', 'keepsake'] as const;
export type GardenFamily = (typeof GARDEN_FAMILIES)[number];

/** Every kind, in the order the seed shop shows them. The trees keep the tree's own keys so a tree moves in as itself. */
export const GARDEN_KEYS = [
  'daisies', 'tulips', 'poppies', 'narcissus', 'lavender', 'irises', 'sunflowers', 'roses', 'crownImperials',
  'tomatoes', 'cabbage', 'pumpkin',
  'beru', 'spindar', 'kaj', 'bi', 'behiv',
  'tu', 'apple', 'hinar',
  'flowerBush', 'bench', 'birdhouse', 'beehive', 'well', 'anvil', 'dahol',
  'payiz', 'miraz', 'sev',
  'flag', 'sunStone', 'awardCup', 'kilim', 'appleCup', 'fireBowl',
  'mesk', 'destar', 'sindoq',
  ...CIRCLE_WORKS,
] as const;
export type GardenKey = (typeof GARDEN_KEYS)[number];

export function isGardenKey(key: string): key is GardenKey {
  return (GARDEN_KEYS as readonly string[]).includes(key);
}

export interface GardenKind {
  key: GardenKey;
  family: GardenFamily;
  /** What it costs in `currency`: gems for nearly everything, Zêr for the three rare trees, nothing for a keepsake. */
  price: number;
  /** null for a keepsake, which is only ever earned */
  currency: 'gewher' | 'zer' | null;
  /** Drops to bloom, ripen or grow up; 0 for what does not drink. */
  drops: number;
  /** Gems it gathers each day the learner learns, once grown; for the beehive, before the flowers beside it. 0 for a decoration. */
  yields: number;
}

const kind = (key: GardenKey, family: GardenFamily, price: number, drops: number, yields = 0): GardenKind => ({
  key,
  family,
  price,
  currency: family === 'keepsake' ? null : family === 'rare' ? 'zer' : 'gewher',
  drops,
  yields,
});

/** The two uses a kind has: a harvest kind gathers gems each day, a decoration only makes the garden beautiful. */
export const GARDEN_USES = ['harvest', 'decoration'] as const;
export type GardenUse = (typeof GARDEN_USES)[number];

/** Drops a tree needs to grow up: young at 16, grown at 48. */
export const TREE_YOUNG_DROPS = 16;
export const TREE_GROWN_DROPS = 48;

export const GARDEN_KINDS: Readonly<Record<GardenKey, GardenKind>> = {
  // Flowers are for looking at: they drink to bloom like the crops, then gather nothing but the bees' visits.
  daisies: kind('daisies', 'flower', 25, 4),
  tulips: kind('tulips', 'flower', 30, 6),
  poppies: kind('poppies', 'flower', 30, 6),
  narcissus: kind('narcissus', 'flower', 40, 6),
  lavender: kind('lavender', 'flower', 40, 8),
  irises: kind('irises', 'flower', 45, 8),
  sunflowers: kind('sunflowers', 'flower', 50, 10),
  roses: kind('roses', 'flower', 60, 10),
  crownImperials: kind('crownImperials', 'flower', 80, 12),
  // A bed earns its seed back in a few weeks of days, and the dearer crops give more from the same square.
  tomatoes: kind('tomatoes', 'vegetable', 20, 8, 1),
  cabbage: kind('cabbage', 'vegetable', 30, 12, 2),
  pumpkin: kind('pumpkin', 'vegetable', 45, 18, 3),
  beru: kind('beru', 'tree', 120, TREE_GROWN_DROPS),
  spindar: kind('spindar', 'tree', 200, TREE_GROWN_DROPS),
  kaj: kind('kaj', 'tree', 250, TREE_GROWN_DROPS),
  bi: kind('bi', 'tree', 250, TREE_GROWN_DROPS),
  behiv: kind('behiv', 'tree', 300, TREE_GROWN_DROPS),
  tu: kind('tu', 'fruit', 350, TREE_GROWN_DROPS, 3),
  apple: kind('apple', 'fruit', 350, TREE_GROWN_DROPS, 3),
  hinar: kind('hinar', 'fruit', 400, TREE_GROWN_DROPS, 4),
  flowerBush: kind('flowerBush', 'thing', 60, 0),
  bench: kind('bench', 'thing', 120, 0),
  birdhouse: kind('birdhouse', 'thing', 150, 0),
  beehive: kind('beehive', 'thing', 300, 0, 2),
  well: kind('well', 'thing', 400, 0),
  // Kawa's anvil and the dahol came with the first Newroz.
  anvil: kind('anvil', 'thing', 150, 0),
  dahol: kind('dahol', 'thing', 120, 0),
  // Bought for Zêr, so they gather no gems: Zêr never turns into Gewher.
  payiz: kind('payiz', 'rare', 250, TREE_GROWN_DROPS),
  miraz: kind('miraz', 'rare', 350, TREE_GROWN_DROPS),
  sev: kind('sev', 'rare', 450, TREE_GROWN_DROPS),
  flag: kind('flag', 'keepsake', 0, 0),
  sunStone: kind('sunStone', 'keepsake', 0, 0),
  awardCup: kind('awardCup', 'keepsake', 0, 0),
  kilim: kind('kilim', 'keepsake', 0, 0),
  appleCup: kind('appleCup', 'keepsake', 0, 0),
  fireBowl: kind('fireBowl', 'keepsake', 0, 0),
  // Sent by the village with its cart (garden-cart.ts).
  mesk: kind('mesk', 'keepsake', 0, 0),
  destar: kind('destar', 'keepsake', 0, 0),
  sindoq: kind('sindoq', 'keepsake', 0, 0),
  // Built with a circle that learns together (circle-works.ts).
  kani: kind('kani', 'keepsake', 0, 0),
  pir: kind('pir', 'keepsake', 0, 0),
  colan: kind('colan', 'keepsake', 0, 0),
  kepir: kind('kepir', 'keepsake', 0, 0),
  tevn: kind('tevn', 'keepsake', 0, 0),
  kevokxane: kind('kevokxane', 'keepsake', 0, 0),
  koz: kind('koz', 'keepsake', 0, 0),
  kela: kind('kela', 'keepsake', 0, 0),
};

/** Whether a kind grows from seed in soil: the crops in their beds and the flowers in their planters. */
export const inBed = (key: GardenKey): boolean => {
  const f = GARDEN_KINDS[key].family;
  return f === 'flower' || f === 'vegetable';
};

/** Whether a kind is a tree, which grows up and then bears. */
export const isTree = (key: GardenKey): boolean => {
  const f = GARDEN_KINDS[key].family;
  return f === 'tree' || f === 'fruit' || f === 'rare';
};

/** Whether a kind gathers gems each day or is there to be looked at. */
export const gardenUse = (key: GardenKey): GardenUse => (GARDEN_KINDS[key].yields > 0 ? 'harvest' : 'decoration');

/** What a purchase is paid in: gems, or Zêr where a kind may be bought with them instead. */
export type GardenPay = 'gewher' | 'zer';

/** Gems as Zêr, for what may be paid in either, at the shop's own rate for everyday looks (`GEWHER_PER_ZER`), rounded up to a tidy 5. */
export const zerForGems = (gewher: number): number => (gewher > 0 ? Math.ceil(gewher / GEWHER_PER_ZER / 5) * 5 : 0);

/**
 * What a kind sold for gems costs in Zêr instead, or null when it is gems only. A decoration may be paid in either; a
 * harvest kind and the well are gems only, as Zêr never turns into gems. A rare tree is Zêr already, and a keepsake is
 * never sold.
 */
export function zerPriceOf(key: GardenKey): number | null {
  const k = GARDEN_KINDS[key];
  return k.currency === 'gewher' && gardenUse(key) === 'decoration' && key !== 'well' ? zerForGems(k.price) : null;
}

/**
 * A grown tree bears again every this many drops: gems for everyone, a gift for the bag, and a
 * member's Zêr, as the tree always paid. A fruit tree gathers its gems each day besides.
 */
export const TREE_CROP_DROPS = 20;
/**
 * The most tree crops a day that pay gems. A finer well brings many crops a day, so the day's count keeps gems spent on it
 * from turning into more gems; past it a crop still brings a member's Zêr and its gift.
 */
export const TREE_GEM_CROPS_A_DAY = 3;

/**
 * The gems a tree's crop pays: a fortieth of what the tree cost, so a dearer tree is worth its price. A rare tree pays
 * none, as Zêr never turns into gems.
 */
export function cropGewherOf(key: GardenKey): number {
  const k = GARDEN_KINDS[key];
  return isTree(key) && k.currency === 'gewher' ? Math.max(1, Math.round(k.price / 40)) : 0;
}
/**
 * The most tree crops a day that pay a member Zêr, so however much water the well gives, the Zêr trees pay stays near what
 * a keen day of lessons brings; past it a crop still brings its gift.
 */
export const TREE_ZER_CROPS_A_DAY = 2;
/** What each planter of bloomed flowers beside a beehive adds to its honey each day; four sides, so four at most. */
export const HONEY_PER_FLOWER = 1;
/**
 * The most days a harvest thing gathers unpicked: a week's, then it waits full until it is picked. Only days the
 * learner learns count (`gardenNewDay`), so a learner away a month finds a day's gathering, not a month's.
 */
export const GARDEN_HOLD_DAYS = 7;

/** Growth is kept in half drops, so the well's half again stays whole: a drop gives two, three beside a well, four beside the finest. */
const UNIT = 2;
const WELL_UNIT = 3;
const WELL_TOP_UNIT = 4;

/** A thing's level: 1 as it comes, and the level that begins its look once it has been made finer. */
export type GardenThingLevel = number;

/**
 * The level each look begins at: the one a thing comes with and four finer ones, bought one after another. They stand
 * four levels apart, and the well's six, because every build of the apps draws a thing's look from its level (`lookOf`).
 */
const LOOK_LEVELS: readonly GardenThingLevel[] = [1, 5, 9, 13, 17];
const WELL_LOOK_LEVELS: readonly GardenThingLevel[] = [1, 7, 13, 19, 24];

/** What each finer look costs in gems, for everything alike, so a price is learned once. */
export const GARDEN_LOOK_PRICES = [80, 200, 450, 900] as const;

/** The looks a kind has, by the level that begins each: five, or the one it was earned with for a keepsake. */
export const lookLevelsOf = (kind: GardenKey): readonly GardenThingLevel[] =>
  kind === 'well' ? WELL_LOOK_LEVELS : GARDEN_KINDS[kind].family === 'keepsake' ? [1] : LOOK_LEVELS;

/** How many finer looks a thing has reached: 0 as it comes, 4 at its finest. */
export const looksReached = (kind: GardenKey, level: GardenThingLevel): number => Math.max(0, lookLevelsOf(kind).filter((l) => l <= level).length - 1);

/** Which look a level shows, counted from 1, among how many its kind has. */
export const lookNumber = (kind: GardenKey, level: GardenThingLevel): { look: number; of: number } => ({ look: looksReached(kind, level) + 1, of: lookLevelsOf(kind).length });

/** The painted look a kind has at a level, 1 as bought: five for a bed or a ring; the well's five are painted 1, 3, 5, 7 and 8. */
export const lookOf = (kind: GardenKey, level: GardenThingLevel): number => Math.ceil(level / (kind === 'well' ? 3 : 4));

/**
 * The well at each of its looks, which every garden has and gems make finer: the buckets a fetch brings; the minutes it
 * then rests, four hours as it comes and an hour at its finest, so a learner who comes by morning and evening finds it
 * full each time; and how far its water reaches. Its four sides drink half again from the start, the four corners too
 * from its first finer look, and from the second a bucket on its sides goes twice as far.
 */
export const WELL_LOOKS: readonly { drops: number; rest: number; corners: boolean; sides: number }[] = [
  { drops: 4, rest: 240, corners: false, sides: WELL_UNIT },
  { drops: 10, rest: 180, corners: true, sides: WELL_UNIT },
  { drops: 16, rest: 120, corners: true, sides: WELL_TOP_UNIT },
  { drops: 22, rest: 75, corners: true, sides: WELL_TOP_UNIT },
  { drops: 27, rest: 60, corners: true, sides: WELL_TOP_UNIT },
];

/** What a well does at the look it has reached. */
export const wellAt = (level: GardenThingLevel): (typeof WELL_LOOKS)[number] => WELL_LOOKS[looksReached('well', level)]!;

const MINUTE = 60_000;

/** A wait in milliseconds as whole hours, minutes and seconds, rounded up to the second, for a countdown to show. */
export function clockOf(ms: number): { hours: number; minutes: number; seconds: number } {
  const all = Math.max(0, Math.ceil(ms / 1000));
  return { hours: Math.floor(all / 3600), minutes: Math.floor((all % 3600) / 60), seconds: all % 60 };
}

/** The garden's well, standing or in the shed; every garden is given one, so it is missing only from a garden being made. */
export const wellOf = (s: Pick<GardenState, 'things'>): GardenThing | undefined => s.things.find((t) => t.kind === 'well');

/** Milliseconds until the well is full again after its last fetch, 0 when it is full now. */
export function wellReadyIn(s: Pick<GardenState, 'things' | 'fetchedAt'>, now: number): number {
  const well = wellOf(s);
  if (!well || s.fetchedAt === null) return 0;
  return Math.max(0, s.fetchedAt + wellAt(well.level).rest * MINUTE - now);
}

/** Why a fetch cannot be made: no well, a store with no room, or a well still filling. */
export type GardenFetchRefusal = 'nowell' | 'full' | 'resting';

/** Fetches a full well's water into the garden's store, as much as the store has room for, and sets the well filling again. */
export function fetchWater(s: GardenState, now: number): { state: GardenState; drops: number } | GardenFetchRefusal {
  const well = wellOf(s);
  if (!well) return 'nowell';
  const drops = Math.min(wellAt(well.level).drops, GARDEN_WATER_MOST - s.water);
  if (drops <= 0) return 'full';
  if (wellReadyIn(s, now) > 0) return 'resting';
  return { state: { ...s, water: s.water + drops, fetchedAt: now }, drops };
}

export const GARDEN_POUR_MOST = TREE_POUR_MOST;
/** The most drops a garden holds unpoured, as the tree's store did. */
export const GARDEN_WATER_MOST = 9999;

/**
 * A shower of rain that greets a learner opening their garden after a week or more without fetching water, so the
 * garden welcomes them back rather than counting what they missed. It falls once for each time away.
 */
export const GARDEN_RAIN = 6;
export const GARDEN_RAIN_AFTER_DAYS = 7;

/** What opening the next ring asks: its gems, and drops poured into the garden first, so land opens as the garden grows. */
export interface GardenGrowth {
  to: GardenLevel;
  price: number;
  poured: number;
}
export const GARDEN_LEVELS: readonly GardenGrowth[] = [
  { to: 2, price: 250, poured: 40 },
  { to: 3, price: 1000, poured: 200 },
];

/**
 * The gems a day each look has added since a thing came: a crop's first two finer looks bring four each, a fruit tree's
 * and the hive's first three four, four and three, and everything after is for its looks alone. Flowers, plain and rare
 * trees, bushes, benches and the birdhouse gain only their looks. So a garden at its finest gathers about 120 gems a day,
 * less than learning brings a keen learner, and gems spent on beauty never come back as more gems.
 */
const CROP_GAINS: readonly number[] = [0, 4, 8, 8, 8];
const BIG_GAINS: readonly number[] = [0, 4, 8, 11, 11];
const NO_GAINS: readonly number[] = [0, 0, 0, 0, 0];
const gainsOf = (kind: GardenKey): readonly number[] => (gardenUse(kind) !== 'harvest' ? NO_GAINS : inBed(kind) ? CROP_GAINS : BIG_GAINS);

/** The most of a flower, a bush or a bench: a row across the whole hill and one to spare. */
const A_ROW = 8;

/**
 * The most of each kind one garden may have, standing or in the shed. What gathers gems stays few, two of each crop and
 * one of each tree, the hive and the well, so the gems a day end somewhere. Flowers, bushes and benches gather nothing
 * and are there to draw with: a row of tulips, a hedge, a rose garden. The hill has fewer squares than all of them
 * together, so every garden is a choice, and the shed keeps whatever has no square.
 */
export const GARDEN_MOST: Readonly<Record<GardenKey, number>> = Object.fromEntries(
  GARDEN_KEYS.map((k) => {
    const { family } = GARDEN_KINDS[k];
    return [k, family === 'flower' || k === 'bench' || k === 'flowerBush' ? A_ROW : family === 'vegetable' ? 2 : 1];
  }),
) as Record<GardenKey, number>;

/** How many of a kind a garden has, standing or in the shed. */
export const ownedOf = (s: { things: ReadonlyArray<{ kind: GardenKey }> }, kind: GardenKey): number => s.things.filter((t) => t.kind === kind).length;

/** Whether a garden may have one more of a kind. */
export const roomFor = (s: Pick<GardenState, 'things'>, kind: GardenKey): boolean => ownedOf(s, kind) < GARDEN_MOST[kind];

/**
 * Keepsakes and what earns each; every one is given once and never sold. The fire bowl comes with a lesson during Newroz,
 * and what a circle builds to everyone who built it.
 */
export const KEEPSAKES: Readonly<
  Record<
    'flag' | 'sunStone' | 'awardCup' | 'kilim' | 'appleCup' | 'fireBowl' | 'mesk' | 'destar' | 'sindoq' | CircleWorkKey,
    { days?: number; poured?: number; promotion?: true; road?: true; newroz?: true; carts?: number; circle?: true }
  >
> = {
  flag: { days: 7 },
  sunStone: { poured: 100 },
  awardCup: { promotion: true },
  kilim: { days: 30 },
  appleCup: { road: true },
  fireBowl: { newroz: true },
  mesk: { carts: 5 },
  destar: { carts: 15 },
  sindoq: { carts: 30 },
  kani: { circle: true },
  pir: { circle: true },
  colan: { circle: true },
  kepir: { circle: true },
  tevn: { circle: true },
  kevokxane: { circle: true },
  koz: { circle: true },
  kela: { circle: true },
};
export type KeepsakeKey = keyof typeof KEEPSAKES;

/** One thing in a garden as stored. */
export interface GardenThing {
  id: string;
  kind: GardenKey;
  /** its square, both null while it waits in the shed */
  u: number | null;
  v: number | null;
  /** half drops given */
  growth: number;
  /** picks: a tree's crops taken, or how often a crop or hive was picked */
  harvests: number;
  /** gems a harvest thing has gathered and waits to be picked for */
  held: number;
  /** the finest look it has reached, by its level; a harvest thing's first finer looks gather more */
  level: GardenThingLevel;
  /** a look it reached before that its owner chose to show instead; null for its finest */
  worn: GardenThingLevel | null;
}

/** A garden as stored, its things in planting order. */
export interface GardenState {
  level: GardenLevel;
  /** drops held, not yet poured */
  water: number;
  /** drops ever poured into the garden */
  poured: number;
  /** when the well was last fetched, in milliseconds since 1970; null while it has never been */
  fetchedAt: number | null;
  things: GardenThing[];
}

/** How far a square lies from the middle: 0 the middle, 3 the outer ring. */
export const ringOf = (u: number, v: number): number => {
  'worklet';
  return Math.max(Math.abs(u - GARDEN_MIDDLE), Math.abs(v - GARDEN_MIDDLE));
};

export const onBoard = (u: number, v: number): boolean => {
  'worklet';
  return Number.isInteger(u) && Number.isInteger(v) && u >= 0 && v >= 0 && u < GARDEN_SIDE && v < GARDEN_SIDE;
};

/** Whether a square is open at a level. */
export const isOpen = (u: number, v: number, level: GardenLevel): boolean => {
  'worklet';
  return onBoard(u, v) && ringOf(u, v) <= level;
};

/**
 * Every square in the order new things land: ring by ring from the middle, and round each ring from the front, the
 * side nearest the viewer, so the newest thing is in sight.
 */
export const LANDING_ORDER: ReadonlyArray<readonly [number, number]> = (() => {
  const out: Array<[number, number]> = [];
  for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) out.push([u, v]);
  const turn = ([u, v]: readonly [number, number]): number => {
    const a = Math.atan2(u - v, u + v - 2 * GARDEN_MIDDLE);
    return a < 0 ? a + 2 * Math.PI : a;
  };
  return out.sort((a, b) => ringOf(a[0], a[1]) - ringOf(b[0], b[1]) || turn(a) - turn(b));
})();

/** What says which squares are free: how much land is open, and what stands on it. */
type OpenLand = { level: GardenLevel; things: ReadonlyArray<Pick<GardenThing, 'kind' | 'u' | 'v'>> };

const at = <T extends { u: number | null; v: number | null }>(s: { things: readonly T[] }, u: number, v: number): T | undefined => s.things.find((t) => t.u === u && t.v === v);

/** What stands tall or wide on its square: set close to another such thing, or in front of something low, it hides it. */
const STANDS_TALL: ReadonlySet<GardenKey> = new Set<GardenKey>(['well', 'beehive', 'flag', 'awardCup', 'appleCup', 'sunStone', 'fireBowl', 'birdhouse', 'sunflowers', 'mesk', 'sindoq', 'kani', 'colan', 'kepir', 'tevn', 'kevokxane', 'kela']);
const standsTall = (key: GardenKey): boolean => isTree(key) || STANDS_TALL.has(key);

/**
 * How crowded a free square would leave a new thing of a kind, from what stands on the eight squares round it: two tall
 * things crowd each other unless they stand side by side across the view, and a tall thing hides a low one just behind it.
 */
function crowding(things: OpenLand['things'], kind: GardenKey, u: number, v: number): number {
  let score = 0;
  for (const t of things) {
    if (t.u === null || t.v === null) continue;
    const du = t.u - u;
    const dv = t.v - v;
    if (Math.max(Math.abs(du), Math.abs(dv)) !== 1) continue;
    const beside = du === -dv;
    if (standsTall(kind) && standsTall(t.kind)) score += beside ? 1 : 6;
    else if (standsTall(t.kind) && du >= 0 && dv >= 0) score += 3;
    else if (standsTall(kind) && du <= 0 && dv <= 0) score += 3;
  }
  return score;
}

/**
 * The free open square a new thing lands on, or null when every open square is taken. Without a kind it is the first in
 * landing order; with one it is the least crowded, tall things leaning to the back of the land and low ones to the front,
 * as in a garden border, so nothing new is set down on top of what is already there.
 */
export function landingSquare(s: OpenLand, kind?: GardenKey): [number, number] | null {
  let best: { square: [number, number]; score: number } | null = null;
  for (const [u, v] of LANDING_ORDER) {
    if (!isOpen(u, v, s.level) || at(s, u, v)) continue;
    if (!kind) return [u, v];
    const score = crowding(s.things, kind, u, v) + (standsTall(kind) ? 0.1 : -0.1) * (u + v);
    if (!best || score < best.score) best = { square: [u, v], score };
  }
  return best?.square ?? null;
}

/** The free open square closest to one just filled, first along its row, so that several of a kind go down one after another. */
export function squareNextTo(s: OpenLand, u: number, v: number): [number, number] | null {
  let best: { square: [number, number]; far: number } | null = null;
  for (let b = 0; b < GARDEN_SIDE; b++) {
    for (let a = 0; a < GARDEN_SIDE; a++) {
      if (!isOpen(a, b, s.level) || at(s, a, b)) continue;
      // Steps away, a step along the row counting a little less than one across, and one forward less than one back.
      const far = Math.abs(a - u) + 1.2 * Math.abs(b - v) + (a < u ? 0.1 : 0) + (b < v ? 0.05 : 0);
      if (!best || far < best.far) best = { square: [a, b], far };
    }
  }
  return best?.square ?? null;
}

/** The squares beside one, along the four sides. */
export const besideOf = (u: number, v: number): Array<[number, number]> =>
  ([[u - 1, v], [u + 1, v], [u, v - 1], [u, v + 1]] as Array<[number, number]>).filter(([a, b]) => onBoard(a, b));

const placed = (t: GardenThing): t is GardenThing & { u: number; v: number } => t.u !== null && t.v !== null;

/** What a drop gives a thing in half drops: two, or more where a well's water reaches it, the best well counting. */
function unitOf(s: GardenState, t: GardenThing): number {
  if (!placed(t)) return UNIT;
  let unit = UNIT;
  for (const w of s.things) {
    if (w.kind !== 'well' || !placed(w)) continue;
    const [du, dv] = [Math.abs(w.u - t.u), Math.abs(w.v - t.v)];
    const well = wellAt(w.level);
    if (du + dv === 1) unit = Math.max(unit, well.sides);
    else if (du === 1 && dv === 1 && well.corners) unit = Math.max(unit, WELL_UNIT);
  }
  return unit;
}

/** 0 seeds, sprout or sapling; 1 sprout or young tree; 2 bloomed, ripe or grown. */
export type GardenStage = 0 | 1 | 2;

/** Half drops at which a tree's crops are due: grown, then every crop's worth after. */
const grownAt = TREE_GROWN_DROPS * UNIT;
const cropEvery = TREE_CROP_DROPS * UNIT;
const cropsIn = (growth: number): number => (growth < grownAt + cropEvery ? 0 : Math.floor((growth - grownAt) / cropEvery));

/** Half drops until a thing has bloomed, ripened or grown up; 0 for what does not drink. */
export const growthLeft = (t: Pick<GardenThing, 'kind' | 'growth'>): number => Math.max(0, GARDEN_KINDS[t.kind].drops * UNIT - t.growth);

/** The stage a thing has reached. */
export function stageOf(t: Pick<GardenThing, 'kind' | 'growth'>): GardenStage {
  const k = GARDEN_KINDS[t.kind];
  if (inBed(t.kind)) {
    const full = k.drops * UNIT;
    if (t.growth >= full) return 2;
    return t.growth >= Math.ceil(full / 3) ? 1 : 0;
  }
  if (isTree(t.kind)) return t.growth >= grownAt ? 2 : t.growth >= TREE_YOUNG_DROPS * UNIT ? 1 : 0;
  return 2;
}

/** Whether a grown tree has borne a crop not yet taken. */
const bore = (t: GardenThing): boolean => isTree(t.kind) && cropsIn(t.growth) > t.harvests;

/** Whether a thing has something to pick: gems it has gathered, or a tree's crop. */
export function isReady(t: GardenThing): boolean {
  return t.held > 0 || bore(t);
}

/** Half drops a thing can still take before it waits: to bloom or ripen, or to its tree's next crop. */
function room(t: GardenThing): number {
  if (!placed(t)) return 0;
  const k = GARDEN_KINDS[t.kind];
  if (inBed(t.kind)) return Math.max(0, k.drops * UNIT - t.growth);
  if (isTree(t.kind)) return bore(t) ? 0 : Math.max(0, grownAt + (t.harvests + 1) * cropEvery - t.growth);
  return 0;
}

/** Whether a thing drinks now: it stands in the garden and is still growing, or a tree working toward its next crop. */
export const drinks = (t: GardenThing): boolean => room(t) > 0;

/** Progress toward what comes next, in drops: the next stage or the next crop; null when water brings nothing more. */
export function towardOf(t: GardenThing): { done: number; of: number } | null {
  const k = GARDEN_KINDS[t.kind];
  const drops = (half: number): number => Math.floor(half / UNIT);
  if (inBed(t.kind)) {
    const full = k.drops * UNIT;
    if (t.growth >= full) return null;
    const sprout = Math.ceil(full / 3);
    const [from, to] = t.growth < sprout ? [0, sprout] : [sprout, full];
    return { done: drops(t.growth - from), of: Math.max(1, drops(to - from)) };
  }
  if (isTree(t.kind)) {
    if (bore(t)) return null;
    const young = TREE_YOUNG_DROPS * UNIT;
    if (t.growth < young) return { done: drops(t.growth), of: TREE_YOUNG_DROPS };
    if (t.growth < grownAt) return { done: drops(t.growth - young), of: TREE_GROWN_DROPS - TREE_YOUNG_DROPS };
    const from = grownAt + t.harvests * cropEvery;
    return { done: drops(Math.max(0, t.growth - from)), of: TREE_CROP_DROPS };
  }
  return null;
}

/** What pouring water did: how much went in, and what grew a stage or came ready, by id. */
export interface GardenPour {
  state: GardenState;
  poured: number;
  grew: Array<{ id: string; stage: GardenStage }>;
  ready: string[];
}

/**
 * Pours up to `count` of the drops held, a drop at a time in turn over everything that drinks, the plants still growing
 * up first and trees working toward a crop after; `only` pours onto that one thing alone. A drop beside a well gives
 * half as much again. A tree waiting to be picked drinks nothing, so water is never wasted on it. A harvest kind that
 * grows up now gathers its first day's gems at once, so the watering that ripens it is paid that day.
 */
export function pourGarden(s: GardenState, count: number, only?: string): GardenPour {
  let water = Math.max(0, Math.min(Math.floor(count), s.water, GARDEN_POUR_MOST));
  const things = s.things.map((t) => ({ ...t }));
  const next: GardenState = { ...s, things };
  const before = new Map(things.map((t) => [t.id, { stage: stageOf(t), ready: isReady(t) }]));
  const growingUp = (t: GardenThing): boolean => stageOf(t) < 2;
  const pick = things.filter((t) => (only === undefined || t.id === only) && drinks(t));
  let poured = 0;
  for (const queue of [pick.filter(growingUp), pick.filter((t) => !growingUp(t))]) {
    while (water > 0 && queue.length > 0) {
      for (let i = 0; i < queue.length && water > 0; ) {
        const t = queue[i]!;
        const left = room(t);
        if (left <= 0) {
          queue.splice(i, 1);
          continue;
        }
        t.growth += Math.min(left, unitOf(next, t));
        water--;
        poured++;
        i++;
      }
    }
  }
  next.water = s.water - poured;
  next.poured = s.poured + poured;
  const grew: GardenPour['grew'] = [];
  const ready: string[] = [];
  for (const t of things) {
    const was = before.get(t.id)!;
    const stage = stageOf(t);
    if (stage > was.stage) grew.push({ id: t.id, stage });
    if (stage === 2 && was.stage < 2) t.held = Math.min(holdMost(next, t), t.held + dayYield(next, t));
    if (!was.ready && isReady(t)) ready.push(t.id);
  }
  return { state: next, poured, grew, ready };
}

/** Planters of bloomed flowers beside a square: what a beehive there gathers from. */
export function flowersBeside(s: GardenState, u: number, v: number): number {
  return besideOf(u, v).filter(([a, b]) => {
    const t = at(s, a, b);
    return t !== undefined && GARDEN_KINDS[t.kind].family === 'flower' && stageOf(t) === 2;
  }).length;
}

/** The highest level a kind rises to; 1 for a keepsake, kept as earned. */
export const topLevelOf = (kind: GardenKey): GardenThingLevel => lookLevelsOf(kind).at(-1)!;

/**
 * What the next finer look costs in gems, the level it begins at, and what it adds: gems a day, buckets to each of the
 * well's fetches, or only its looks; and for the well, the shorter rest in minutes and the reach it opens, its corners or
 * twice as far on its sides. `looks` is what builds from before the four looks ask to know that a step shows.
 */
export interface GardenRaise {
  gewher: number;
  to: GardenThingLevel;
  more: number;
  of: 'gewher' | 'water' | 'look';
  looks: true;
  rest?: number;
  reach?: 'corners' | 'twice';
}

/** The next finer look of a kind that has reached `level`, or null for a keepsake and at the finest. */
export function raiseOf(kind: GardenKey, level: GardenThingLevel): GardenRaise | null {
  const now = looksReached(kind, level);
  const to = lookLevelsOf(kind)[now + 1];
  if (to === undefined) return null;
  const gewher = GARDEN_LOOK_PRICES[now]!;
  if (kind !== 'well') {
    const more = gainsOf(kind)[now + 1]! - gainsOf(kind)[now]!;
    return { gewher, to, more, of: more > 0 ? 'gewher' : 'look', looks: true };
  }
  const [was, next] = [WELL_LOOKS[now]!, WELL_LOOKS[now + 1]!];
  const step: GardenRaise = { gewher, to, more: next.drops - was.drops, of: 'water', looks: true, rest: next.rest };
  if (next.corners && !was.corners) step.reach = 'corners';
  else if (next.sides > was.sides) step.reach = 'twice';
  return step;
}

/**
 * Why a thing cannot be made finer: it is not there, it is a keepsake, it has not bloomed or grown up yet, or it is at
 * its finest. The well and the other things that do not grow can be from the start.
 */
export type GardenRaiseRefusal = 'missing' | 'keepsake' | 'growing' | 'top';

/** Gives a grown thing its next look and shows it, standing or in the shed; the caller takes `gewher` from the purse. */
export function raiseThing(s: GardenState, id: string): { state: GardenState; gewher: number; level: GardenThingLevel } | GardenRaiseRefusal {
  const t = s.things.find((x) => x.id === id);
  if (!t) return 'missing';
  if (GARDEN_KINDS[t.kind].family === 'keepsake') return 'keepsake';
  if (stageOf(t) < 2) return 'growing';
  const step = raiseOf(t.kind, t.level);
  if (!step) return 'top';
  return { state: { ...s, things: s.things.map((x) => (x.id === id ? { ...x, level: step.to, worn: null } : x)) }, gewher: step.gewher, level: step.to };
}

/** The level a thing is drawn at: the look its owner chose, or its finest. */
export const shownLevel = (t: Pick<GardenThing, 'level' | 'worn'>): GardenThingLevel => t.worn ?? t.level;

/** Why a look cannot be shown: the thing is not there, or it has not reached a look that begins at that level. */
export type GardenWearRefusal = 'missing' | 'unreached';

/** Shows a look a thing has reached. What it gathers, brings or adds to the garden's beauty stays with its finest. */
export function wearLook(s: GardenState, id: string, level: GardenThingLevel): GardenState | GardenWearRefusal {
  const t = s.things.find((x) => x.id === id);
  if (!t) return 'missing';
  if (level > t.level || !lookLevelsOf(t.kind).includes(level)) return 'unreached';
  const worn = level === t.level ? null : level;
  return { ...s, things: s.things.map((x) => (x.id === id ? { ...x, worn } : x)) };
}

/** What a thing gathers in gems a day where it stands once grown: its kind's and its looks', and a hive's flowers besides. */
export function perDay(s: GardenState, t: GardenThing): number {
  const k = GARDEN_KINDS[t.kind];
  if (k.yields === 0) return 0;
  const own = k.yields + gainsOf(t.kind)[looksReached(t.kind, t.level)]!;
  if (!placed(t)) return own;
  return own + (t.kind === 'beehive' ? flowersBeside(s, t.u, t.v) * HONEY_PER_FLOWER : 0);
}

/** What a thing gathers today: its day's gems when it stands in the garden grown; else nothing. */
const dayYield = (s: GardenState, t: GardenThing): number => (placed(t) && stageOf(t) === 2 ? perDay(s, t) : 0);

/** The most a thing holds unpicked: `GARDEN_HOLD_DAYS` of what it gathers now. */
const holdMost = (s: GardenState, t: GardenThing): number => perDay(s, t) * GARDEN_HOLD_DAYS;

/**
 * A new day the learner learned: every grown harvest thing standing in the garden gathers its day's gems, up to a
 * week's unpicked. The caller counts a day once, on its first finished lesson or
 * practice, and never the days between, so the garden pays for learning and never for coming by. Returns the garden
 * after and the things that came ready.
 */
export function gardenNewDay(s: GardenState): { state: GardenState; ready: string[] } {
  const ready: string[] = [];
  const things = s.things.map((t) => {
    const add = Math.min(dayYield(s, t), Math.max(0, holdMost(s, t) - t.held));
    if (add <= 0) return t;
    if (!isReady(t)) ready.push(t.id);
    return { ...t, held: t.held + add };
  });
  return { state: { ...s, things }, ready };
}

/** What a harvest thing has gathered and holds for picking, once full a week of its days. */
export const isFull = (s: GardenState, t: GardenThing): boolean => t.held > 0 && t.held >= holdMost(s, t);

/** What picking did: the garden after, the gems it gathered, and the crop's gems when a tree bore. */
export interface GardenHarvest {
  state: GardenState;
  /** the gems it had gathered day by day */
  gewher: number;
  /** a tree bore: a member's tree harvest also pays Zêr, and it may add a gift to the bag */
  tree: boolean;
  /** the gems the tree's crop pays, within the day's `TREE_GEM_CROPS_A_DAY`; 0 when no crop was in it */
  crop: number;
}

/** Picks a thing that stands ready in the garden, everything it holds at once; null when there is nothing to pick. */
export function harvestThing(s: GardenState, id: string): GardenHarvest | null {
  const t = s.things.find((x) => x.id === id);
  if (!t || !placed(t) || !isReady(t)) return null;
  const tree = bore(t);
  const after: GardenThing = { ...t, held: 0, harvests: tree ? cropsIn(t.growth) : isTree(t.kind) ? t.harvests : t.harvests + 1 };
  return { state: { ...s, things: s.things.map((x) => (x.id === id ? after : x)) }, gewher: t.held, tree, crop: tree ? cropGewherOf(t.kind) : 0 };
}

/** Picks everything that stands ready, in the order it was planted, each as `harvestThing` picks it. */
export function harvestEvery(s: GardenState): { state: GardenState; picks: Array<Omit<GardenHarvest, 'state'> & { id: string }> } {
  let state = s;
  const picks: Array<Omit<GardenHarvest, 'state'> & { id: string }> = [];
  for (const { id } of s.things) {
    const picked = harvestThing(state, id);
    if (!picked) continue;
    state = picked.state;
    picks.push({ id, gewher: picked.gewher, tree: picked.tree, crop: picked.crop });
  }
  return { state, picks };
}

/** Why a move cannot be made; the well is the garden's spring and never goes to the shed. */
export type GardenMoveRefusal = 'missing' | 'closed' | 'taken' | 'stays';

/** Moves a thing to a free square, or to the shed with null. A square something else stands on is refused, never swapped. */
export function moveThing(s: GardenState, id: string, to: readonly [number, number] | null): GardenState | GardenMoveRefusal {
  const t = s.things.find((x) => x.id === id);
  if (!t) return 'missing';
  if (to === null && t.kind === 'well') return 'stays';
  if (to === null) return { ...s, things: s.things.map((x) => (x.id === id ? { ...x, u: null, v: null } : x)) };
  const [u, v] = to;
  if (!isOpen(u, v, s.level)) return 'closed';
  if (standsOn(s.things, u, v, id)) return 'taken';
  return { ...s, things: s.things.map((x) => (x.id === id ? { ...x, u, v } : x)) };
}

/** What else stands on a square, leaving out the thing being moved, so the apps refuse a drop the server would refuse. */
export function standsOn<T extends { id: string; u: number | null; v: number | null }>(things: readonly T[], u: number, v: number, id?: string): T | null {
  return things.find((x) => x.u === u && x.v === v && x.id !== id) ?? null;
}

/** Where something new goes: the square asked for when open and free, else the one with most room for its kind, else the shed. */
export function landingFor(s: GardenState, want?: readonly [number, number] | null, kind?: GardenKey): [number, number] | null {
  if (want && isOpen(want[0], want[1], s.level) && !at(s, want[0], want[1])) return [want[0], want[1]];
  return landingSquare(s, kind);
}

/** What opening the next ring asks now, with the drops still to pour first, or null when the whole hill is open. */
export function nextLevel(s: Pick<GardenState, 'level' | 'poured'>): (GardenGrowth & { dropsLeft: number }) | null {
  const step = GARDEN_LEVELS.find((g) => g.to === s.level + 1);
  if (!step) return null;
  return { ...step, dropsLeft: Math.max(0, step.poured - s.poured) };
}

/**
 * The keepsakes a learner has come to and does not hold, for the days they have learned, one after another or not, the
 * drops poured into the garden, whether they have moved up a league, whether they have finished the whole lesson road,
 * by the rule that earns its first certificate, whether they have just finished a lesson during Newroz, how many of the
 * village's carts they have unpacked, and what they have built with a circle.
 */
export function keepsakesDue(
  held: ReadonlySet<GardenKey>,
  facts: { days?: number; poured?: number; promoted?: boolean; road?: boolean; newroz?: boolean; carts?: number; built?: ReadonlySet<string> },
): KeepsakeKey[] {
  return (Object.keys(KEEPSAKES) as KeepsakeKey[]).filter((key) => {
    if (held.has(key)) return false;
    const rule = KEEPSAKES[key];
    if (rule.days !== undefined) return (facts.days ?? 0) >= rule.days;
    if (rule.poured !== undefined) return (facts.poured ?? 0) >= rule.poured;
    if (rule.carts !== undefined) return (facts.carts ?? 0) >= rule.carts;
    if (rule.road === true) return facts.road === true;
    if (rule.newroz === true) return facts.newroz === true;
    if (rule.circle === true) return facts.built?.has(key) === true;
    return rule.promotion === true && facts.promoted === true;
  });
}

/** Whether `poured` drops have reached the keepsake that water brings. */
export const pouredKeepsake = (poured: number): boolean => Object.values(KEEPSAKES).some((rule) => rule.poured !== undefined && poured >= rule.poured);

/** One thing as the apps show it. */
export interface GardenThingView {
  id: string;
  kind: GardenKey;
  u: number | null;
  v: number | null;
  stage: GardenStage;
  /** it has something to pick; for the well, it is full and can be fetched */
  ready: boolean;
  /** gems picking it would pay now: what it has gathered, and its tree's crop while the day's crops still pay */
  pays: number;
  /** a well's fetch at its look: the drops it brings and the minutes it then rests; null for anything else */
  fetch: { drops: number; rest: number } | null;
  /** gems it gathers each day the learner learns once grown, where it stands now; 0 for a decoration */
  perDay: number;
  /** it holds a week's gathering and gathers no more until picked */
  full: boolean;
  toward: { done: number; of: number } | null;
  harvests: number;
  /** where a well's water reaches, so a drop goes further */
  watered: boolean;
  /** the look it is drawn in, by its level */
  level: GardenThingLevel;
  /** the finest look it has reached, when it wears another; missing from an older server */
  reached?: GardenThingLevel;
  /** the highest level it rises to; 1 for a keepsake */
  top: number;
  /** its next finer look, or null for a keepsake or at its finest */
  raise: GardenRaise | null;
}

/**
 * One thing as the apps show it, at `now` in milliseconds, which says whether the well is full again; `cropsPay` says
 * whether a crop picked now would still pay its gems today.
 */
export function thingView(s: GardenState, t: GardenThing, now: number, cropsPay = true): GardenThingView {
  const well = t.kind === 'well' ? wellAt(t.level) : null;
  return {
    id: t.id,
    kind: t.kind,
    u: t.u,
    v: t.v,
    stage: stageOf(t),
    ready: well ? wellReadyIn(s, now) === 0 : isReady(t) && placed(t),
    pays: placed(t) ? t.held + (cropsPay && bore(t) ? cropGewherOf(t.kind) : 0) : 0,
    fetch: well ? { drops: well.drops, rest: well.rest } : null,
    perDay: perDay(s, t),
    full: placed(t) && isFull(s, t),
    toward: towardOf(t),
    harvests: t.harvests,
    watered: t.kind !== 'well' && unitOf(s, t) > UNIT,
    level: shownLevel(t),
    reached: t.level,
    top: topLevelOf(t.kind),
    raise: raiseOf(t.kind, t.level),
  };
}

/** The learner's own garden (`GET /me/garden`). */
export interface MyGarden {
  level: GardenLevel;
  water: number;
  poured: number;
  things: GardenThingView[];
  /**
   * The well: its id, the drops a fetch brings and the minutes it then rests, and the milliseconds until it is full again (0
   * when it is); null only from a garden without one. Counted from when the answer left.
   */
  well: { id: string; drops: number; rest: number; readyIn: number } | null;
  /** what opening the next ring asks, or null */
  next: (GardenGrowth & { dropsLeft: number }) | null;
  gewher: number;
  zer: number;
  /** kinds this learner may buy with Zêr: an adult's account, never a child's */
  zerBuys: boolean;
  /** the floor laid (garden-tiles.ts), and the tiles taken up and kept to lay again */
  tiles: GardenTile[];
  tileStock: Record<GardenTileKey, number>;
  /** today's lesson has woken the garden: what grows has gathered for today; missing from an older server */
  woke?: boolean;
  /** drops of rain that greeted the learner back today, 0 on any other day; missing from an older server */
  rain?: number;
  /** the look shown and the looks owned, the default among them (garden-themes.ts); missing from an older server */
  theme?: GardenThemeKey;
  themes?: GardenThemeKey[];
  /** days a lesson has woken the garden, which bring its tools through the first week (garden-week.ts); missing from an older server */
  days?: number;
  /** the gift flower waits to be chosen */
  gift?: boolean;
  /** friends' visits the owner has not read yet, newest first (garden-visits.ts) */
  visits?: GardenVisitNote[];
  /** the learner's own day (YYYY-MM-DD), which decides what the stall sells; missing from an older server */
  today?: string;
  /** Newroz while it lasts, else null (garden-festival.ts); missing from an older server */
  festival?: GardenFestival | null;
  /** with whom each thing a circle built was built, by name; missing from an older server */
  builtWith?: Partial<Record<CircleWorkKey, string[]>>;
  /** what Hevalo asks for and what his stones have built (garden-asks.ts); missing from an older server */
  asking?: GardenAsking;
  /** the animals that came, in the order they did (garden-visitors.ts); missing from an older server */
  visitors?: GardenVisitorKey[];
  /** the postcards opened and the one the pigeon holds (garden-postcards.ts); missing from an older server */
  cards?: GardenCards;
}

/** A garden as anyone sees it on its owner's profile: what stands where and how it has grown, nothing held. */
export interface GardenGlimpse {
  level: GardenLevel;
  /** `level` is missing from a glimpse an older server sent, which counts as 1 */
  things: Array<{ kind: GardenKey; u: number; v: number; stage: GardenStage; ready: boolean; level?: GardenThingLevel }>;
  /** missing from a glimpse an older server sent */
  tiles?: GardenTile[];
  /** the look its owner chose; missing from a glimpse an older server sent, which shows the default */
  theme?: GardenThemeKey;
  /** the stones laid on the oven and the mill (garden-asks.ts); missing from a glimpse an older server sent, which shows neither */
  stones?: number;
  /** the animals that came (garden-visitors.ts); missing from a glimpse an older server sent, which shows none */
  visitors?: GardenVisitorKey[];
}

export function gardenGlimpse(
  s: GardenState,
  tiles: GardenTile[] = [],
  theme: GardenThemeKey = 'default',
  stones = 0,
  visitors: GardenVisitorKey[] = [],
): GardenGlimpse {
  return {
    level: s.level,
    tiles,
    theme,
    stones,
    visitors,
    things: s.things.filter(placed).map((t) => ({ kind: t.kind, u: t.u, v: t.v, stage: stageOf(t), ready: isReady(t), level: shownLevel(t) })),
  };
}

/** The same from the garden its owner has on the screen. A well waits for them alone, so to others it is never ready. */
export function gardenAsSeen({
  level,
  things,
  tiles,
  theme = 'default',
  asking,
  visitors = [],
}: Pick<MyGarden, 'level' | 'tiles' | 'theme' | 'asking' | 'visitors'> & { things: readonly GardenThingView[] }): GardenGlimpse {
  return {
    level,
    tiles,
    theme,
    stones: asking?.stones ?? 0,
    visitors,
    things: things.flatMap(({ kind, u, v, stage, ready, level, fetch }) => (u === null || v === null ? [] : [{ kind, u, v, stage, ready: ready && !fetch, level }])),
  };
}

/**
 * A new garden's tomato patch beside the oak, a drop short of ripe, so the first visit fetches water, pours it, picks
 * its first gem and learns that it gathers more on each day of learning.
 */
export const GARDEN_FIRST_PATCH = { kind: 'tomatoes', u: GARDEN_MIDDLE + 1, v: GARDEN_MIDDLE, growth: (GARDEN_KINDS.tomatoes.drops - 1) * UNIT } as const;

/** Where a new garden's well stands: beside the tomato patch, on the ring's side corner, so the patch drinks from it. */
export const GARDEN_FIRST_WELL = { u: GARDEN_MIDDLE + 1, v: GARDEN_MIDDLE - 1 } as const;

/** The garden a new learner starts with: an oak sapling in the middle, the tomato patch, and a full well beside it. */
export function newGarden(oak: string, patch: string, well: string): GardenState {
  return {
    level: 1,
    water: 0,
    poured: 0,
    fetchedAt: null,
    things: [
      { id: oak, kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, growth: 0, harvests: 0, held: 0, level: 1, worn: null },
      { id: patch, ...GARDEN_FIRST_PATCH, harvests: 0, held: 0, level: 1, worn: null },
      { id: well, kind: 'well', ...GARDEN_FIRST_WELL, growth: 0, harvests: 0, held: 0, level: 1, worn: null },
    ],
  };
}

/** A tree kind's garden key: every tree kind grows in the garden under its own key. */
export const gardenKeyOfTree = (species: TreeSpecies): GardenKey => species;

/** Whether a garden key names one of the tree's own kinds, so older apps can be answered about it as a tree. */
export const isTreeKey = (key: GardenKey): key is GardenKey & TreeSpecies => isTreeSpecies(key);

/** What picking one thing paid: its gems, a member's Zêr, and a gift for the bag. */
export interface GardenPicked {
  id: string;
  gewher: number;
  zer: number;
  gift: { sku: string; name: string } | null;
}

/** What every garden request answers (`/me/garden` and its actions): the garden after it, and what the request did. */
export interface GardenAnswer {
  garden: MyGarden;
  /** things that grew a stage, by id */
  grew: Array<{ id: string; stage: GardenStage }>;
  /** things that came ready to pick, by id */
  ready: string[];
  poured: number;
  /** gems and Zêr a harvest paid, over everything it picked */
  gewher: number;
  zer: number;
  /** each thing a harvest picked and what it paid, in the order they were picked; missing from an older server */
  picked?: GardenPicked[];
  /** the new thing a purchase set down */
  placed: string | null;
  /** the ids of keepsakes that arrived with this request */
  arrived: string[];
  /** a gift a tree's harvest added to the bag */
  bagGift: { sku: string; name: string } | null;
  /** a tree's crop was picked after the day's crops that pay gems: crops pay their gems again tomorrow */
  cropLater?: boolean;
  /** the drops a fetch brought into the garden's water; 0 unless the well was fetched */
  water: number;
  /** what Hevalo was handed: the ask it was for and whether that answers it, with the place its stone was laid on and whether the place stands now */
  gave?: { ask: number; want: GardenWant; done: boolean; build: GardenBuild | null; stands: boolean };
}

/**
 * What a finished lesson or practice says about the garden: whether it woke the garden for the day, so what grows
 * gathered, the keepsakes it set down, and what the oven and the mill finished with it. A lesson brings no water; the
 * well does.
 */
export interface GardenLesson {
  woke: boolean;
  keepsakes: KeepsakeKey[];
  /** the learning day this lesson counted, which may bring a new thing to do (garden-week.ts); missing when it counted none */
  days?: number;
  /** the gems it paid a child's profile, whose lessons are its way to them; missing for everyone else */
  gewher?: number;
  /** what the oven and the mill have ready with it (garden-asks.ts); missing when neither was at work */
  made?: GardenGood[];
  /** the animal that came with it (garden-visitors.ts); missing when none did */
  came?: GardenVisitorKey;
  /** the postcard the pigeon brought with it (garden-postcards.ts), waiting to be opened; missing when it brought none */
  card?: GardenPostcard;
}

/** Whether a finished lesson has anything to say about the garden, so an answer that would say nothing leaves it out. */
export const saysOfGarden = (g: GardenLesson): boolean => g.woke || g.keepsakes.length > 0 || (g.gewher ?? 0) > 0 || (g.made?.length ?? 0) > 0 || g.came !== undefined || g.card !== undefined;
