import type { RojKind } from '@kurda/shared';

/**
 * Which days shared with everyone come by between the posts of a grown-up's Home, and in what order. They are only days of
 * people the reader does not follow: the row of faces above Home has everyone else's. It uses what known grown-ups did
 * with a day (a reaction, sending it on, a report) and, for a video alone, whether they saw its end or left at once,
 * which the privacy policy says. Nothing here looks at a minor, and a minor's Home has no days in it.
 *
 * A day's score is Q × F × N: how well it was met for how many saw it, how fresh it is, and how near its author is, moved
 * a little by chance so that not everybody is shown the same one. `layOutDays` then keeps every third place for a day too
 * few have seen, takes one day of a person, and changes the kinds.
 */

/** Of a video, what a glance is: gone again this soon. */
export const LEFT_SOON_MS = 2000;

/** What known grown-ups but its author did with a day, each person counted once. */
export interface DayActs {
  /** who opened it */
  seen: number;
  reactions: number;
  /** the reactions that were 😍, which is also what the long swipe sends */
  loves: number;
  /** who sent it on in a chat */
  shares: number;
  /** of a video: who saw its end, and who left at once */
  ended: number;
  left: number;
  reports: number;
}

/** Videos and still days are met differently, so each is held to its own normal. */
export type DayGroup = 'video' | 'still';
export const dayGroup = (kind: RojKind): DayGroup => (kind === 'video' ? 'video' : 'still');

/** A day as it stands for every reader. */
export interface PublicDay extends DayActs {
  id: string;
  author: string;
  kind: RojKind;
  /** a video's length */
  ms: number | null;
  /** since it went up */
  hours: number;
  /** by a member of less than two weeks */
  newcomer: boolean;
  /** its author's written form of Kurdish, null where they have not begun a road */
  dialect: string | null;
}

/** And as it stands for this one. */
export interface DayCandidate extends PublicDay {
  /** in a learning circle with the reader */
  circle: boolean;
  sameDialect: boolean;
  /** how many of its author's days the reader reacted to before */
  liked: number;
  /** from 0 to 1, always the same for this reader and this day */
  roll: number;
}

/**
 * The share of watchers who see the end of a video this long: a short one is seen through by most whatever it shows, so
 * an end counts for as much more as it is rarer.
 */
export function endsUsually(ms: number): number {
  return Math.min(0.8, Math.max(0.35, 0.85 - 0.033 * (ms / 1000)));
}

const ENDED = 0.5;
const LEFT = 0.5;

export function dayPoints(d: DayActs & { ms: number | null }): number {
  const watched = d.ms === null ? 0 : (ENDED * d.ended) / endsUsually(d.ms) - LEFT * d.left;
  return d.reactions + 0.5 * d.loves + 2 * d.shares + watched - 8 * d.reports;
}

/** What a day of each group normally gets per grown-up who sees it, until there is enough to go by. */
const NORMAL_START: Readonly<Record<DayGroup, number>> = { video: 0.6, still: 0.2 };
const NORMAL_START_VIEWS = 200;

export function dayNormal(group: DayGroup, days: readonly PublicDay[]): number {
  const mine = days.filter((d) => dayGroup(d.kind) === group);
  const points = mine.reduce((sum, d) => sum + dayPoints(d), 0);
  const seen = mine.reduce((sum, d) => sum + d.seen, 0);
  return Math.max(0.05, (points + NORMAL_START_VIEWS * NORMAL_START[group]) / (seen + NORMAL_START_VIEWS));
}
export type DayNormals = Readonly<Record<DayGroup, number>>;
export const dayNormals = (days: readonly PublicDay[]): DayNormals => ({ video: dayNormal('video', days), still: dayNormal('still', days) });

/** So few views say little: a day's points and views are weighed with this many ordinary ones. */
const PRIOR_VIEWS = 12;

/** How well a day was met for how many saw it; 1 is normal, and what one nobody has seen yet starts at. */
export function dayQuality(d: PublicDay, normals: DayNormals): number {
  const normal = normals[dayGroup(d.kind)];
  const met = (dayPoints(d) + PRIOR_VIEWS * normal) / (Math.max(d.seen, d.reactions) + PRIOR_VIEWS) / normal;
  return Math.min(2.5, Math.max(0.25, met));
}

/** A day is there for 24 hours, so it has lost half its freshness after eight. */
const HALF_LIFE_HOURS = 8;

/** A day's score for every reader alike. */
export const publicScore = (d: PublicDay, normals: DayNormals): number =>
  dayQuality(d, normals) * 0.5 ** (Math.max(0, d.hours) / HALF_LIFE_HOURS) * (d.newcomer ? 1.25 : 1);

export function dayScore(d: DayCandidate, normals: DayNormals): number {
  const near = (d.liked > 0 ? 1.5 : 1) * (d.circle ? 1.3 : 1) * (d.sameDialect ? 1.15 : 1);
  return publicScore(d, normals) * near * (0.8 + 0.4 * d.roll);
}

/** Every day shared with everyone is shown to this many, however it is met: nobody speaks into the dark. */
export const FIRST_VIEWS = 30;
const TOO_FEW = (d: PublicDay): boolean => d.seen < FIRST_VIEWS && d.reports === 0;
/** Several people reported it, and not one in many: it waits for the team before it is shown to more. */
export const reportedAway = (d: PublicDay): boolean => d.reports >= 3 && d.reports > 0.03 * d.seen;

/** Which of three places is for a day too few have seen. */
const FIRST_VIEWS_PLACE = 2;
/** The most days set in order for one visit. */
export const DAYS_PLAN = 12;

/** The days in the order they come by, `max` at most and one of a person. */
export function layOutDays(candidates: readonly DayCandidate[], normals: DayNormals, max: number = DAYS_PLAN): DayCandidate[] {
  let left = candidates
    .filter((d) => !reportedAway(d))
    .map((d) => ({ d, score: dayScore(d, normals) }))
    .sort((a, b) => b.score - a.score || (a.d.id < b.d.id ? -1 : 1))
    .map(({ d }) => d);
  const out: DayCandidate[] = [];
  while (left.length > 0 && out.length < max) {
    const [a, b] = out.slice(-2);
    const worn = a && b && a.kind === b.kind ? a.kind : null;
    const next =
      (out.length % 3 === FIRST_VIEWS_PLACE - 1 ? neediest(left) : undefined) ??
      left.find((d) => d.kind !== worn) ??
      left[0]!;
    out.push(next);
    left = left.filter((d) => d.author !== next.author);
  }
  return out;
}

/** Of the days too few have seen, the one whose time runs out first. */
export function neediest<T extends PublicDay>(days: readonly T[]): T | undefined {
  return days.filter(TOO_FEW).sort((a, b) => b.hours - a.hours || a.seen - b.seen)[0];
}

/** What is worth keeping of all of them for every reader to choose from: the best met, and those that need their first views most. */
const BEST = 150;
const NEEDY = 60;
export function daysWorthKeeping(days: readonly PublicDay[], normals: DayNormals): PublicDay[] {
  const open = days.filter((d) => !reportedAway(d));
  const best = [...open].sort((a, b) => publicScore(b, normals) - publicScore(a, normals)).slice(0, BEST);
  const needy = open.filter(TOO_FEW).sort((a, b) => b.hours - a.hours).slice(0, NEEDY);
  return [...new Set([...best, ...needy])];
}
