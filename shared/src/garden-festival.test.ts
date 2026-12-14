import { describe, expect, it } from 'vitest';
import { NEWROZ_PIECES_FROM, keepsakesDue, newrozFirePicture, newrozOn, newrozStart, soldOn, type GardenKey } from './index.js';

describe('Newroz in the garden', () => {
  it('gathers the wood from the 14th, lights the fire on the 20th and lets it glow until the 27th', () => {
    expect(newrozOn('2027-03-13')).toBeNull();
    expect(newrozOn('2027-03-14')).toEqual({ year: 2027, stage: 0 });
    expect(newrozOn('2027-03-19')).toEqual({ year: 2027, stage: 0 });
    expect(newrozOn('2027-03-20')).toEqual({ year: 2027, stage: 1 });
    expect(newrozOn('2027-03-21')).toEqual({ year: 2027, stage: 1 });
    expect(newrozOn('2027-03-22')).toEqual({ year: 2027, stage: 2 });
    expect(newrozOn('2027-03-27')).toEqual({ year: 2027, stage: 2 });
    expect(newrozOn('2027-03-28')).toBeNull();
    expect(newrozOn('2027-04-20')).toBeNull();
    expect(newrozOn('2028-03-20')).toEqual({ year: 2028, stage: 1 });
  });

  it('names the fire’s pictures and the day each year’s gardens are counted from', () => {
    expect([0, 1, 2].map((s) => newrozFirePicture(s as 0 | 1 | 2))).toEqual(['newroz-0', 'newroz-1', 'newroz-2']);
    expect(newrozStart(2027)).toBe('2027-03-14');
  });

  it('gives the fire bowl for a lesson during Newroz, once', () => {
    const held = new Set<GardenKey>(['flag', 'sunStone', 'awardCup', 'kilim', 'appleCup']);
    expect(keepsakesDue(held, { newroz: false })).toEqual([]);
    expect(keepsakesDue(held, { newroz: true })).toEqual(['fireBowl']);
    expect(keepsakesDue(new Set<GardenKey>([...held, 'fireBowl']), { newroz: true })).toEqual([]);
  });

  it('sells the anvil and the dahol from the first Newroz on, and everything else always', () => {
    expect(soldOn('anvil', '2027-03-13')).toBe(false);
    expect(soldOn('dahol', NEWROZ_PIECES_FROM)).toBe(true);
    expect(soldOn('anvil', '2031-11-02')).toBe(true);
    expect(soldOn('anvil', undefined)).toBe(false);
    expect(soldOn('bench', undefined)).toBe(true);
  });
});
