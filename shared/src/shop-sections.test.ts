import { describe, expect, it } from 'vitest';
import { SHOP_SEEN_MOST, isShopView, pickShopSection, readSeen, shopSections, unseenByKind, withSeen } from './shop-sections.js';

const items = [
  { sku: 'bg-1', name: 'Daybreak', category: 'background' },
  { sku: 'ic-1', name: 'Deer', category: 'icon' },
  { sku: 'gift-1', name: 'Tea', category: 'gift' },
];

describe('shop sections', () => {
  it('leads with the offers, then each kind on sale in order, then bird and garden', () => {
    expect(shopSections(items, true)).toEqual(['offers', 'background', 'icon', 'sticker', 'birdGarden']);
    expect(shopSections(items, false)).toEqual(['background', 'icon', 'sticker', 'birdGarden']);
    expect(shopSections([], false)).toEqual(['birdGarden']);
  });

  it('opens the section asked for when there is one, an old kind link included, and otherwise the first', () => {
    const sections = shopSections(items, true);
    expect(pickShopSection('icon', sections)).toBe('icon');
    expect(pickShopSection('frame', sections)).toBe('offers');
    expect(pickShopSection(null, sections)).toBe('offers');
    expect(pickShopSection('nonsense', ['birdGarden'])).toBe('birdGarden');
  });

  it('knows the two views', () => {
    expect(isShopView('yours')).toBe(true);
    expect(isShopView('owned')).toBe(false);
  });
});

describe('new items', () => {
  it('marks nothing new on a first visit', () => {
    expect(unseenByKind(items, null)).toEqual({});
  });

  it('marks what was not seen before, by kind', () => {
    expect(unseenByKind(items, new Set(['bg-1']))).toEqual({ icon: ['ic-1'], sticker: ['gift-1'] });
    expect(unseenByKind(items, new Set(items.map((i) => i.sku)))).toEqual({});
  });

  it('keeps the newest seen ids and forgets the oldest past the cap', () => {
    expect(withSeen(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    const many = Array.from({ length: SHOP_SEEN_MOST }, (_, i) => `s${i}`);
    const next = withSeen(many, ['new']);
    expect(next).toHaveLength(SHOP_SEEN_MOST);
    expect(next[0]).toBe('s1');
    expect(next.at(-1)).toBe('new');
  });

  it('reads a stored list back, and anything broken as nothing remembered', () => {
    expect(readSeen('["a",1,"b"]')).toEqual(['a', 'b']);
    expect(readSeen('{')).toBeNull();
    expect(readSeen('{"a":1}')).toBeNull();
    expect(readSeen(null)).toBeNull();
  });
});
