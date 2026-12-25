/**
 * A garden's beauty, which once decided the animals that came. They come for what they like now (garden-visitors.ts), and
 * beauty is read a last time for a garden from before that, so that everyone it had met stays. It grows with what is
 * planted and grown, made finer, laid and opened.
 */
import { GARDEN_KINDS, GARDEN_SIDE, looksReached, type GardenFamily, type GardenKey, type GardenLevel, type GardenStage } from './garden.js';
import { GARDEN_TILE_KEYS, type GardenTile, type GardenTileKey } from './garden-tiles.js';
import type { GardenVisitorKey } from './garden-visitors.js';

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

/** The beauty that brought each animal while beauty did, for gardens from before their animals were kept. */
const BEAUTY_THAT_BROUGHT: ReadonlyArray<readonly [GardenVisitorKey, number]> = [
  ['butterflies', 20], ['hedgehog', 50], ['hoopoe', 100], ['tortoise', 170], ['cat', 260], ['partridge', 380], ['stork', 550], ['nightingale', 800],
];

/** The animals a garden of this beauty had met by then, in the order they came: they stay. */
export const visitorsByBeauty = (beauty: number): GardenVisitorKey[] => BEAUTY_THAT_BROUGHT.filter(([, least]) => beauty >= least).map(([kind]) => kind);
