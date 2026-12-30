import { describe, expect, it } from 'vitest';
import { GARDEN_KEYS } from './garden.js';
import { SEED_SHOP_SECTIONS, seedSectionOf, seedShelf } from './garden-shop.js';
import { NEWROZ_PIECES_FROM } from './garden-festival.js';

const adult = { days: 30, today: NEWROZ_PIECES_FROM, zerBuys: true };

describe('seed shop sections', () => {
  it('sells every kind in exactly one section', () => {
    const counts = new Map<string, number>();
    for (const section of SEED_SHOP_SECTIONS) for (const key of seedShelf(section, adult).open) counts.set(key, (counts.get(key) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual([...GARDEN_KEYS].sort());
    expect([...counts.values()].every((n) => n === 1)).toBe(true);
  });

  it('puts whatever gathers gems among the crops, the beehive too', () => {
    expect(seedSectionOf('tomatoes')).toBe('crops');
    expect(seedSectionOf('apple')).toBe('crops');
    expect(seedSectionOf('beehive')).toBe('crops');
    expect(seedSectionOf('daisies')).toBe('flowers');
    expect(seedSectionOf('kaj')).toBe('trees');
    expect(seedSectionOf('payiz')).toBe('trees');
    expect(seedSectionOf('bench')).toBe('decor');
    expect(seedSectionOf('flag')).toBe('keepsakes');
  });

  it('keeps the rare trees from those who may not pay in Zêr', () => {
    expect(seedShelf('trees', { ...adult, zerBuys: false }).open).not.toContain('payiz');
    expect(seedShelf('trees', adult).open).toContain('payiz');
  });

  it('shows the rest of the stall as closed through the first week, keepsakes aside', () => {
    const early = { days: 2, today: NEWROZ_PIECES_FROM, zerBuys: true };
    expect(seedShelf('flowers', early).open).toEqual(['daisies', 'tulips']);
    expect(seedShelf('flowers', early).locked).toContain('roses');
    expect(seedShelf('keepsakes', early).locked).toEqual([]);
  });
});
