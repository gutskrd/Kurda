/**
 * A new garden's first week, counted in days of learning rather than of the calendar: each brings one new thing to do,
 * so the garden opens a little at a time instead of all at once. The first lesson brings the gift flower; a garden past
 * its first week, or one an older server describes without a count, has everything.
 */
import type { GardenKey } from './garden.js';
import type { GardenTileKey } from './garden-tiles.js';

/** The learning day each thing arrives on: the first lesson makes day 1. */
export const GARDEN_WEEK = { gift: 1, pourAll: 3, visitors: 4, paths: 5, move: 6, shed: 6, week: 7, shop: 8 } as const;
export type GardenUnlock = keyof typeof GARDEN_WEEK;
export const GARDEN_WEEK_DAYS = 8;

export const hasUnlocked = (days: number | undefined, what: GardenUnlock): boolean => (days ?? GARDEN_WEEK_DAYS) >= GARDEN_WEEK[what];

/** What a learning day newly brings, in the order the garden tells of it. */
export const unlocksOn = (days: number): GardenUnlock[] => (Object.keys(GARDEN_WEEK) as GardenUnlock[]).filter((k) => GARDEN_WEEK[k] === days);

/** The few cheap kinds on Hamo's stall until the whole shop opens at the end of the first week. */
export const STARTER_SHELF: readonly GardenKey[] = ['daisies', 'tulips', 'tomatoes', 'cabbage'];
export const onShelf = (key: GardenKey, days: number | undefined): boolean => hasUnlocked(days, 'shop') || STARTER_SHELF.includes(key);

/** The tiles given when paths arrive, to lay wherever the learner likes. */
export const FIRST_PATHS: { kind: GardenTileKey; count: number } = { kind: 'steppingStones', count: 6 };

/** The three flowers the gift is chosen from: the narcissus of Newroz, the mountains' crown imperial and wild poppies. */
export const GIFT_FLOWERS = ['narcissus', 'crownImperials', 'poppies'] as const satisfies readonly GardenKey[];
export type GiftFlower = (typeof GIFT_FLOWERS)[number];
export const isGiftFlower = (key: unknown): key is GiftFlower => typeof key === 'string' && (GIFT_FLOWERS as readonly string[]).includes(key);
