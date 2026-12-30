import { describe, expect, it } from 'vitest';
import {
  PLUS_FROM,
  PLUS_PAGE_PLANS,
  PLUS_PLANS,
  plusPerkOrder,
  plusPitch,
  plusTrialReminderDay,
} from './plus.js';

const plan = (id: string) => PLUS_PLANS.find((p) => p.id === id)!;

describe('the Hevalo+ plans', () => {
  it('offers the year first, then the month and the family, and no longer the six months', () => {
    expect(PLUS_PAGE_PLANS).toEqual(['yearly', 'monthly', 'family']);
    expect(PLUS_PAGE_PLANS.every((id) => PLUS_PLANS.some((p) => p.id === id))).toBe(true);
  });

  it('opens with learning together for those learning with others, and with taking Kurdish along for everyone else', () => {
    for (const reason of ['family', 'partner', 'children']) expect(plusPitch(reason)).toBe('together');
    for (const reason of ['self', 'curious', null, undefined, 'something new']) expect(plusPitch(reason)).toBe('own');
  });

  it('tells the family plan first to those learning together, taking Kurdish along first to everyone else, and the reason that opened the page before both', () => {
    expect(plusPerkOrder('together', null)).toEqual(['family', 'games', 'host', 'offline', 'book', 'box', 'royal', 'grounds', 'earn', 'streak']);
    expect(plusPerkOrder('own', null)).toEqual(['offline', 'book', 'games', 'host', 'box', 'royal', 'grounds', 'earn', 'streak', 'family']);
    expect(plusPerkOrder('together', 'host')).toEqual(['host', 'family', 'games', 'offline', 'book', 'box', 'royal', 'grounds', 'earn', 'streak']);
    expect(plusPerkOrder('own', 'offline')[0]).toBe('offline');
    for (const order of [plusPerkOrder('own', 'host'), plusPerkOrder('together', 'offline')]) expect(new Set(order).size).toBe(10);
  });

  it('leads with the reason that fits the moment the page opened from, and keeps the usual order for the rest', () => {
    expect(plusPerkOrder('own', 'games')[0]).toBe('games');
    expect(plusPerkOrder('own', 'family')[0]).toBe('family');
    expect(plusPerkOrder('own', 'looks')[0]).toBe('royal');
    expect(plusPerkOrder('together', 'shop')[0]).toBe('box');
    expect(plusPerkOrder('together', 'week')[0]).toBe('streak');
    expect(plusPerkOrder('own', 'chat')[0]).toBe('grounds');
    for (const from of ['letters', 'composer', 'vault', 'settings'] as const) expect(plusPerkOrder('together', from)).toEqual(plusPerkOrder('together', null));
    for (const from of PLUS_FROM) {
      expect(new Set(plusPerkOrder('own', from)).size).toBe(10);
    }
  });

  it('says when a free week’s reminder comes', () => {
    expect(plusTrialReminderDay(new Date('2026-12-14T10:00:00Z')).toISOString()).toBe('2026-12-19T10:00:00.000Z');
  });

  it('lists the month, the year and the six months, then the family, at the prices in the money model', () => {
    expect(PLUS_PLANS.map((p) => [p.id, p.storeId, p.priceCents, p.months])).toEqual([
      ['monthly', 'app.hevalo.plus.monthly', 599, 1],
      ['yearly', 'app.hevalo.plus.yearly', 3499, 12],
      ['halfyear', 'app.hevalo.plus.halfyear', 2099, 6],
      ['family', 'app.hevalo.family.yearly', 5499, 12],
    ]);
    expect(PLUS_PLANS.filter((p) => p.people === 1).every((p) => p.trialDays === 7)).toBe(true);
    expect(plan('family').people).toBe(6);
  });

  it('prices a family above one person’s year and far below two', () => {
    expect(plan('family').priceCents).toBeGreaterThan(plan('yearly').priceCents);
    expect(plan('family').priceCents).toBeLessThan(plan('yearly').priceCents * 2);
  });
});
