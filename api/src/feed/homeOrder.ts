/**
 * The order of a grown-up's Home (shared/src/home-feed.ts), worked out in code from what the database counted
 * (homePlan.ts). It uses what people did openly (hearts, saves, reposts, comments, an author's answers, poll votes, "not
 * interested" and reports, each counted once per person), how many grown-ups a post was already shown to, its age, and
 * who the reader is friends or learns with. It never uses how long anybody looked at a post or what they passed over,
 * which nobody records, and a paid gift never lifts a post. Only grown-ups' acts and views are counted. Whoever is not
 * known to be a grown-up gets none of this: their Home is the newest posts they have not seen, in order of time.
 *
 * A post's score is Q × F × A × N: how well it was met for how many saw it, how fresh it is, how close its author is, and
 * a lift for a new member. `layOut` then sets the pages one after another, so that a friend opens Home, nobody fills it,
 * the kinds change, and one place in ten goes to a new post too few have seen.
 *
 * What the reader turned down is left out rather than moved down (`keptShare`): their marks take a share of that
 * author's posts away, and a little of that kind's, and fade by half in a month.
 */
import { LEAST_KEPT } from './quiet.js';

/** How far back Home reaches, and the most posts it chooses among. */
export const HOME_DAYS = 14;
export const HOME_CANDIDATES = 400;
/** The most posts set in order at once; a reader who gets through them has the next ones set then. */
export const HOME_PLAN = 120;
/** A reader's own post stands on their Home for this long, so they see it land. */
export const OWN_POST_HOURS = 1;

/** A member's first weeks, when their posts are lifted a little so that they find someone. */
export const NEWCOMER_DAYS = 14;

/** What people did with a post, each person counted once per act. */
export interface Acts {
  likes: number;
  saves: number;
  reposts: number;
  /** people who commented, however often, but its author */
  commenters: number;
  /** people whose comment the author answered */
  answered: number;
  votes: number;
  /** "not interested" */
  refused: number;
  reports: number;
}

export function actPoints(a: Acts): number {
  return a.likes + 2 * (a.saves + a.reposts + a.commenters) + a.answered + 0.5 * a.votes - a.refused - 8 * a.reports;
}

/**
 * One reader's "not interested" is their own taste and costs a post little. Turned down by this many, and by more than
 * this share of those who saw it, it is no longer a matter of taste, and each counts four times.
 */
const WIDELY_REFUSED = 4;
const WIDELY_SHARE = 0.1;

/** Written posts and pictured ones are met differently, so each is held to its own normal. */
export type HomeGroup = 'written' | 'pictured';

/** How the community is doing, the same for every reader and worked out every few minutes (homePlan.ts). */
export interface Pulse {
  /** the points a post of each group normally gets per grown-up who sees it */
  normal: Record<HomeGroup, number>;
  postsPerDay: number;
  /** how many grown-ups read on a day, counted no further than the guarantee needs */
  dailyReaders: number;
}

/** The normal until there is enough to go by, and how many views it weighs as many as. */
export const NORMAL_START = 0.25;
const NORMAL_START_VIEWS = 200;

export function normalOf(points: number, views: number): number {
  return Math.max(0.02, (points + NORMAL_START_VIEWS * NORMAL_START) / (views + NORMAL_START_VIEWS));
}

/** One post the reader could be shown. */
export interface HomeCandidate extends Acts {
  id: string;
  author: string;
  /** a kind of the wall's filter, or an old picture post's: two of one may follow each other, never three */
  kind: string;
  group: HomeGroup;
  /** since it was posted, or since a friend last reposted it */
  hours: number;
  /** grown-ups Home has shown it to */
  seen: number;
  own: boolean;
  friend: boolean;
  /** the reader follows its author, as friends do each other */
  followed: boolean;
  /** the friend who reposted it last, whom it is then shown as coming from; null when none did */
  repostedBy: string | null;
  /** in a learning circle with the reader */
  circle: boolean;
  /** by a member of less than NEWCOMER_DAYS */
  newcomer: boolean;
  /** how many posts its author shared before it, counted to three; null for a post with no guarantee */
  before: number | null;
  /** the reader's marks on this author's posts, on this kind and on one of its tags, each worth half as much a month later */
  turnedAuthor: number;
  turnedKind: number;
  turnedTag: number;
  /** what the reader openly did with others' posts that share a tag with it, in points (`actPoints`) that fade as marks do */
  likedTag: number;
  /** the reader asked for less from its author */
  less: boolean;
  /** which posts a cut leaves in, always the same for this reader and this post (quiet.ts `rollSql`) */
  roll: number;
}

/** How often one mark halves what is still shown of the author, and of the kind; for a friend it halves half as often. */
const TURNED_AUTHOR = 0.75;
const TURNED_KIND = 0.15;
const TURNED_TAG = 0.3;
/** What they did with posts of a tag takes marks on it back, one for this many points. */
const LIKED_PER_MARK = 4;

/** The share of posts like this one that the reader's own marks leave them. */
export function keptShare(c: Pick<HomeCandidate, 'own' | 'friend' | 'turnedAuthor' | 'turnedKind' | 'turnedTag' | 'likedTag'>): number {
  if (c.own) return 1;
  const tag = Math.max(0, c.turnedTag - c.likedTag / LIKED_PER_MARK);
  return Math.max(LEAST_KEPT, 0.5 ** (c.turnedAuthor * TURNED_AUTHOR * (c.friend ? 0.5 : 1) + c.turnedKind * TURNED_KIND + tag * TURNED_TAG));
}

/** The most a tag the reader likes lifts a post, so theirs come up a little sooner and nothing else goes away. */
const TASTE_MAX = 0.3;
/** The points at which half of that lift is reached. */
const TASTE_HALF = 6;

/** How much sooner a post comes for what the reader did with others that share a tag with it; 1 for one without. */
export function taste(c: Pick<HomeCandidate, 'own' | 'likedTag'>): number {
  return c.own ? 1 : 1 + TASTE_MAX * (1 - 0.5 ** (c.likedTag / TASTE_HALF));
}

/** The reader is cooler on it: it may come by, but never first, never in a place kept for somebody, and not as a friend's. */
const cool = (c: HomeCandidate): boolean => !c.own && (c.less || 0.5 ** (c.turnedAuthor * TURNED_AUTHOR) < 0.9 || keptShare(c) < 0.5);

/** So few views say little: a post's points and views are weighed with this many ordinary views. */
export const PRIOR_VIEWS = 12;

/** How well a post was met for how many saw it, 1 being normal, and what a post nobody has seen yet starts at. */
export function quality(c: Acts & { seen: number }, normal: number): number {
  // Whoever acted on it has seen it, though perhaps not on Home.
  const seen = Math.max(c.seen, c.likes, c.saves, c.reposts, c.commenters, c.votes);
  const widely = c.refused >= WIDELY_REFUSED && c.refused > WIDELY_SHARE * seen ? 3 * c.refused : 0;
  const met = (actPoints(c) - widely + PRIOR_VIEWS * normal) / (seen + PRIOR_VIEWS) / normal;
  return Math.min(2.5, Math.max(0.4, met));
}

/** The hours in which a post loses half its freshness: longer where little is posted, since what was seen is gone anyway. */
export function halfLife(postsPerDay: number): number {
  if (postsPerDay < 50) return 48;
  return postsPerDay <= 1000 ? 24 : 12;
}

export function homeScore(c: HomeCandidate, pulse: Pulse): number {
  const fresh = 0.5 ** (Math.max(0, c.hours) / halfLife(pulse.postsPerDay));
  const close = c.own || (c.friend && !c.less) ? 2 : c.repostedBy || (c.followed && !c.less) ? 1.6 : c.circle && !c.less ? 1.3 : 1;
  return quality(c, pulse.normal[c.group]) * fresh * close * taste(c) * (c.newcomer ? 1.25 : 1);
}

/** Every new post is shown to this many grown-ups: a tenth of a day's readers, 25 at most, and twice that for a member's first three. */
export const GUARANTEE_MAX = 25;
const GUARANTEE_SHARE = 0.1;
/** The day's readers past which the guarantee grows no more. */
export const GUARANTEE_READERS = GUARANTEE_MAX / GUARANTEE_SHARE;
/** A new post should have its views within a day; one that did not keeps its turn for another. */
const GUARANTEE_HOURS = 24;
export const GUARANTEE_ENDS_HOURS = 48;

/** How many grown-ups a post is still to be shown to; 0 when it has had its share, or has no guarantee. */
export function missingViews(c: HomeCandidate, pulse: Pulse): number {
  if (c.before === null || c.own || cool(c) || c.hours > GUARANTEE_ENDS_HOURS) return 0;
  const share = Math.min(GUARANTEE_MAX, Math.max(1, Math.round(pulse.dailyReaders * GUARANTEE_SHARE)));
  return Math.max(0, (c.before < 3 ? 2 * share : share) - c.seen);
}

/** A person stands on a page at most once in this many, whether they wrote what is on it or reposted it. */
export const AUTHOR_APART = 8;
const peopleOf = (c: HomeCandidate): string[] => (c.repostedBy ? [c.author, c.repostedBy] : [c.author]);
/** In every ten places: which one is for a new post too few have seen, and how few and how many are friends’. */
const TEN = 10;
const FIRST_VIEWS_PLACE = 5;
const FRIENDS_MIN = 3;
const FRIENDS_MAX = 6;

/**
 * The candidates in the order they are shown, `max` at most, without those the reader's marks leave out. Each place takes
 * the best post left that keeps the rules; where none does, the balance of friends gives way first, then the kinds, and a
 * person comes back early last of all.
 */
export function layOut(candidates: readonly HomeCandidate[], pulse: Pulse, max: number = HOME_PLAN): HomeCandidate[] {
  const left = candidates
    .filter((c) => c.roll < keptShare(c))
    .map((c) => ({ c, score: homeScore(c, pulse), missing: missingViews(c, pulse), friend: (c.friend || c.repostedBy !== null) && !cool(c) }))
    .sort((a, b) => b.score - a.score || a.c.hours - b.c.hours || (a.c.id < b.c.id ? -1 : 1));
  type Left = (typeof left)[number];
  const out: HomeCandidate[] = [];
  let friendsInTen = 0;

  while (left.length > 0 && out.length < max) {
    const place = out.length % TEN;
    if (place === 0) friendsInTen = 0;
    const near = new Set(out.slice(-(AUTHOR_APART - 1)).flatMap(peopleOf));
    const [a, b] = out.slice(-2);
    const worn = a && b && a.kind === b.kind ? a.kind : null;
    const apart = (p: Left): boolean => !peopleOf(p.c).some((who) => near.has(who));
    const varied = (p: Left): boolean => p.c.kind !== worn;
    // Friends are spread through the ten: one of its first four places at the least, two of seven, three of ten.
    const wanted = friendsInTen < Math.floor(((place + 1) * FRIENDS_MIN) / TEN) ? true : friendsInTen >= FRIENDS_MAX ? false : null;
    const balanced = (p: Left): boolean => wanted === null || p.friend === wanted;

    const next =
      (out.length === 0 ? left.find((p) => p.friend) ?? left.find((p) => !cool(p.c)) : undefined) ??
      (place === FIRST_VIEWS_PLACE - 1 ? neediest(left.filter((p) => p.missing > 0 && apart(p) && varied(p))) : undefined) ??
      left.find((p) => apart(p) && varied(p) && balanced(p)) ??
      left.find((p) => apart(p) && varied(p)) ??
      left.find(apart) ??
      longestAway(left, out);
    left.splice(left.indexOf(next), 1);
    out.push(next.c);
    if (next.friend) friendsInTen += 1;
  }
  return out;
}

/** The new post furthest from its guarantee, those of the last day first; among equals the oldest, whose time is running out. */
function neediest<T extends { c: HomeCandidate; missing: number }>(pool: readonly T[]): T | undefined {
  const today = pool.filter((p) => p.c.hours <= GUARANTEE_HOURS);
  return [...(today.length > 0 ? today : pool)].sort((a, b) => b.missing - a.missing || b.c.hours - a.c.hours)[0];
}

/** When everyone left was here lately: the best post by whoever was here longest ago. */
function longestAway<T extends { c: HomeCandidate }>(left: readonly T[], out: readonly HomeCandidate[]): T {
  const last = new Map(out.slice(-AUTHOR_APART).flatMap((c, i) => peopleOf(c).map((who) => [who, i] as const)));
  const at = (p: T): number => Math.max(...peopleOf(p.c).map((who) => last.get(who) ?? -1));
  return left.reduce((best, p) => (at(p) < at(best) ? p : best));
}
