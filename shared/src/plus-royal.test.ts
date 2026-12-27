import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MEMBERS_BOX_ITEMS, PLUS_ONLY_SKUS, PLUS_RING, isPlusOnly } from './plus.js';

describe('the royal set', () => {
  it('is the crown ring and royal velvet', () => {
    expect(PLUS_ONLY_SKUS).toEqual(['frame-plus-tac', 'bg-plus-qedife']);
  });

  it('has its ring on the site where the Hevalo+ page takes them from', () => {
    expect(existsSync(fileURLToPath(new URL(`../../web/public${PLUS_RING}`, import.meta.url)))).toBe(true);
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
