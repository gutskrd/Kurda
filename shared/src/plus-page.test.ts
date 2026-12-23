import { describe, expect, it } from 'vitest';
import {
  MEMBERS_BOX_ZER_CENTS,
  PLUS_FROM,
  PLUS_PAGE_PLANS,
  PLUS_PLANS,
  POPULAR_PLAN,
  formatEuros,
  planAtMonthlyCents,
  planMonthlyCents,
  planSavingPercent,
  plusFirstPlan,
  plusFrom,
  plusPerkOrder,
  plusPitch,
  plusTrialReminderDay,
} from './plus.js';
import { PLUS_HERO_VIEW, plusHeroFigure, plusHeroSky } from './art/plus-hero.js';

const plan = (id: string) => PLUS_PLANS.find((p) => p.id === id)!;

describe('the Hevalo+ plans', () => {
  it('offers the year first, then the month and the family, and no longer the six months', () => {
    expect(PLUS_PAGE_PLANS).toEqual(['yearly', 'monthly', 'family']);
    expect(PLUS_PAGE_PLANS.every((id) => PLUS_PLANS.some((p) => p.id === id))).toBe(true);
  });

  it('opens on the family plan for those learning with others, and on the year for everyone else', () => {
    for (const reason of ['family', 'partner', 'children']) expect(plusFirstPlan(plusPitch(reason))).toBe('family');
    for (const reason of ['self', 'curious', null, undefined, 'something new']) expect(plusFirstPlan(plusPitch(reason))).toBe('yearly');
  });

  it('tells the family plan first to those learning together, taking Kurdish along first to everyone else, and the reason that opened the page before both', () => {
    expect(plusPerkOrder('together', null)).toEqual(['family', 'games', 'host', 'offline', 'box', 'royal', 'earn', 'streak']);
    expect(plusPerkOrder('own', null)).toEqual(['offline', 'games', 'host', 'box', 'royal', 'earn', 'streak', 'family']);
    expect(plusPerkOrder('together', 'host')).toEqual(['host', 'family', 'games', 'offline', 'box', 'royal', 'earn', 'streak']);
    expect(plusPerkOrder('own', plusFrom('offline'))[0]).toBe('offline');
    for (const order of [plusPerkOrder('own', 'host'), plusPerkOrder('together', 'offline')]) expect(new Set(order).size).toBe(8);
    expect(plusFrom('something')).toBeNull();
    expect(plusFrom(null)).toBeNull();
  });

  it('leads with the reason that fits the moment the page opened from, and keeps the usual order for the rest', () => {
    expect(plusPerkOrder('own', 'games')[0]).toBe('games');
    expect(plusPerkOrder('own', 'family')[0]).toBe('family');
    expect(plusPerkOrder('own', 'looks')[0]).toBe('royal');
    expect(plusPerkOrder('together', 'shop')[0]).toBe('box');
    expect(plusPerkOrder('together', 'week')[0]).toBe('streak');
    for (const from of ['letters', 'composer', 'vault', 'settings'] as const) expect(plusPerkOrder('together', from)).toEqual(plusPerkOrder('together', null));
    for (const from of PLUS_FROM) {
      expect(plusFrom(from)).toBe(from);
      expect(new Set(plusPerkOrder('own', from)).size).toBe(8);
    }
  });

  it('says what the box’s Zêr would cost to buy, and when a free week’s reminder comes', () => {
    expect(MEMBERS_BOX_ZER_CENTS).toBe(1000);
    expect(plusTrialReminderDay(new Date('2026-12-14T10:00:00Z')).toISOString()).toBe('2026-12-19T10:00:00.000Z');
  });

  it('lists the month, the popular year and the six months, then the family, at the prices in the money model', () => {
    expect(PLUS_PLANS.map((p) => [p.id, p.storeId, p.priceCents, p.months])).toEqual([
      ['monthly', 'app.hevalo.plus.monthly', 1249, 1],
      ['yearly', 'app.hevalo.plus.yearly', 7799, 12],
      ['halfyear', 'app.hevalo.plus.halfyear', 4699, 6],
      ['family', 'app.hevalo.family.yearly', 17999, 12],
    ]);
    expect(POPULAR_PLAN).toBe('yearly');
    expect(PLUS_PLANS.filter((p) => p.people === 1).every((p) => p.trialDays === 7)).toBe(true);
    expect(plan('family').people).toBe(6);
  });

  it('never prices a family below one person’s month', () => {
    expect(planMonthlyCents(plan('family'))).toBe(1500);
    expect(planMonthlyCents(plan('family'))).toBeGreaterThan(plan('monthly').priceCents);
  });

  it('works out the monthly figure, the crossed-out price and the saving honestly', () => {
    // 77.99 over twelve months is 6.4992, said as 6.50
    expect(planMonthlyCents(plan('yearly'))).toBe(650);
    expect(planMonthlyCents(plan('halfyear'))).toBe(783);
    expect(planMonthlyCents(plan('monthly'))).toBe(1249);
    expect(planAtMonthlyCents(plan('yearly'), plan('monthly'))).toBe(14988);
    // twelve months at 12.49 is 149.88, so 77.99 saves 47.96%, said as 47
    expect(planSavingPercent(plan('yearly'), plan('monthly'))).toBe(47);
    expect(planSavingPercent(plan('halfyear'), plan('monthly'))).toBe(37);
    expect(planSavingPercent(plan('monthly'), plan('monthly'))).toBe(0);
  });

  it('writes a price the way the reader’s language does, and falls back where the runtime does not know it', () => {
    expect(formatEuros(2999, 'en')).toBe('€29.99');
    expect(formatEuros(2999, 'de')).toMatch(/^29,99\s€$/);
    expect(formatEuros(250, 'not-a-locale-at-all-x')).toBe('€2.50');
  });
});

describe('the Hevalo+ picture', () => {
  const layers = [plusHeroSky(), plusHeroSky({ dark: true }), plusHeroFigure()];

  it('draws every layer on the one frame, so the apps can stack them', () => {
    for (const svg of layers) expect(svg).toContain(`viewBox="0 0 ${PLUS_HERO_VIEW.w} ${PLUS_HERO_VIEW.h}"`);
  });

  it('is the same picture every time, and hidden from screen readers, since the words beside it say it all', () => {
    expect(plusHeroSky({ dark: true })).toBe(plusHeroSky({ dark: true }));
    for (const svg of layers) expect(svg).toContain('aria-hidden="true"');
  });

  it('puts the deer and his gold crown on the hill, under a night sky by night and a morning by day', () => {
    expect(plusHeroFigure()).toContain('#f2b632');
    expect(plusHeroSky({ dark: true })).not.toBe(plusHeroSky());
    expect((plusHeroSky({ dark: true }).match(/<circle /g) ?? []).length).toBeGreaterThan(20);
    expect(plusHeroSky()).not.toContain('<circle ');
  });
});
