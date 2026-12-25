/**
 * Hamo's stall as the phone shows it: three shelves a picture can stand for, each holding one or more of the shared
 * shop's sections (shared garden-shop.ts). Keepsakes are earned, so they are in the album (GardenGoals.tsx), and potions
 * are for lessons, so the app's Shop sells them (shop/PotionRow.tsx).
 */
import { GARDEN_KINDS, GARDEN_MOST, seedSectionOf, seedShelf, type GardenKey, type MyGarden, type SeedShopSection } from '@kurda/shared';

export const SEED_STALLS = ['flowers', 'food', 'things'] as const;
export type SeedStall = (typeof SEED_STALLS)[number];

const HOLDS: Record<SeedStall, readonly SeedShopSection[]> = { flowers: ['flowers'], food: ['crops', 'trees'], things: ['decor'] };

/** How many kinds still closed are shown: what comes next, not a second shop behind a lock. */
const SOON = 2;

/** The stall to open: the one asked for, else the first. */
export const pickStall = (wanted: string | null | undefined): SeedStall => SEED_STALLS.find((s) => s === wanted) ?? SEED_STALLS[0];

/** The stall that sells a kind. */
export const stallOf = (kind: GardenKey): SeedStall => SEED_STALLS.find((s) => HOLDS[s].includes(seedSectionOf(kind))) ?? 'things';

/** How many more gems a kind needs than the garden holds, or Zêr for a kind sold for Zêr alone. */
export const shortOf = (kind: GardenKey, garden: Pick<MyGarden, 'gewher' | 'zer'>): number =>
  Math.max(0, GARDEN_KINDS[kind].price - (GARDEN_KINDS[kind].currency === 'gewher' ? garden.gewher : garden.zer));

/** Whether the garden already holds as many of a kind as it can, standing or in the shed. */
export const isEnough = (kind: GardenKey, garden: Pick<MyGarden, 'things'>): boolean => garden.things.filter((x) => x.kind === kind).length >= GARDEN_MOST[kind];

export interface StallShelf {
  /** On sale, in the order they are shown: what the purse covers, then the rest from the nearest, then what the garden is full of. */
  kinds: GardenKey[];
  /** The kind the gems reach next, if any waits. */
  next: GardenKey | null;
  /** The first of those still closed until the first week of learning is done. */
  soon: GardenKey[];
}

export function stallShelf(stall: SeedStall, garden: Pick<MyGarden, 'days' | 'today' | 'zerBuys' | 'gewher' | 'zer' | 'things'>): StallShelf {
  const shelves = HOLDS[stall].map((section) => seedShelf(section, { days: garden.days, today: garden.today, zerBuys: garden.zerBuys }));
  // Every garden is given its one well, so there is never one to buy.
  const sold = shelves.flatMap((s) => s.open).filter((k) => k !== 'well');
  const wanted = sold.filter((k) => !isEnough(k, garden));
  const inGems = (k: GardenKey): boolean => GARDEN_KINDS[k].currency === 'gewher';
  const later = wanted
    .filter((k) => shortOf(k, garden) > 0)
    .sort((a, b) => Number(inGems(b)) - Number(inGems(a)) || GARDEN_KINDS[a].price - GARDEN_KINDS[b].price);
  return {
    kinds: [...wanted.filter((k) => shortOf(k, garden) === 0), ...later, ...sold.filter((k) => isEnough(k, garden))],
    next: later.find(inGems) ?? null,
    soon: shelves.flatMap((s) => s.locked).slice(0, SOON),
  };
}
