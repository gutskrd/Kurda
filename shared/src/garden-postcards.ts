/**
 * The postcards the pigeon brings to a garden: two for every month, each a place, an animal, a plant or a kind of work of
 * Kurdistan in its season. The first comes with the ninth learning day, once the first week has shown the garden, and
 * then one with every eighth: this month's first, then those of the months before it. Which one comes is never luck, one
 * waits at a time for as long as it takes to be opened, and none is ever missed, so a year of learning a few days a week
 * brings them all. They pay nothing.
 */

/** Every card and the month it belongs to, in the year's order. */
export const GARDEN_POSTCARDS = {
  oven: 1,
  partridge: 1,
  narcissus: 2,
  wool: 2,
  newroz: 3,
  storks: 3,
  rhubarb: 4,
  bridge: 4,
  swallow: 5,
  fish: 5,
  tent: 6,
  fireflies: 6,
  wheat: 7,
  pastures: 7,
  melons: 8,
  beeEater: 8,
  grapes: 9,
  citadel: 9,
  pomegranates: 10,
  squirrel: 10,
  cranes: 11,
  olives: 11,
  village: 12,
  longestNight: 12,
} as const satisfies Record<string, number>;
export type GardenPostcard = keyof typeof GARDEN_POSTCARDS;
const ALL = Object.keys(GARDEN_POSTCARDS) as GardenPostcard[];
export const isPostcard = (key: unknown): key is GardenPostcard => typeof key === 'string' && Object.hasOwn(GARDEN_POSTCARDS, key);

/** The learning day the first card comes with, and the learning days from one to the next. */
export const FIRST_POSTCARD_DAY = 9;
export const POSTCARD_EVERY = 8;

/** The cards of a garden as its owner sees them: those opened, in the order they were, and the one the pigeon holds. */
export interface GardenCards {
  kept: Array<{ card: GardenPostcard; on: string }>;
  waiting: GardenPostcard | null;
}

/** The same as a garden keeps it, with the learning day the last one came on. */
export interface GardenCardsKept extends GardenCards {
  brought: number;
}

const MONTHS = 12;
/** A month (1–12) and those before it, back through the year. */
const monthsBack = (month: number): number[] => Array.from({ length: MONTHS }, (_, i) => ((month - 1 - i + MONTHS) % MONTHS) + 1);
const monthOf = (day: string): number => {
  const month = Number(day.slice(5, 7));
  return month >= 1 && month <= MONTHS ? month : 1;
};

/** What was stored, read back; a card this version does not know is left out. */
export function cardsOf(raw: unknown): GardenCardsKept {
  const { kept, waiting, brought } = (typeof raw === 'object' && raw !== null ? raw : {}) as { kept?: unknown; waiting?: unknown; brought?: unknown };
  const had = new Set<GardenPostcard>();
  const known: GardenCards['kept'] = [];
  for (const entry of Array.isArray(kept) ? (kept as Array<{ card?: unknown; on?: unknown } | null>) : []) {
    if (!isPostcard(entry?.card) || typeof entry.on !== 'string' || had.has(entry.card)) continue;
    had.add(entry.card);
    known.push({ card: entry.card, on: entry.on });
  }
  return {
    kept: known,
    waiting: isPostcard(waiting) && !had.has(waiting) ? waiting : null,
    brought: typeof brought === 'number' && Number.isInteger(brought) && brought > 0 ? brought : 0,
  };
}

/** The next card to come on a learner's day: this month's first still missing, then the month's before; null once all came. */
export function nextPostcard(cards: GardenCards, day: string): GardenPostcard | null {
  const had = new Set(cards.kept.map((k) => k.card));
  for (const month of monthsBack(monthOf(day))) {
    const missing = ALL.find((card) => GARDEN_POSTCARDS[card] === month && !had.has(card));
    if (missing) return missing;
  }
  return null;
}

/** The cards after a lesson finished on a learner's `day`, `days` learning days in all; null when it brings none. */
export function bringPostcard(cards: GardenCardsKept, days: number, day: string): GardenCardsKept | null {
  if (cards.waiting || days < FIRST_POSTCARD_DAY || (cards.brought > 0 && days - cards.brought < POSTCARD_EVERY)) return null;
  const next = nextPostcard(cards, day);
  return next && { ...cards, waiting: next, brought: days };
}

/** The cards once the one waiting is opened on `day`; null when another waits, or none. */
export const openPostcard = (cards: GardenCardsKept, card: GardenPostcard, day: string): GardenCardsKept | null =>
  cards.waiting === card ? { ...cards, waiting: null, kept: [...cards.kept, { card, on: day }] } : null;

/** The cards as they leave the server. */
export const cardsShown = ({ kept, waiting }: GardenCardsKept): GardenCards => ({ kept, waiting });

/** The album's months on a learner's day: this one on top and then back through the year, each with its cards. */
export const postcardMonths = (day: string): Array<{ month: number; cards: GardenPostcard[] }> =>
  monthsBack(monthOf(day)).map((month) => ({ month, cards: ALL.filter((card) => GARDEN_POSTCARDS[card] === month) }));
