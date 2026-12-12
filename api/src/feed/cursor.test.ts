import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, type FeedCursor } from './cursor.js';

const ID = '3f2a8c1e-7b4d-4e9a-9c2f-1a2b3c4d5e6f';

describe('feed cursor', () => {
  it('comes back as it went out, for the orders it continues', () => {
    const cases: Array<[FeedCursor, 'foryou' | 'newest' | 'oldest' | 'popular' | 'discussed']> = [
      [{ k: 't', at: '2026-12-11T20:48:08.377363Z', id: ID }, 'newest'],
      [{ k: 't', at: '2026-12-11T20:48:08.377363Z', id: ID }, 'oldest'],
      [{ k: 't', at: '2026-12-11T20:48:08Z', id: ID }, 'foryou'],
      [{ k: 'r', as: '2026-12-11T20:48:08.377Z', s: 0.123456789012345, id: ID }, 'foryou'],
      [{ k: 'n', n: 30 }, 'popular'],
      [{ k: 'n', n: 0 }, 'discussed'],
    ];
    for (const [cursor, sort] of cases) expect(decodeCursor(encodeCursor(cursor), sort)).toEqual(cursor);
  });

  it('keeps a score exactly, so the next page starts just below it', () => {
    const s = 0.1 + 0.2;
    const back = decodeCursor(encodeCursor({ k: 'r', as: '2026-12-11T20:48:08.377Z', s, id: ID }), 'foryou');
    expect(back?.k === 'r' && back.s).toBe(s);
  });

  it('refuses a cursor from another order', () => {
    expect(decodeCursor(encodeCursor({ k: 'n', n: 10 }), 'newest')).toBeNull();
    expect(decodeCursor(encodeCursor({ k: 'r', as: '2026-12-11T20:48:08.377Z', s: 1, id: ID }), 'newest')).toBeNull();
    expect(decodeCursor(encodeCursor({ k: 't', at: '2026-12-11T20:48:08Z', id: ID }), 'popular')).toBeNull();
  });

  it('refuses what is not a cursor', () => {
    expect(decodeCursor('not base64 json', 'newest')).toBeNull();
    expect(decodeCursor(Buffer.from('{"k":"t","at":"yesterday","id":"x"}').toString('base64url'), 'newest')).toBeNull();
    expect(decodeCursor(Buffer.from('{"k":"n","n":-1}').toString('base64url'), 'popular')).toBeNull();
    expect(decodeCursor(Buffer.from('[]').toString('base64url'), 'newest')).toBeNull();
  });
});
