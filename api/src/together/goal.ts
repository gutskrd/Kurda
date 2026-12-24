/**
 * A circle's goal for one league week, counted from its people's `learning_weeks` rows: each joined person's share
 * from their three weeks before, the shares added up into the target, and everyone's learning that week into the bar.
 * Pure, so the view, the claim and the news of a reached goal all count the same way.
 */
import {
  CIRCLE_MIN,
  TOGETHER_GEWHER,
  previousWeek,
  togetherKind,
  togetherShare,
  togetherTarget,
  type TogetherGoal,
  type TogetherKind,
} from '@kurda/shared';

/** One person's learning in one week. */
export interface WeekCounts {
  days: number;
  sessions: number;
}

/** A joined person's weeks, by week key. */
export type PersonWeeks = ReadonlyMap<string, WeekCounts>;

export function countOf(kind: TogetherKind, counts: WeekCounts | undefined): number {
  if (!counts) return 0;
  return kind === 'days' ? counts.days : counts.sessions;
}

/** Whether a person learned at all in `week`: the only thing the circle shows about each of them. */
export function helped(weeks: PersonWeeks | undefined, week: string): boolean {
  return (weeks?.get(week)?.days ?? 0) > 0;
}

/** The learning days a person may bring in `week`, from their three weeks before it. */
export function dayShare(weeks: PersonWeeks | undefined, week: string): number {
  const one = previousWeek(week);
  const two = previousWeek(one);
  return togetherShare('days', [one, two, previousWeek(two)].map((w) => countOf('days', weeks?.get(w))));
}

/**
 * The goal of `week` for the people in `joined` (their weeks by id), as `me` sees it; `claimed` says whether `me` has
 * collected its gems. The goal is met only with two or more people in, so nobody earns a circle's gems alone.
 */
export function goalFor(week: string, joined: ReadonlyMap<string, PersonWeeks>, me: string, claimed: boolean): TogetherGoal {
  const kind = togetherKind(week);
  const one = previousWeek(week);
  const two = previousWeek(one);
  const before = [one, two, previousWeek(two)];
  const shareOf = (weeks: PersonWeeks | undefined): number => togetherShare(kind, before.map((w) => countOf(kind, weeks?.get(w))));
  const shares = [...joined.values()].map(shareOf);
  const target = togetherTarget(kind, shares);
  const sum = [...joined.values()].reduce((n, weeks) => n + countOf(kind, weeks.get(week)), 0);
  const progress = Math.min(target, sum);
  const done = joined.size >= CIRCLE_MIN && sum >= target;
  const mine = joined.get(me);
  return {
    week,
    kind,
    target,
    progress,
    yourShare: shareOf(mine),
    done,
    claimable: done && mine !== undefined && helped(mine, week) && !claimed,
    claimed,
    gems: TOGETHER_GEWHER,
  };
}
