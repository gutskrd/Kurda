/**
 * A garden's beauty and the animals it brings. Beauty grows with what is planted and grown, made finer, laid and opened,
 * and never falls: nothing in a garden is sold, a thing in the shed still counts, and tiles taken up are kept. It buys
 * nothing and pays nothing; it only brings visitors, so it rewards care without becoming another purse.
 */
import { GARDEN_KINDS, GARDEN_SIDE, looksReached, type GardenFamily, type GardenKey, type GardenLevel, type GardenStage } from './garden.js';
import { GARDEN_TILE_KEYS, type GardenTile, type GardenTileKey } from './garden-tiles.js';

/** What one thing of a family adds once grown; a seedling or sapling adds a point until then. */
const FAMILY_BEAUTY: Readonly<Record<GardenFamily, number>> = { flower: 4, vegetable: 3, tree: 6, fruit: 6, rare: 6, thing: 5, keepsake: 10 };

/** What each finer look adds. */
export const BEAUTY_PER_LOOK = 8;
/** How many of one kind count, the finest first: a garden is made more beautiful by more kinds, not by eight of one. */
export const BEAUTY_OF_A_KIND = 2;
/** What each ring of open land adds. */
export const BEAUTY_PER_RING = 10;
/** The finer tiles, which count twice. */
const FINE_TILES: readonly GardenTileKey[] = ['blueTiles', 'mosaic'];

/** What beauty reads of a thing: the same fields a stored thing and its view both have. */
export interface BeautyThing {
  kind: GardenKey;
  stage: GardenStage;
  level: number;
  /** the finest look it has reached, when it wears another */
  reached?: number;
}

/** What beauty reads of a garden. */
export interface BeautyGarden {
  level: GardenLevel;
  things: readonly BeautyThing[];
  tiles: readonly GardenTile[];
  tileStock: Readonly<Record<GardenTileKey, number>>;
}

/** What one thing adds: its family's worth once grown, and more for each finer look it has reached, whichever it wears. */
export function thingBeauty(t: BeautyThing): number {
  const grown = t.stage === 2 ? FAMILY_BEAUTY[GARDEN_KINDS[t.kind].family] : 1;
  return grown + BEAUTY_PER_LOOK * looksReached(t.kind, t.reached ?? t.level);
}

/** What the things of a garden add together: the finest few of each kind. */
function beautyOfThings(things: readonly BeautyThing[]): number {
  const byKind = new Map<GardenKey, number[]>();
  for (const t of things) byKind.set(t.kind, [...(byKind.get(t.kind) ?? []), thingBeauty(t)]);
  const finest = [...byKind.values()].flatMap((worths) => worths.sort((a, b) => b - a).slice(0, BEAUTY_OF_A_KIND));
  return finest.reduce((n, worth) => n + worth, 0);
}

/**
 * The whole garden's beauty. Tiles count by those owned, laid or kept, and only as many as the hill has squares, twice
 * for the finer ones: a floor is the cheapest beauty there is, so what it can add ends there.
 */
export function gardenBeauty(g: BeautyGarden): number {
  const squares = GARDEN_SIDE * GARDEN_SIDE;
  const owned = (k: GardenTileKey): number => g.tiles.filter((t) => t.kind === k).length + (g.tileStock[k] ?? 0);
  const tiles = GARDEN_TILE_KEYS.reduce((n, k) => n + owned(k), 0);
  const fine = FINE_TILES.reduce((n, k) => n + owned(k), 0);
  return beautyOfThings(g.things) + Math.min(squares, tiles) + Math.min(squares, fine) + BEAUTY_PER_RING * g.level;
}

/** The animals that come to a garden, in the order they first come. */
export const GARDEN_VISITORS = ['butterflies', 'hedgehog', 'hoopoe', 'tortoise', 'cat', 'partridge', 'stork', 'nightingale'] as const;
export type GardenVisitorKey = (typeof GARDEN_VISITORS)[number];

/**
 * The beauty each animal waits for. The first comes with the first thing bought, the next few within weeks, and the
 * nightingale is a goal for a garden kept many months.
 */
export const VISITOR_BEAUTY: Readonly<Record<GardenVisitorKey, number>> = {
  butterflies: 20,
  hedgehog: 50,
  hoopoe: 100,
  tortoise: 170,
  cat: 260,
  partridge: 380,
  stork: 550,
  nightingale: 800,
};

/** The animals a garden of this beauty has met, in the order they came. */
export const visitorsMet = (beauty: number): GardenVisitorKey[] => GARDEN_VISITORS.filter((k) => beauty >= VISITOR_BEAUTY[k]);

/** The next animal still to come and the beauty it waits for, or null once all have come. */
export function nextVisitor(beauty: number): { kind: GardenVisitorKey; beauty: number } | null {
  const kind = GARDEN_VISITORS.find((k) => beauty < VISITOR_BEAUTY[k]);
  return kind ? { kind, beauty: VISITOR_BEAUTY[kind] } : null;
}

/** Days since 1 January 1970 of a YYYY-MM-DD day, for turning a learner's own day into a number. */
const dayNumber = (day: string): number => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/**
 * The animal that visits on a learner's day: `arriving`, one newly met that the app has yet to show, so it is seen
 * coming; otherwise each met animal in turn, a day each. Null before the first has come.
 */
export function visitorOn(beauty: number, day: string, arriving?: GardenVisitorKey | null): GardenVisitorKey | null {
  const met = visitorsMet(beauty);
  if (met.length === 0) return null;
  if (arriving && met.includes(arriving)) return arriving;
  const n = dayNumber(day);
  return met[((Number.isFinite(n) ? n : 0) % met.length + met.length) % met.length]!;
}
