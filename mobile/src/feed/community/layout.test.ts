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

  it('ends a few on their own level too', () => {
    const [few, ...others] = layOut(items(MIXED.slice(0, 4)), { ...PAGE, cards: 4 });
    const ends = [0, 1].map((side) => few!.cards.filter((_, i) => i % 2 === side).reduce((end, card) => Math.max(end, card.y + card.picture + footOf(card.lines, 1)), 0));
    expect(ends[0]).toBeCloseTo(ends[1]!);
    expect(others).toEqual([]);
  });

  describe('when cards are turned down', () => {
    const laid = (gone: string[], from = MIXED) => layOut(items(from), { ...PAGE, out: (item) => gone.includes(item.post.id) });
    const at = (blocks: ReturnType<typeof laid>, id: string) => blocks.flatMap((b) => b.cards).find((c) => c.item.post.id === id)!;
    const ends = (block: ReturnType<typeof laid>[number]) =>
      [EDGE, EDGE + (390 - 2 * EDGE - BETWEEN) / 2 + BETWEEN].map((x) => Math.max(0, ...block.cards.filter((c) => c.x === x).map((c) => c.y + c.picture + footOf(c.lines, 1) + UNDER)));

    it('closes up the block they stood in, level again, and moves no card across', () => {
      const before = laid([]);
      const after = laid(['p2']);
      expect(after[0]!.cards.map((c) => c.item.post.id)).toEqual(['p0', 'p1', 'p3', 'p4', 'p5']);
      for (const id of ['p0', 'p1', 'p3', 'p4', 'p5', 'p6', 'p13']) expect(at(after, id).x).toBe(at(before, id).x);
      expect(ends(after[0]!)[0]).toBeCloseTo(ends(after[0]!)[1]!);
      expect(after[1]!.top).toBeCloseTo(after[0]!.height);
    });

    it('deals the rest out again when one column would be left short', () => {
      const [first] = laid(['p0', 'p2']);
      expect(first!.cards.map((c) => [c.item.post.id, c.x === EDGE])).toEqual([
        ['p1', true],
        ['p3', false],
        ['p4', true],
        ['p5', false],
      ]);
    });

    it('gives the last card of a block the whole width, and a block with none no room', () => {
      const [first, second] = laid(['p0', 'p1', 'p2', 'p3', 'p4']);
      expect(first!.cards).toHaveLength(1);
      expect(first!.cards[0]!.width).toBe(390 - 2 * EDGE);
      expect(first!.cards[0]!.picture).toBeLessThanOrEqual(Math.round(first!.cards[0]!.width * 0.75));
      expect(second!.top).toBeCloseTo(first!.height);
      expect(laid(['p0', 'p1', 'p2', 'p3', 'p4', 'p5'])[0]).toMatchObject({ height: 0, cards: [] });
    });

    it('keeps the end of the list on the first side', () => {
      const last = laid(['p12'])[2]!;
      expect(last.cards).toHaveLength(1);
      expect(last.cards[0]!.x).toBe(EDGE);
      expect(last.cards[0]!.width).toBeLessThan(200);
    });

    it('never takes from words the room they need', () => {
      const short = written('w1', { title: null, excerpt: 'Dest dest dişo, dest rû dişo.' });
      const from = [pictured('a', 900, 1200), short, pictured('b', 900, 1200), pictured('c', 900, 1200), pictured('d', 900, 900), pictured('e', 900, 1200)];
      for (const gone of [[], ['a'], ['a', 'b'], ['b', 'c']]) {
        const card = at(laid(gone, from), 'w1');
        expect(card.picture).toBeGreaterThanOrEqual(card.width * 0.92);
      }
    });

    it('never cuts a picture to a strip', () => {
      const tallLeft = Array.from({ length: 6 }, (_, i) => pictured(`q${i}`, 900, i % 2 ? 500 : 1500));
      for (const gone of [['q1'], ['q1', 'q3'], ['q0', 'q3', 'q5'], ['q1', 'q2', 'q5']]) {
        for (const card of laid(gone, tallLeft)[0]!.cards) {
          expect(card.picture).toBeGreaterThanOrEqual(card.width * 0.5);
          expect(card.picture).toBeLessThanOrEqual(card.width * 1.6);
        }
      }
    });
  });

  it('gives very large letters one column, and the room their lines take', () => {
    const [block] = layOut(items(MIXED), { ...PAGE, columns: 1, letters: 1.35 });
    expect(new Set(block!.cards.map((c) => c.x))).toEqual(new Set([EDGE]));
    expect(block!.cards[0]!.width).toBe(390 - 2 * EDGE);
    expect(footOf(2, 1.35)).toBeGreaterThan(footOf(2, 1));
  });
});
