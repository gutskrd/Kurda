/** Home's order worked out in code: the score of one post, and how the pages are set one after another. */
import { describe, expect, it } from 'vitest';
import {
  AUTHOR_APART,
  actPoints,
  halfLife,
  homeScore,
  keptShare,
  layOut,
  missingViews,
  normalOf,
  quality,
  taste,
  type HomeCandidate,
  type Pulse,
} from './homeOrder.js';

const PULSE: Pulse = { normal: { written: 0.25, pictured: 0.25 }, postsPerDay: 10, dailyReaders: 100 };
const NOTHING = { likes: 0, saves: 0, reposts: 0, commenters: 0, answered: 0, votes: 0, refused: 0, reports: 0 };

let made = 0;
const post = (over: Partial<HomeCandidate> = {}): HomeCandidate => {
  made += 1;
  return {
    id: `00000000-0000-4000-8000-${String(made).padStart(12, '0')}`,
    author: `author-${made}`,
    kind: ['gotin', 'poem', 'wene'][made % 3]!,
    group: 'written',
    hours: 72,
    seen: 0,
    own: false,
    friend: false,
    followed: false,
    repostedBy: null,
    circle: false,
    newcomer: false,
    before: null,
    turnedAuthor: 0,
    turnedKind: 0,
    turnedTag: 0,
    likedTag: 0,
    less: false,
    roll: 0,
    ...NOTHING,
    ...over,
  };
};
const many = (n: number, over: (i: number) => Partial<HomeCandidate> = () => ({})): HomeCandidate[] => Array.from({ length: n }, (_, i) => post(over(i)));

describe('a post’s score', () => {
  it('counts each act by what it says', () => {
    expect(actPoints({ likes: 1, saves: 1, reposts: 1, commenters: 1, answered: 1, votes: 1, refused: 0, reports: 0 })).toBe(8.5);
    expect(actPoints({ ...NOTHING, refused: 1, reports: 1 })).toBe(-9);
  });

  it('lifts a post a little for the tags its reader likes, however much they like them', () => {
    expect(taste(post())).toBe(1);
    expect(taste(post({ likedTag: 6 }))).toBeCloseTo(1.15);
    expect(taste(post({ likedTag: 500 }))).toBeCloseTo(1.3);
    expect(taste(post({ likedTag: 500, own: true }))).toBe(1);
    expect(homeScore(post({ likedTag: 6 }), PULSE)).toBeCloseTo(1.15 * homeScore(post(), PULSE));
    // A friend’s post still comes before a stranger’s about what the reader likes best.
    expect(homeScore(post({ friend: true, followed: true }), PULSE)).toBeGreaterThan(homeScore(post({ likedTag: 500 }), PULSE));
  });

  it('starts an unseen post at normal, and moves it by how well it was met for how many saw it', () => {
    expect(quality(post(), 0.25)).toBe(1);
    // As well met as is normal, however many saw it.
    expect(quality(post({ seen: 100, likes: 25 }), 0.25)).toBe(1);
    // The same ten hearts say more when twenty saw it than when a hundred did.
    expect(quality(post({ seen: 20, likes: 10 }), 0.25)).toBeGreaterThan(quality(post({ seen: 100, likes: 10 }), 0.25));
    expect(quality(post({ seen: 1000 }), 0.25)).toBe(0.4);
    expect(quality(post({ seen: 100, likes: 100, saves: 100 }), 0.25)).toBe(2.5);
  });

  it('takes one person’s no as their taste, and many as a bad post', () => {
    const liked = { likes: 6, seen: 25 };
    expect(quality(post({ ...liked, refused: 1 }), 0.25)).toBeGreaterThan(0.85 * quality(post(liked), 0.25));
    // Four of a hundred is still taste; four of twenty-five is not.
    expect(quality(post({ seen: 100, likes: 25, refused: 4 }), 0.25)).toBeGreaterThan(0.8);
    expect(quality(post({ ...liked, refused: 4 }), 0.25)).toBe(0.4);
  });

  it('takes whoever acted on a post to have seen it, for posts older than the counting', () => {
    expect(quality(post({ seen: 0, likes: 40 }), 0.25)).toBe(quality(post({ seen: 40, likes: 40 }), 0.25));
  });

  it('halves with age, sooner the more is posted', () => {
    expect([10, 49.9, 50, 1000, 1001].map(halfLife)).toEqual([48, 48, 24, 24, 12]);
    expect(homeScore(post({ hours: 0 }), PULSE)).toBe(1);
    expect(homeScore(post({ hours: 48 }), PULSE)).toBe(0.5);
  });

  it('brings friends nearest, then whom the reader follows, then a learning circle, and a new member a little', () => {
    const at = (over: Partial<HomeCandidate>) => homeScore(post({ hours: 0, ...over }), PULSE);
    expect(at({ friend: true })).toBe(2);
    expect(at({ friend: true, circle: true })).toBe(2);
    expect(at({ followed: true, circle: true })).toBe(1.6);
    expect(at({ circle: true })).toBe(1.3);
    expect(at({ newcomer: true })).toBe(1.25);
    // What a friend passed on comes after what one wrote.
    expect(at({ repostedBy: 'friend' })).toBe(1.6);
    expect(at({ repostedBy: 'friend', friend: true })).toBe(2);
  });

  it('takes a sane normal until there is something to go by', () => {
    expect(normalOf(0, 0)).toBe(0.25);
    expect(normalOf(5000, 10_000)).toBeCloseTo(0.5, 1);
    expect(normalOf(-5000, 10_000)).toBe(0.02);
  });
});

describe('the first views every new post is owed', () => {
  it('is a tenth of the day’s readers, 25 at most, and twice that for a member’s first three posts', () => {
    const owed = (before: number, dailyReaders: number) => missingViews(post({ hours: 1, before }), { ...PULSE, dailyReaders });
    expect([owed(3, 0), owed(3, 100), owed(3, 5000)]).toEqual([1, 10, 25]);
    expect([owed(0, 100), owed(2, 5000)]).toEqual([20, 50]);
  });

  it('ends when it was seen enough, after two days, and is never owed to the reader’s own or a post without one', () => {
    expect(missingViews(post({ hours: 1, before: 3, seen: 10 }), PULSE)).toBe(0);
    expect(missingViews(post({ hours: 49, before: 3 }), PULSE)).toBe(0);
    expect(missingViews(post({ hours: 1, before: 3, own: true }), PULSE)).toBe(0);
    expect(missingViews(post({ hours: 1, before: null }), PULSE)).toBe(0);
  });
});

describe('Home laid out', () => {
  it('shows every post once, best first where no rule says otherwise', () => {
    const posts = many(12, (i) => ({ hours: i * 5, kind: `kind-${i}` }));
    expect(layOut([...posts].reverse(), PULSE)).toEqual(posts);
    expect(layOut([], PULSE)).toEqual([]);
    expect(layOut(many(30), PULSE, 7)).toHaveLength(7);
  });

  it('opens with the best friend’s post, though a stranger’s stands higher', () => {
    const loved = post({ hours: 0, seen: 30, likes: 30 });
    const [older, newer] = [post({ friend: true, hours: 100 }), post({ friend: true, hours: 60 })];
    const out = layOut([loved, older, newer], PULSE);
    expect(out[0]).toBe(newer);
    expect(out[1]).toBe(loved);
  });

  it('does not take the reader’s own post for a friend’s', () => {
    const [own, friend] = [post({ own: true, hours: 0 }), post({ friend: true, hours: 90 })];
    expect(layOut([own, friend], PULSE)).toEqual([friend, own]);
  });

  it('shows a person at most once in any eight pages while there is somebody else', () => {
    const out = layOut([...many(10, () => ({ author: 'busy', hours: 0 })), ...many(60)], PULSE);
    const at = out.flatMap((p, i) => (p.author === 'busy' ? [i] : []));
    expect(at).toHaveLength(10);
    // The last few of theirs come when only they are left.
    for (let i = 1; i < at.length && at[i]! < 60; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(AUTHOR_APART);
  });

  it('still shows everything when only a few people post, taking turns', () => {
    const out = layOut(many(9, (i) => ({ author: ['a', 'b', 'c'][i % 3], hours: i < 3 ? 1 : 50, kind: `kind-${i}` })), PULSE);
    expect(out).toHaveLength(9);
    for (let i = 1; i < out.length; i++) expect(out[i]!.author).not.toBe(out[i - 1]!.author);
  });

  it('never has three of a kind in a row while there is another', () => {
    const out = layOut([...many(30, () => ({ kind: 'wene', hours: 0 })), ...many(15, () => ({ kind: 'poem', hours: 200 }))], PULSE);
    for (let i = 2; i < 45; i++) expect(new Set(out.slice(i - 2, i + 1).map((p) => p.kind)).size, `pages ${i - 2} to ${i}`).toBeGreaterThan(1);
  });

  it('keeps friends to between three and six in ten', () => {
    const count = (friends: number, friendHours: number) => {
      const out = layOut([...many(friends, () => ({ friend: true, hours: friendHours })), ...many(100)], PULSE);
      return [0, 1, 2].map((t) => out.slice(t * 10, t * 10 + 10).filter((p) => p.friend).length);
    };
    expect(count(60, 0)).toEqual([6, 6, 6]);
    // Friends’ old posts, which no stranger’s would give way to.
    expect(count(60, 300)).toEqual([3, 3, 3]);
  });

  it('gives the fifth place of ten to the new post furthest from its first views', () => {
    const [seenSome, seenNone, old] = [post({ hours: 20, before: 3, seen: 8 }), post({ hours: 20, before: 3 }), post({ hours: 60, before: null })];
    // Everyone else’s posts are loved, so nothing but the guarantee brings these up.
    const out = layOut([seenSome, seenNone, old, ...many(40, () => ({ hours: 0, seen: 50, likes: 50 }))], PULSE);
    expect(out[4]).toBe(seenNone);
    expect(out[14]).toBe(seenSome);
    expect(out.indexOf(old)).toBeGreaterThan(30);
  });

  it('takes a post of the last day first for that place, and one of the day before when there is none', () => {
    const [today, yesterday] = [post({ hours: 23, before: 3, seen: 9 }), post({ hours: 40, before: 3 })];
    const loved = many(40, () => ({ hours: 0, seen: 50, likes: 50 }));
    const out = layOut([today, yesterday, ...loved], PULSE);
    expect([out[4], out[14]]).toEqual([today, yesterday]);
  });

  it('keeps the other rules at that place: not the person or the kind just shown', () => {
    const kinds = ['wene', 'gotin', 'poem', 'poem'];
    const loved = many(40, (i) => ({ author: i === 0 ? 'x' : `loved-${i}`, hours: 0, seen: 50, likes: 50, kind: kinds[i] ?? 'story' }));
    const again = post({ author: 'x', hours: 20, before: 0, kind: 'gotin' });
    const third = post({ hours: 20, before: 0, kind: 'poem' });
    const someone = post({ hours: 20, before: 3, seen: 9, kind: 'gotin' });
    expect(layOut([...loved, again, third, someone], PULSE)[4]).toBe(someone);
  });

  it('is the same however the posts are handed to it', () => {
    const posts = many(80, (i) => ({ author: `a${i % 9}`, hours: i % 7, friend: i % 4 === 0, before: i % 5 === 0 ? 1 : null }));
    expect(layOut([...posts].reverse(), PULSE)).toEqual(layOut(posts, PULSE));
  });
});

describe('what the reader turned down', () => {
  const share = (over: Partial<HomeCandidate>): number => Math.round(100 * keptShare(post(over)));

  it('leaves out a share of that author’s posts, and a little of the kind’s, and fades', () => {
    expect(share({})).toBe(100);
    expect(share({ turnedAuthor: 1, turnedKind: 1 })).toBe(54);
    expect(share({ turnedAuthor: 0.5, turnedKind: 0.5 })).toBe(73);
    expect(share({ turnedKind: 1 })).toBe(90);
    // A friend keeps more, and nobody but a muted person goes altogether.
    expect(share({ turnedAuthor: 1, friend: true })).toBe(77);
    expect(share({ turnedAuthor: 40, turnedKind: 40 })).toBe(15);
    expect(share({ turnedAuthor: 40, own: true })).toBe(100);
  });

  it('leaves out some with a tag they turned down, unless they like others with it', () => {
    expect(share({ turnedTag: 1 })).toBe(81);
    expect(share({ turnedTag: 1, likedTag: 4 })).toBe(100);
    expect(share({ turnedTag: 1, likedTag: 2 })).toBe(90);
    expect(share({ likedTag: 40 })).toBe(100);
  });

  it('is decided once for each post, so one that was shown never goes again as the marks fade', () => {
    const rolls = many(200, (i) => ({ roll: i / 200 }));
    const at = (n: number): Set<string> => new Set(layOut(rolls.map((c) => ({ ...c, turnedAuthor: n })), PULSE, 200).map((c) => c.id));
    const [fresh, month, later] = [at(1), at(0.5), at(0.1)];
    expect([fresh.size, month.size]).toEqual([119, 155]);
    for (const id of fresh) expect(month.has(id)).toBe(true);
    for (const id of month) expect(later.has(id)).toBe(true);
  });

  it('never opens Home with it, nor gives it the place for first views or a friend’s', () => {
    const wall = many(30, (i) => ({ hours: 10 + i }));
    const unwanted = [
      post({ author: 'x', hours: 0, less: true, friend: true, before: 0 }),
      post({ author: 'y', hours: 0, turnedAuthor: 1, friend: true, before: 0 }),
      post({ author: 'z', hours: 0, turnedAuthor: 1, before: 0, likes: 50 }),
    ];
    const [first, , , , fifth] = layOut([...unwanted, ...wall], PULSE);
    for (const c of [first!, fifth!]) expect(unwanted).not.toContain(c);
    // Asked for less from a friend: no nearer than anybody else.
    expect(homeScore(post({ hours: 0, friend: true, less: true }), PULSE)).toBe(1);
  });
});
