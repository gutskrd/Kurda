import { describe, expect, it } from 'vitest';
import { MEMBERS_BOX_ITEMS, PLUS_ONLY_SKUS, PLUS_TAG_SKU, isPlusOnly } from './plus.js';

describe('the royal set', () => {
  it('is the crown, the emerald ring, royal velvet and the gold Hevalo+ tag', () => {
    expect(PLUS_ONLY_SKUS).toEqual(['icon-plus-tac', 'frame-plus-tac', 'bg-plus-qedife', 'tag-plus']);
    expect(PLUS_ONLY_SKUS).toContain(PLUS_TAG_SKU);
  });

  it('is never put in the members’ box, which gives things to keep', () => {
    for (const sku of MEMBERS_BOX_ITEMS) expect(isPlusOnly(sku), sku).toBe(false);
  });

  it('knows its own pieces and nothing else', () => {
    expect(isPlusOnly('frame-plus-tac')).toBe(true);
    expect(isPlusOnly('tag-heval')).toBe(false);
    expect(isPlusOnly(null)).toBe(false);
    expect(isPlusOnly(undefined)).toBe(false);
  });
});
