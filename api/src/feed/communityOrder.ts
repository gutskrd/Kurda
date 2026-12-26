import { PRIOR_VIEWS, quality, type Acts, type HomeGroup, type Pulse } from './homeOrder.js';

/**
 * The order of the Community grid (shared/src/home-feed.ts). Home is what is new from a reader's own people; Community is
 * what was met well lately by everybody, and who else is here. So a post stays good for weeks rather than hours, friends and
 * whoever the reader follows stand back, new members stand forward, and what the reader saw on Home gives way to what they did not.
 *
 * How well a post was met is drawn anew each time the grid is opened, wide for one few have seen and narrow for one many
 * have: the grid is never quite the same, and a new post finds its worth. As on Home it goes by what grown-ups did
 * openly, never by how long anybody looked, and only a known grown-up's grid is ordered at all.
 */

/** A post of the pool every reader's grid is chosen from (communityPlan.ts). */
export interface PoolPost extends Acts {
  id: string;
  author: string;
  kind: string;
  group: HomeGroup;
  /** when it was posted, in ms */
  at: number;
  /** grown-ups who saw it */
  seen: number;
  /** by a member of less than NEWCOMER_DAYS */
  newcomer: boolean;
  tags: string[];
}

/** What the grid needs to know of its reader and a post. */
export interface ReaderPost {
  id: string;
  /** the reader's own, or by somebody they follow, whom Home brings them */
  near: boolean;
  /** Home has shown it to them, or they opened it here */
  met: boolean;
  /** the share of posts like this their own marks leave them, and which ones (homeOrder.ts `keptShare`) */
  kept: number;
  roll: number;
  /** how much sooner it comes for the tags they like (homeOrder.ts `taste`) */
  taste: number;
}

/** The most cards one opening of the grid holds; then it ends, and a pull makes a new one. */
export const COMMUNITY_CARDS = 120;
/** The days in which a post loses half its freshness. */
const HALF_LIFE_DAYS = 10;
const HOUR_MS = 3_600_000;

/** A person stands in the grid at most once in this many cards. */
const AUTHOR_APART = 12;
/** Of this many cards in a row, no more than half are of one kind. */
const KINDS_NEAR = 6;
/** In every block of cards, one place goes to a post too few have seen. */
const BLOCK = 6;
const FEW_SEEN_PLACE = 3;
const FEW_SEEN = 25;
const FEW_SEEN_DAYS = 14;

const NEAR = 0.5;
const MET = 0.15;
const NEWCOMER = 1.3;

/** A number from the bell curve round 0, from two even ones. */
const bell = (random: () => number): number => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

/** How fresh and how well met a post is, for anybody, without the draw. */
export function lately(p: PoolPost, pulse: Pulse, now: number): number {
  return quality(p, pulse.normal[p.group]) * 0.5 ** (Math.max(0, now - p.at) / HOUR_MS / 24 / HALF_LIFE_DAYS);
}

/** `lately` with this opening's draw: how well it was met is known the better the more people have seen it. */
function drawn(p: PoolPost, pulse: Pulse, now: number, random: () => number): number {
  const normal = pulse.normal[p.group];
  const met = quality(p, normal);
  const unsure = Math.sqrt(met / (normal * (p.seen + PRIOR_VIEWS)));
  const draw = Math.min(3, Math.max(0.3, met + unsure * bell(random)));
  return (draw / met) * lately(p, pulse, now);
}

/** The grid's posts in order, `max` at most, without those the reader's marks leave out. */
export function layOutCommunity(pool: readonly PoolPost[], reader: ReadonlyMap<string, ReaderPost>, pulse: Pulse, now: number, random: () => number, max = COMMUNITY_CARDS): string[] {
  const left = pool
    .flatMap((p) => {
      const mine = reader.get(p.id);
      if (!mine || mine.roll >= mine.kept) return [];
      const score = drawn(p, pulse, now, random) * (mine.near ? NEAR : 1) * (mine.met ? MET : 1) * (p.newcomer ? NEWCOMER : 1) * mine.taste;
      const few = !mine.met && mine.kept > 0.5 && p.seen < FEW_SEEN && now - p.at < FEW_SEEN_DAYS * 24 * HOUR_MS;
      return [{ p, score, few }];
    })
    .sort((a, b) => b.score - a.score || (a.p.id < b.p.id ? -1 : 1));
  type Left = (typeof left)[number];
  const out: PoolPost[] = [];
  while (left.length > 0 && out.length < max) {
    const near = new Set(out.slice(-(AUTHOR_APART - 1)).map((p) => p.author));
    const kinds = out.slice(-(KINDS_NEAR - 1)).map((p) => p.kind);
    const apart = ({ p }: Left): boolean => !near.has(p.author);
    const varied = ({ p }: Left): boolean => kinds.filter((k) => k === p.kind).length < KINDS_NEAR / 2;
    const next =
      (out.length % BLOCK === FEW_SEEN_PLACE ? left.find((l) => l.few && apart(l) && varied(l)) : undefined) ??
      left.find((l) => apart(l) && varied(l)) ??
      left.find(apart) ??
      longestAway(left, out);
    left.splice(left.indexOf(next), 1);
    out.push(next.p);
  }
  return out.map((p) => p.id);
}

/** Where everybody left was here lately: the best post by whoever was here longest ago. */
function longestAway<T extends { p: PoolPost }>(left: readonly T[], out: readonly PoolPost[]): T {
  const last = new Map(out.slice(-AUTHOR_APART).map((p, i) => [p.author, i]));
  const at = (l: T): number => last.get(l.p.author) ?? -1;
  return left.reduce((best, l) => (at(l) < at(best) ? l : best));
}

/** The most posts of the pool: the best of all, and enough of each kind and each tag for its own grid. */
const POOL_BEST = 500;
const POOL_OF_A_KIND = 100;
const POOL_FEW_SEEN = 100;

/** What is kept of everything posted lately for readers to be dealt from, in no order. */
export function cutPool(all: readonly PoolPost[], pulse: Pulse, now: number): PoolPost[] {
  const best = all.map((p) => ({ p, score: lately(p, pulse, now) })).sort((a, b) => b.score - a.score);
  const counts = new Map<string, number>();
  const nth = (of: string): number => {
    const n = (counts.get(of) ?? 0) + 1;
    counts.set(of, n);
    return n;
  };
  let few = 0;
  return best
    .filter(({ p }, i) => {
      const own = [`kind:${p.kind}`, ...p.tags.map((t) => `tag:${t}`)].map(nth);
      const isFew = p.seen < FEW_SEEN && now - p.at < FEW_SEEN_DAYS * 24 * HOUR_MS && few < POOL_FEW_SEEN;
      if (isFew) few += 1;
      return i < POOL_BEST || own.some((n) => n <= POOL_OF_A_KIND) || isFew;
    })
    .map(({ p }) => p);
}

