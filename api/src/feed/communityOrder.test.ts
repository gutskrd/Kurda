/** The Community grid's order worked out in code: what stands forward, what stands back, and how the cards are spread. */
import { describe, expect, it } from 'vitest';
import { COMMUNITY_CARDS, cutPool, lately, layOutCommunity, type PoolPost, type ReaderPost } from './communityOrder.js';
import type { Pulse } from './homeOrder.js';

const NOW = Date.UTC(2026, 11, 25);
const DAY = 86_400_000;
const PULSE: Pulse = { normal: { written: 0.25, pictured: 0.25 }, postsPerDay: 10, dailyReaders: 100 };
const NOTHING = { likes: 0, saves: 0, reposts: 0, commenters: 0, answered: 0, votes: 0, refused: 0, reports: 0 };
const KINDS = ['gotin', 'poem', 'wene', 'story'];

let made = 0;
const post = (over: Partial<PoolPost> = {}): PoolPost => {
  made += 1;
  return { id: `p${made}`, author: `a${made}`, kind: KINDS[made % 4]!, group: 'written', at: NOW - 3 * DAY, seen: 100, newcomer: false, tags: [], ...NOTHING, likes: 25, ...over };
};
const many = (n: number, over: (i: number) => Partial<PoolPost> = () => ({})): PoolPost[] => Array.from({ length: n }, (_, i) => post(over(i)));
/** The reader sees every post, but for what `over` says of one. */
const reads = (posts: PoolPost[], over: Record<string, Partial<ReaderPost>> = {}): Map<string, ReaderPost> =>
  new Map(posts.map((p) => [p.id, { id: p.id, near: false, met: false, kept: 1, roll: 0, taste: 1, ...over[p.id] }]));
/** Even numbers that are the same on every run. */
const seeded = (seed: number) => (): number => {
  seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
  return seed / 4_294_967_296;
};
/** Where a post stands on average over many openings. */
const place = (posts: PoolPost[], reader: Map<string, ReaderPost>, id: string): number => {
  let sum = 0;
  for (let i = 0; i < 200; i++) sum += layOutCommunity(posts, reader, PULSE, NOW, seeded(i * 7919 + 1)).indexOf(id);
  return sum / 200;
};

describe('the Community order', () => {
  it('puts what was met well before what was not, and lets it last for weeks', () => {
    const [good, plain] = [post({ likes: 60 }), post({ likes: 5 })];
    expect(lately(good, PULSE, NOW)).toBeGreaterThan(2 * lately(plain, PULSE, NOW));
    const old = { ...good, at: NOW - 13 * DAY };
    expect(lately(old, PULSE, NOW)).toBeCloseTo(lately(good, PULSE, NOW) / 2);
    expect(lately(old, PULSE, NOW)).toBeGreaterThan(lately(plain, PULSE, NOW));
  });

  it('sets back whom the reader follows and what they have met, and new members forward', () => {
    const posts = many(30);
    const id = posts[7]!.id;
    const plain = place(posts, reads(posts), id);
    expect(place(posts, reads(posts, { [id]: { near: true } }), id)).toBeGreaterThan(plain + 5);
    expect(place(posts, reads(posts, { [id]: { met: true } }), id)).toBeGreaterThan(plain + 10);
    const welcomed = posts.map((p) => (p.id === id ? { ...p, newcomer: true } : p));
    expect(place(welcomed, reads(welcomed), id)).toBeLessThan(plain - 1);
  });

  it('leaves out what the reader may not see and what their own marks leave out', () => {
    const posts = many(4);
    const reader = reads(posts, { [posts[1]!.id]: { kept: 0.5, roll: 0.6 }, [posts[2]!.id]: { kept: 0.5, roll: 0.4 } });
    reader.delete(posts[0]!.id);
    expect(layOutCommunity(posts, reader, PULSE, NOW, seeded(1)).sort()).toEqual([posts[2]!.id, posts[3]!.id].sort());
  });

  it('is never quite the same grid, and changes most among posts few have seen', () => {
    const posts = many(24);
    const orders = [1, 2, 3].map((s) => layOutCommunity(posts, reads(posts), PULSE, NOW, seeded(s)).join());
    expect(new Set(orders).size).toBe(3);
    const spread = (seen: number): number => {
      const [one, ...rest] = many(24, () => ({ seen, likes: Math.round(seen / 4) }));
      const all = [one!, ...rest];
      const at = Array.from({ length: 60 }, (_, i) => layOutCommunity(all, reads(all), PULSE, NOW, seeded(i + 1)).slice(0, 6).includes(one!.id));
      return at.filter(Boolean).length;
    };
    expect(spread(20)).toBeGreaterThan(0);
    // One everybody knows to be good is nearly always in front, however the draw falls.
    const known = [post({ seen: 2000, likes: 1200 }), ...many(23, () => ({ seen: 2000, likes: 500 }))];
    for (let s = 1; s <= 20; s++) expect(layOutCommunity(known, reads(known), PULSE, NOW, seeded(s)).indexOf(known[0]!.id)).toBeLessThan(3);
  });

  it('shows a person once in twelve cards, and no more than three of a kind in six', () => {
    const posts = many(60, (i) => ({ author: `w${i % 30}`, kind: i % 3 === 0 ? 'poem' : 'wene', likes: 60 - i }));
    const order = layOutCommunity(posts, reads(posts), PULSE, NOW, seeded(3)).map((id) => posts.find((p) => p.id === id)!);
    expect(order).toHaveLength(60);
    order.slice(0, 24).forEach((p, i) => expect(order.slice(Math.max(0, i - 11), i).map((q) => q.author)).not.toContain(p.author));
    for (let i = 0; i + 6 <= 24; i++) expect(order.slice(i, i + 6).filter((p) => p.kind === 'wene').length).toBeLessThanOrEqual(3);
  });

  it('gives one place in six to a new post few have seen, but not to one the reader has met or turned down the like of', () => {
    const known = many(40, () => ({ likes: 60 }));
    const few = post({ seen: 2, likes: 0, at: NOW - DAY });
    const old = post({ seen: 2, likes: 0, at: NOW - 20 * DAY });
    const posts = [...known, few, old];
    const at = (over: Partial<ReaderPost>): number => layOutCommunity(posts, reads(posts, { [few.id]: over }), PULSE, NOW, () => 0.75).indexOf(few.id);
    expect(at({})).toBe(3);
    expect(at({ met: true })).toBeGreaterThan(20);
    expect(at({ kept: 0.4, roll: 0.1 })).toBeGreaterThan(20);
    expect(layOutCommunity(posts, reads(posts), PULSE, NOW, () => 0.75).indexOf(old.id)).toBeGreaterThan(20);
  });

  it('brings what the reader likes a little further forward', () => {
    const posts = many(24);
    const at = (taste: number): number => layOutCommunity(posts, reads(posts, { [posts[12]!.id]: { taste } }), PULSE, NOW, () => 0.75).indexOf(posts[12]!.id);
    expect(at(1.3)).toBeLessThan(at(1));
  });

  it('ends after a grid’s worth, and still ends where one person wrote everything', () => {
    const posts = many(COMMUNITY_CARDS + 30);
    expect(layOutCommunity(posts, reads(posts), PULSE, NOW, seeded(5))).toHaveLength(COMMUNITY_CARDS);
    const one = many(9, () => ({ author: 'one', kind: 'poem' }));
    expect(layOutCommunity(one, reads(one), PULSE, NOW, seeded(5))).toHaveLength(9);
  });

  it('keeps the best of everything for the readers to be dealt from, and enough of a rare kind and of what few have seen', () => {
    const all = [...many(700, () => ({ kind: 'wene' })), ...many(150, () => ({ kind: 'poem', likes: 0 })), ...many(140, () => ({ kind: 'wene', likes: 0, seen: 24 }))];
    const pool = cutPool(all, PULSE, NOW);
    expect(pool.filter((p) => p.kind === 'poem')).toHaveLength(100);
    expect(pool.filter((p) => p.seen < 25)).toHaveLength(100);
    expect(pool.length).toBe(700);
    // A rare tag has its own grid too, though its posts are not among the best.
    const tagged = [...many(700, () => ({ kind: 'wene' })), ...many(130, () => ({ kind: 'wene', likes: 0, tags: ['music'] }))];
    expect(cutPool(tagged, PULSE, NOW).filter((p) => p.tags.includes('music'))).toHaveLength(100);
  });
});
