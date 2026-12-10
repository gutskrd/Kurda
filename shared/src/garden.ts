/**
 * The learner's garden: a 7 by 7 diamond of squares on a hilltop, what can grow or stand on it, how water grows it, and
 * what its harvest kinds gather in Gewher, the same on the server and in both apps (docs/garden.md). Learning makes water
 * and water grows what is planted. Once grown, a harvest kind gathers a few gems each day the learner comes, only those
 * days, and decorations only make the hill beautiful. Nothing wilts or dies: a learner who is away comes back to the
 * garden as they left it.
 */
import { TREE_FIRST_WATER, TREE_POUR_MOST, TREE_WATER_PER_LESSON, isTreeSpecies, type TreeSpecies } from './tree.js';

/** Squares along each side of the diamond, and the middle square's place on both axes. */
export const GARDEN_SIDE = 7;
export const GARDEN_MIDDLE = 3;

/** How much land is open: 1 the middle 3 by 3, 2 the middle 5 by 5, 3 all of it. */
export type GardenLevel = 1 | 2 | 3;

/**
 * What a kind is, which decides how it lives: flowers and vegetables grow in a soil bed, flowers bloom and vegetables
 * ripen, and both stay; trees grow up on the grass and then bear again and again; things and keepsakes stand.
 */
export const GARDEN_FAMILIES = ['flower', 'vegetable', 'tree', 'fruit', 'rare', 'thing', 'keepsake'] as const;
export type GardenFamily = (typeof GARDEN_FAMILIES)[number];

/** Every kind, in the order the seed shop shows them. The trees keep the tree's own keys so a tree moves in as itself. */
export const GARDEN_KEYS = [
  'daisies', 'tulips', 'poppies', 'narcissus', 'lavender', 'irises', 'sunflowers', 'roses', 'crownImperials',
  'tomatoes', 'cabbage', 'pumpkin',
  'beru', 'spindar', 'kaj', 'bi', 'behiv',
  'tu', 'apple', 'hinar',
  'flowerBush', 'bench', 'birdhouse', 'beehive', 'well',
  'payiz', 'miraz', 'sev',
  'flag', 'sunStone', 'awardCup', 'kilim', 'appleCup',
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
  /** Gems it gathers each day the learner comes, once grown; for the beehive, before the flowers beside it. 0 for a decoration. */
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

/** Drops a tree needs to grow up: young at 16, grown at 48, about two dozen lessons. */
export const TREE_YOUNG_DROPS = 16;
export const TREE_GROWN_DROPS = 48;

export const GARDEN_KINDS: Readonly<Record<GardenKey, GardenKind>> = {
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
  // Bought for Zêr, so they gather no gems: Zêr never turns into Gewher.
  payiz: kind('payiz', 'rare', 700, TREE_GROWN_DROPS),
  miraz: kind('miraz', 'rare', 900, TREE_GROWN_DROPS),
  sev: kind('sev', 'rare', 1100, TREE_GROWN_DROPS),
  flag: kind('flag', 'keepsake', 0, 0),
  sunStone: kind('sunStone', 'keepsake', 0, 0),
  awardCup: kind('awardCup', 'keepsake', 0, 0),
  kilim: kind('kilim', 'keepsake', 0, 0),
  appleCup: kind('appleCup', 'keepsake', 0, 0),
};

/** Whether a kind grows in a soil bed rather than on the grass. */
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

/**
 * A grown tree bears again every this many drops, ten lessons' worth: a gift for the bag, and a member's Zêr, as the
 * tree always paid. A fruit tree gathers its gems each day besides.
 */
export const TREE_CROP_DROPS = 20;
/** What each bloomed flower bed beside a beehive adds to its honey each day; four sides, so four at most. */
export const HONEY_PER_FLOWER = 1;
/**
 * The most days a harvest thing gathers unpicked: a week's, then it waits full until it is picked. Only days the
 * learner comes count (`gardenNewDay`), so a learner away a month finds a day's gathering, not a month's.
 */
export const GARDEN_HOLD_DAYS = 7;

/** Growth is kept in half drops, so the well's half again stays whole: a drop gives two, or three beside the well. */
const UNIT = 2;
const WELL_UNIT = 3;

export const GARDEN_WATER_PER_LESSON = TREE_WATER_PER_LESSON;
export const GARDEN_FIRST_WATER = TREE_FIRST_WATER;
export const GARDEN_POUR_MOST = TREE_POUR_MOST;
/** The most drops a garden holds unpoured, as the tree's store did. */
export const GARDEN_WATER_MOST = 9999;

/** What opening the next ring asks: its gems, and drops earned by learning first (two a lesson). */
export interface GardenGrowth {
  to: GardenLevel;
  price: number;
  earned: number;
}
export const GARDEN_LEVELS: readonly GardenGrowth[] = [
  { to: 2, price: 250, earned: 40 },
  { to: 3, price: 1000, earned: 200 },
];

/** Keepsakes and what earns each; every one is given once and never sold. */
export const KEEPSAKES: Readonly<
  Record<'flag' | 'sunStone' | 'awardCup' | 'kilim' | 'appleCup', { streak?: number; earned?: number; promotion?: true; road?: true }>
> = {
  flag: { streak: 7 },
  sunStone: { earned: 100 },
  awardCup: { promotion: true },
  kilim: { streak: 30 },
  appleCup: { road: true },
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
}

/** A garden as stored, its things in planting order. */
export interface GardenState {
  level: GardenLevel;
  /** drops held, not yet poured */
  water: number;
  /** drops ever earned by learning */
  earned: number;
  /** drops ever poured into the garden */
  poured: number;
  things: GardenThing[];
}

/** How far a square lies from the middle: 0 the middle, 3 the outer ring. */
export const ringOf = (u: number, v: number): number => Math.max(Math.abs(u - GARDEN_MIDDLE), Math.abs(v - GARDEN_MIDDLE));

export const onBoard = (u: number, v: number): boolean => Number.isInteger(u) && Number.isInteger(v) && u >= 0 && v >= 0 && u < GARDEN_SIDE && v < GARDEN_SIDE;

/** Whether a square is open at a level. */
export const isOpen = (u: number, v: number, level: GardenLevel): boolean => onBoard(u, v) && ringOf(u, v) <= level;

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

const at = (s: GardenState, u: number, v: number): GardenThing | undefined => s.things.find((t) => t.u === u && t.v === v);

/** The first free open square in landing order, or null when every open square is taken. */
export function landingSquare(s: GardenState): [number, number] | null {
  for (const [u, v] of LANDING_ORDER) if (isOpen(u, v, s.level) && !at(s, u, v)) return [u, v];
  return null;
}

/** The squares beside one, along the four sides. */
export const besideOf = (u: number, v: number): Array<[number, number]> =>
  ([[u - 1, v], [u + 1, v], [u, v - 1], [u, v + 1]] as Array<[number, number]>).filter(([a, b]) => onBoard(a, b));

const placed = (t: GardenThing): t is GardenThing & { u: number; v: number } => t.u !== null && t.v !== null;

/** Whether a thing stands beside a well, which makes its water go half as far again. */
function byWell(s: GardenState, t: GardenThing): boolean {
  if (!placed(t)) return false;
  return besideOf(t.u, t.v).some(([u, v]) => at(s, u, v)?.kind === 'well');
}

/** 0 seeds, sprout or sapling; 1 sprout or young tree; 2 bloomed, ripe or grown. */
export type GardenStage = 0 | 1 | 2;

/** Half drops at which a tree's crops are due: grown, then every crop's worth after. */
const grownAt = TREE_GROWN_DROPS * UNIT;
const cropEvery = TREE_CROP_DROPS * UNIT;
const cropsIn = (growth: number): number => (growth < grownAt + cropEvery ? 0 : Math.floor((growth - grownAt) / cropEvery));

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
        t.growth += Math.min(left, byWell(next, t) ? WELL_UNIT : UNIT);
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

/** Bloomed flower beds beside a square: what a beehive there gathers from. */
export function flowersBeside(s: GardenState, u: number, v: number): number {
  return besideOf(u, v).filter(([a, b]) => {
    const t = at(s, a, b);
    return t !== undefined && GARDEN_KINDS[t.kind].family === 'flower' && stageOf(t) === 2;
  }).length;
}

/** What a thing gathers in gems a day where it stands once grown: its kind's, and a hive's flowers besides. */
export function perDay(s: GardenState, t: GardenThing): number {
  const k = GARDEN_KINDS[t.kind];
  if (k.yields === 0 || !placed(t)) return k.yields;
  return k.yields + (t.kind === 'beehive' ? flowersBeside(s, t.u, t.v) * HONEY_PER_FLOWER : 0);
}

/** What a thing gathers today: its day's gems when it stands in the garden grown, else nothing. */
const dayYield = (s: GardenState, t: GardenThing): number => (placed(t) && stageOf(t) === 2 ? perDay(s, t) : 0);

/** The most a thing holds unpicked: `GARDEN_HOLD_DAYS` of what it gathers now. */
const holdMost = (s: GardenState, t: GardenThing): number => perDay(s, t) * GARDEN_HOLD_DAYS;

/**
 * A new day the learner came: every grown harvest thing standing in the garden gathers its day's gems, up to a week's
 * unpicked. The caller counts each such day once and never the days between, so only days the learner comes pay.
 * Returns the garden after and the things that came ready.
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

/** What picking did: the garden after, the gems it pays, and whether a tree's crop was in it. */
export interface GardenHarvest {
  state: GardenState;
  gewher: number;
  /** a tree bore: a member's tree harvest also pays Zêr, and it may add a gift to the bag */
  tree: boolean;
}

/** Picks a thing that stands ready in the garden, everything it holds at once; null when there is nothing to pick. */
export function harvestThing(s: GardenState, id: string): GardenHarvest | null {
  const t = s.things.find((x) => x.id === id);
  if (!t || !placed(t) || !isReady(t)) return null;
  const tree = bore(t);
  const after: GardenThing = { ...t, held: 0, harvests: tree ? cropsIn(t.growth) : isTree(t.kind) ? t.harvests : t.harvests + 1 };
  return { state: { ...s, things: s.things.map((x) => (x.id === id ? after : x)) }, gewher: t.held, tree };
}

/** Why a move cannot be made. */
export type GardenMoveRefusal = 'missing' | 'closed';

/**
 * Moves a thing to a square, or to the shed with null. A square already taken swaps: what stood there goes where the
 * moved thing came from, the shed included.
 */
export function moveThing(s: GardenState, id: string, to: readonly [number, number] | null): GardenState | GardenMoveRefusal {
  const t = s.things.find((x) => x.id === id);
  if (!t) return 'missing';
  if (to === null) return { ...s, things: s.things.map((x) => (x.id === id ? { ...x, u: null, v: null } : x)) };
  const [u, v] = to;
  if (!isOpen(u, v, s.level)) return 'closed';
  const there = at(s, u, v);
  return {
    ...s,
    things: s.things.map((x) => {
      if (x.id === id) return { ...x, u, v };
      if (there && x.id === there.id) return { ...x, u: t.u, v: t.v };
      return x;
    }),
  };
}

/** Where something new goes: the square asked for when open and free, else the first free one, else the shed. */
export function landingFor(s: GardenState, want?: readonly [number, number] | null): [number, number] | null {
  if (want && isOpen(want[0], want[1], s.level) && !at(s, want[0], want[1])) return [want[0], want[1]];
  return landingSquare(s);
}

/** What opening the next ring asks now, or null when the whole hill is open. */
export function nextLevel(s: Pick<GardenState, 'level' | 'earned'>): (GardenGrowth & { lessonsLeft: number }) | null {
  const step = GARDEN_LEVELS.find((g) => g.to === s.level + 1);
  if (!step) return null;
  return { ...step, lessonsLeft: Math.max(0, Math.ceil((step.earned - s.earned) / GARDEN_WATER_PER_LESSON)) };
}

/**
 * The keepsakes a learner has come to and does not hold, for a streak, the drops earned, whether they have moved up a
 * league and whether they have finished the whole lesson road, by the rule that earns its first certificate.
 */
export function keepsakesDue(
  held: ReadonlySet<GardenKey>,
  facts: { streak?: number; earned?: number; promoted?: boolean; road?: boolean },
): KeepsakeKey[] {
  return (Object.keys(KEEPSAKES) as KeepsakeKey[]).filter((key) => {
    if (held.has(key)) return false;
    const rule = KEEPSAKES[key];
    if (rule.streak !== undefined) return (facts.streak ?? 0) >= rule.streak;
    if (rule.earned !== undefined) return (facts.earned ?? 0) >= rule.earned;
    if (rule.road === true) return facts.road === true;
    return rule.promotion === true && facts.promoted === true;
  });
}

/** One thing as the apps show it. */
export interface GardenThingView {
  id: string;
  kind: GardenKey;
  u: number | null;
  v: number | null;
  stage: GardenStage;
  ready: boolean;
  /** gems picking it would pay now: what it has gathered */
  pays: number;
  /** gems it gathers each day the learner comes once grown, where it stands now; 0 for a decoration */
  perDay: number;
  /** it holds a week's gathering and gathers no more until picked */
  full: boolean;
  toward: { done: number; of: number } | null;
  harvests: number;
  /** beside a well */
  watered: boolean;
}

export function thingView(s: GardenState, t: GardenThing): GardenThingView {
  return {
    id: t.id,
    kind: t.kind,
    u: t.u,
    v: t.v,
    stage: stageOf(t),
    ready: isReady(t) && placed(t),
    pays: placed(t) ? t.held : 0,
    perDay: perDay(s, t),
    full: placed(t) && isFull(s, t),
    toward: towardOf(t),
    harvests: t.harvests,
    watered: byWell(s, t),
  };
}

/** The learner's own garden (`GET /me/garden`). */
export interface MyGarden {
  level: GardenLevel;
  water: number;
  earned: number;
  poured: number;
  things: GardenThingView[];
  /** what opening the next ring asks, or null */
  next: (GardenGrowth & { lessonsLeft: number }) | null;
  gewher: number;
  zer: number;
  /** kinds this learner may buy with Zêr: an adult's account, never a child's */
  zerBuys: boolean;
}

/** The one thing most worth doing in a garden now, said in a line under it. */
export type GardenStep = 'pick' | 'pour' | 'land' | 'plant' | 'learn';

/** The fewest gems that buy anything. */
export const GARDEN_CHEAPEST = Math.min(...GARDEN_KEYS.map((k) => GARDEN_KINDS[k]).filter((k) => k.currency === 'gewher').map((k) => k.price));

/**
 * What to do next: pick what waits, pour the water held, open land once it can be, plant while gems buy something and
 * a square is free, and otherwise learn, which brings the water everything else starts from.
 */
export function gardenNextStep(g: MyGarden): GardenStep {
  const standing = g.things.filter((t) => t.u !== null && t.v !== null);
  if (standing.some((t) => t.ready)) return 'pick';
  if (g.water > 0 && standing.some((t) => t.toward !== null && !t.ready)) return 'pour';
  if (g.next && g.next.lessonsLeft === 0 && g.gewher >= g.next.price) return 'land';
  const squares = (2 * g.level + 1) ** 2;
  if (g.gewher >= GARDEN_CHEAPEST && standing.length < squares) return 'plant';
  return 'learn';
}

/** A garden as anyone sees it on its owner's profile: what stands where and how it has grown, nothing held. */
export interface GardenGlimpse {
  level: GardenLevel;
  things: Array<{ kind: GardenKey; u: number; v: number; stage: GardenStage; ready: boolean }>;
}

export function gardenGlimpse(s: GardenState): GardenGlimpse {
  return {
    level: s.level,
    things: s.things.filter(placed).map((t) => ({ kind: t.kind, u: t.u, v: t.v, stage: stageOf(t), ready: isReady(t) })),
  };
}

/**
 * A new garden's tomato patch beside the oak, a drop short of ripe, so the first visit already waters it, picks its
 * first gem and learns that it gathers more each day.
 */
export const GARDEN_FIRST_PATCH = { kind: 'tomatoes', u: GARDEN_MIDDLE + 1, v: GARDEN_MIDDLE, growth: (GARDEN_KINDS.tomatoes.drops - 1) * UNIT } as const;

/** The garden a new learner starts with: an oak sapling in the middle, the tomato patch, and a lesson's water. */
export function newGarden(oak: string, patch: string): GardenState {
  return {
    level: 1,
    water: GARDEN_FIRST_WATER,
    earned: 0,
    poured: 0,
    things: [
      { id: oak, kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, growth: 0, harvests: 0, held: 0 },
      { id: patch, ...GARDEN_FIRST_PATCH, harvests: 0, held: 0 },
    ],
  };
}

/** A tree kind's garden key: every tree kind grows in the garden under its own key. */
export const gardenKeyOfTree = (species: TreeSpecies): GardenKey => species;

/** Whether a garden key names one of the tree's own kinds, so older apps can be answered about it as a tree. */
export const isTreeKey = (key: GardenKey): key is GardenKey & TreeSpecies => isTreeSpecies(key);

/** What every garden request answers (`/me/garden` and its actions): the garden after it, and what the request did. */
export interface GardenAnswer {
  garden: MyGarden;
  /** things that grew a stage, by id */
  grew: Array<{ id: string; stage: GardenStage }>;
  /** things that came ready to pick, by id */
  ready: string[];
  poured: number;
  /** gems and Zêr a harvest paid */
  gewher: number;
  zer: number;
  /** the new thing a purchase set down */
  placed: string | null;
  /** the ids of keepsakes that arrived with this request */
  arrived: string[];
  /** a gift a tree's harvest added to the bag */
  bagGift: { sku: string; name: string } | null;
}

/** What a finished lesson or practice says about the garden: the drops it earned, what is held now, keepsakes it set down. */
export interface GardenWater {
  gained: number;
  water: number;
  keepsakes: KeepsakeKey[];
}
