import { describe, expect, it } from 'vitest';
import {
  FIRST_POSTCARD_DAY,
  GARDEN_POSTCARDS,
  POSTCARD_EVERY,
  bringPostcard,
  cardsOf,
  cardsShown,
  nextPostcard,
  openPostcard,
  postcardMonths,
  type GardenCardsKept,
  type GardenPostcard,
} from './garden-postcards.js';
import { GARDEN_WEEK_DAYS } from './garden-week.js';

const NONE: GardenCardsKept = { kept: [], waiting: null, brought: 0 };
const having = (...cards: GardenPostcard[]): GardenCardsKept => ({ ...NONE, kept: cards.map((card) => ({ card, on: '2027-01-01' })) });

describe('the postcards', () => {
  it('has two for every month', () => {
    for (let month = 1; month <= 12; month++) expect(Object.values(GARDEN_POSTCARDS).filter((m) => m === month)).toHaveLength(2);
  });

  it('starts after the first week and leaves eight learning days between two', () => {
    expect(FIRST_POSTCARD_DAY).toBeGreaterThan(GARDEN_WEEK_DAYS);
    expect(bringPostcard(NONE, FIRST_POSTCARD_DAY - 1, '2027-01-10')).toBeNull();
    const first = bringPostcard(NONE, FIRST_POSTCARD_DAY, '2027-01-10')!;
    expect(first).toEqual({ kept: [], waiting: 'oven', brought: 9 });
    const opened = openPostcard(first, 'oven', '2027-01-12')!;
    expect(opened).toEqual({ kept: [{ card: 'oven', on: '2027-01-12' }], waiting: null, brought: 9 });
    expect(bringPostcard(opened, 8 + POSTCARD_EVERY, '2027-01-20')).toBeNull();
    expect(bringPostcard(opened, 9 + POSTCARD_EVERY, '2027-01-21')?.waiting).toBe('partridge');
  });

  it('brings no second one while the first waits, however long that is', () => {
    const waits: GardenCardsKept = { ...NONE, waiting: 'oven', brought: 9 };
    expect(bringPostcard(waits, 200, '2027-06-01')).toBeNull();
    expect(openPostcard(waits, 'oven', '2027-06-01')?.kept).toEqual([{ card: 'oven', on: '2027-06-01' }]);
  });

  it('opens only the one that waits', () => {
    expect(openPostcard({ ...NONE, waiting: 'oven' }, 'partridge', '2027-01-12')).toBeNull();
    expect(openPostcard(NONE, 'partridge', '2027-01-12')).toBeNull();
  });

  it('brings this month’s first, then goes back through the year', () => {
    expect(nextPostcard(NONE, '2027-03-05')).toBe('newroz');
    expect(nextPostcard(having('newroz'), '2027-03-05')).toBe('storks');
    expect(nextPostcard(having('newroz', 'storks'), '2027-03-05')).toBe('narcissus');
    expect(nextPostcard(having('oven', 'partridge'), '2027-01-30')).toBe('village');
  });

  it('brings every one within a year of learning four days a week, and then stops', () => {
    let cards = NONE;
    let days = 0;
    const start = Date.UTC(2027, 0, 4);
    for (let n = 0; n < 365; n++) {
      if (n % 7 > 3) continue;
      const day = new Date(start + n * 86_400_000).toISOString().slice(0, 10);
      cards = bringPostcard(cards, ++days, day) ?? cards;
      if (cards.waiting) cards = openPostcard(cards, cards.waiting, day)!;
    }
    expect(new Set(cards.kept.map((k) => k.card)).size).toBe(24);
    expect(bringPostcard(cards, days + 100, '2028-02-01')).toBeNull();
  });

  it('reads back what was stored and leaves out what it does not know', () => {
    const stored = { kept: [{ card: 'oven', on: '2027-01-12' }, { card: 'comet', on: '2027-01-12' }, { card: 'oven', on: '2027-02-12' }, null], waiting: 'comet', brought: 17 };
    expect(cardsOf(stored)).toEqual({ kept: [{ card: 'oven', on: '2027-01-12' }], waiting: null, brought: 17 });
    for (const raw of [null, undefined, [], 'x', { kept: 3, brought: -2 }, { brought: 1.5 }]) expect(cardsOf(raw)).toEqual(NONE);
    expect(cardsOf({ kept: [{ card: 'oven', on: '2027-01-12' }], waiting: 'oven' }).waiting).toBeNull();
    expect(cardsShown(cardsOf(stored))).toEqual({ kept: [{ card: 'oven', on: '2027-01-12' }], waiting: null });
  });

  it('shows the album from this month back through the year', () => {
    const months = postcardMonths('2027-02-14');
    expect(months.map((m) => m.month)).toEqual([2, 1, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    expect(months[0]!.cards).toEqual(['narcissus', 'wool']);
    expect(postcardMonths('')[0]!.month).toBe(1);
  });
});
