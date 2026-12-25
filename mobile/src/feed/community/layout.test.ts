import { describe, expect, it } from 'vitest';
import { written } from '../testing/written';
import type { FeedItem } from '../types';
import { BETWEEN, BLOCK, EDGE, UNDER, footOf, layOut, shapeOf, wordsUnder } from './layout';

const PAGE = { width: 390, columns: 2 as const, letters: 1, rtl: false };
const pictured = (id: string, width: number, height: number, title: string | null = null): FeedItem =>
  written(id, { targetType: 'image', kind: 'wene', title, excerpt: null, images: [{ url: `https://p.example/${id}.jpg`, alt: null, width, height }] });
const items = (posts: FeedItem[]) => posts.map((post) => ({ key: post.key, post }));
/** Pictures of every shape, some with words. */
const MIXED = Array.from({ length: 14 }, (_, i) => pictured(`p${i}`, 900, [1200, 900, 600][i % 3]!, i % 2 ? 'Çiyayên me di biharê de pir bedew in' : null));

describe('the Community grid’s layout', () => {
  it('gives a picture the shape nearest its own, and words the height they need', () => {
    expect(shapeOf(pictured('a', 900, 1600))).toBeCloseTo(4 / 3);
    expect(shapeOf(pictured('b', 1000, 1000))).toBe(1);
    expect(shapeOf(pictured('c', 1600, 900))).toBe(3 / 4);
    expect(shapeOf(written('d', { title: null, excerpt: 'Roj baş!' }))).toBe(1);
    expect(shapeOf(written('e', { title: null, excerpt: 'Ez her roj hinekî Kurdî dixwînim, û hêdî hêdî ez gotinên dapîra xwe fêm dikim.' }))).toBeCloseTo(4 / 3);
  });

  it('prints words under a picture only: a sheet of paper says its own', () => {
    expect(wordsUnder(pictured('a', 9, 9, 'Bihar'))).toBe('Bihar');
    expect(wordsUnder(written('b', { title: 'Bihar' }))).toBeNull();
  });

  it('reads left and right in turn, and right to left from the right', () => {
    const [first] = layOut(items(MIXED), PAGE);
    const wide = (390 - 2 * EDGE - BETWEEN) / 2;
    expect(first!.cards.map((c) => c.x)).toEqual([0, 1, 0, 1, 0, 1].map((side) => EDGE + side * (wide + BETWEEN)));
    const [mirrored] = layOut(items(MIXED), { ...PAGE, rtl: true });
    expect(mirrored!.cards[0]!.x).toBe(EDGE + wide + BETWEEN);
  });

  it('ends both columns of a full block level, and lays no card over another', () => {
    const blocks = layOut(items(MIXED), PAGE);
    expect(blocks.map((b) => b.cards.length)).toEqual([BLOCK, BLOCK, 2]);
    let top = 0;
    for (const block of blocks) {
      expect(block.top).toBeCloseTo(top);
      top += block.height;
      const ends = [0, 1].map((side) => {
        const column = block.cards.filter((_, i) => i % 2 === side);
        return column.reduce((end, card) => {
          expect(card.y).toBeCloseTo(end);
          return card.y + card.picture + footOf(card.lines, 1) + UNDER;
        }, 0);
      });
      if (block.cards.length === BLOCK) expect(ends[0]).toBeCloseTo(ends[1]!);
      expect(block.height).toBeCloseTo(Math.max(...ends));
    }
  });

  it('gives very large letters one column, and the room their lines take', () => {
    const [block] = layOut(items(MIXED), { ...PAGE, columns: 1, letters: 1.35 });
    expect(new Set(block!.cards.map((c) => c.x))).toEqual(new Set([EDGE]));
    expect(block!.cards[0]!.width).toBe(390 - 2 * EDGE);
    expect(footOf(2, 1.35)).toBeGreaterThan(footOf(2, 1));
  });
});
