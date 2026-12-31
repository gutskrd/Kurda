import { describe, expect, it } from 'vitest';
import { PLUS_GIFT_CATEGORY, PLUS_GIFTS, PLUS_GIFTS_PER_DAY, type PlusGiftOffer } from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';
import type { ApiError } from '../lib/types';
import { confirmDetails, dayLeftNote, pickerError, plusError, plusFits, plusItem, plusShelf } from './picker';

// The key with what was put into it, so each case reads which message it chose and with what.
const t: Translate = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const fmt = (n: number): string => `#${n}`;
const refused = (code: string, details?: unknown): ApiError => ({ kind: 'client', code, message: code, details });

const MONTH = PLUS_GIFTS.find((g) => g.id === 'month')!;
const YEAR = PLUS_GIFTS.find((g) => g.id === 'year')!;
const offer = (over: Partial<PlusGiftOffer> = {}): PlusGiftOffer => ({ bag: [], hold: null, fits: ['month', 'year'], leftToday: 5, ...over });

describe('what a refused send says', () => {
  it('names the friend a Hevalo+ gift could not go to, and the day’s most from the server or the shared rule', () => {
    expect(plusError(refused('PLUS_GIFT_NOT_ALLOWED'), t, 'rojda')).toBe('gift.plus.error.notAllowed {"name":"rojda"}');
    expect(plusError(refused('PLUS_GIFT_DAY_LIMIT', { max: 3 }), t, 'rojda')).toBe('gift.plus.error.dayLimit {"count":"3"}');
    expect(plusError(refused('PLUS_GIFT_DAY_LIMIT'), t, 'rojda')).toBe(`gift.plus.error.dayLimit {"count":"${PLUS_GIFTS_PER_DAY}"}`);
    expect(plusError(refused('BAG_EMPTY'), t, 'rojda')).toBe('gift.plus.error.bagEmpty');
    expect(plusError(refused('INSUFFICIENT_FUNDS'), t, 'rojda')).toBeNull();
  });

  it('says the safeguards’ limits in Zêr, the month’s apart from one’s own, and leaves anything else to the general error', () => {
    expect(pickerError(refused('GIFT_OVER_LIMIT', { maxPrice: 150 }), t, fmt)).toBe('gift.error.overLimit {"zer":"#150"}');
    expect(pickerError(refused('GIFT_SPEND_LIMIT', { by: 'minor_month', left: 40 }), t, fmt)).toBe('gift.error.monthLimit {"zer":"#40"}');
    expect(pickerError(refused('GIFT_SPEND_LIMIT', { left: 40 }), t, fmt)).toBe('gift.error.ownLimit {"zer":"#40"}');
    expect(pickerError(refused('NOT_GIFTABLE'), t, fmt)).toBe('gift.error.unavailable');
    expect(pickerError(refused('SOMETHING_ELSE'), t, fmt)).toBeNull();
  });

  it('trusts a second confirmation only with its token and its total', () => {
    expect(confirmDetails({ confirmToken: 'c1', total: 2_000 })).toEqual({ confirmToken: 'c1', total: 2_000 });
    expect(confirmDetails({ confirmToken: 'c1' })).toBeNull();
    expect(confirmDetails({ total: 2_000 })).toBeNull();
    expect(confirmDetails(null)).toBeNull();
  });
});

describe('the Hevalo+ row', () => {
  it('shows a length from the bag entry where there is one, and from its own art where not', () => {
    const fromBag = plusItem(MONTH, { sku: MONTH.sku, name: 'Mehek', assetUrl: '/a.png', count: 1 });
    expect(fromBag).toMatchObject({ sku: MONTH.sku, name: 'Mehek', assetUrl: '/a.png', category: PLUS_GIFT_CATEGORY, price: 0 });
    expect(plusItem(YEAR, undefined).name).toBe(YEAR.name);
    expect(plusItem(YEAR, undefined).assetUrl).toMatch(/^\/cosmetics\//);
  });

  it('shows what is in the bag to anyone, what could be bought only to a buyer, and nothing on a post', () => {
    const bag = [{ sku: YEAR.sku, name: YEAR.name, assetUrl: null, count: 2 }];
    expect(plusShelf(offer({ bag }), false, false).map((p) => p.gift.id)).toEqual(['year']);
    expect(plusShelf(offer({ bag }), true, false).map((p) => p.gift.id)).toEqual(['month', 'year']);
    expect(plusShelf(offer({ bag, hold: 'full', fits: [] }), true, false).map((p) => p.gift.id)).toEqual(['year']);
    expect(plusShelf(offer({ bag }), true, true)).toEqual([]);
    expect(plusShelf(undefined, true, false)).toEqual([]);
  });

  it('lets a length go only while nothing holds the send and it fits', () => {
    expect(plusFits(offer({ fits: ['month'] }), 'month')).toBe(true);
    expect(plusFits(offer({ fits: ['month'] }), 'year')).toBe(false);
    expect(plusFits(offer({ hold: 'one_person', fits: [] }), 'month')).toBe(false);
    expect(plusFits(undefined, 'month')).toBe(false);
  });
});

describe('the day’s caps', () => {
  const nameOf = (id: string): string => ({ 'u-rojda': 'rojda', 'u-dilan': 'dilan' })[id] ?? '';

  it('says how few are left for one friend, and who of several is full', () => {
    expect(dayLeftNote([{ userId: 'u-rojda', left: 2, moreAt: null }], nameOf, t, fmt, 'en')).toBe('gift.day.few {"name":"rojda","count":"#2"}');
    const several = [
      { userId: 'u-rojda', left: 0, moreAt: null },
      { userId: 'u-dilan', left: 4, moreAt: null },
    ];
    expect(dayLeftNote(several, nameOf, t, fmt, 'en')).toBe('gift.day.someFull {"names":"rojda"}');
  });

  it('says from when a full friend may be given more, and nothing when there is plenty', () => {
    expect(dayLeftNote([{ userId: 'u-rojda', left: 0, moreAt: null }], nameOf, t, fmt, 'en')).toBe('gift.day.noneNoTime {"name":"rojda"}');
    const soon = [{ userId: 'u-rojda', left: 0, moreAt: new Date().toISOString() }];
    expect(dayLeftNote(soon, nameOf, t, fmt, 'en')).toMatch(/^gift\.day\.none \{"name":"rojda","time":"/);
    expect(dayLeftNote([{ userId: 'u-rojda', left: 9, moreAt: null }], nameOf, t, fmt, 'en')).toBeNull();
    expect(dayLeftNote([], nameOf, t, fmt, 'en')).toBeNull();
  });
});
