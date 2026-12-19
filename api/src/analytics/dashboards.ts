/**
 * Dashboard math and metric definitions. Aggregates are precomputed into rollup tables (counts only, no personal
 * data), so figures stay correct after an account is deleted.
 */

/** "Active" = a user with at least one tracked event in the window. */
export const RETENTION_DAYS = [1, 7, 30] as const;

/** Funnels are ordered event-type sequences; a user "reaches" a step by firing it. */
export const FUNNELS: Record<string, string[]> = {
  onboarding: ['screen_view', 'lesson_start', 'lesson_complete'],
  lesson: ['lesson_start', 'lesson_complete'],
};

/**
 * The early learning marks counted for everyone who started on a day: learning on at least `need` days between day
 * `first` and day `last` after it (day 0 is the day they started). Each is worked out once day `last` has come.
 */
export const LEARNING_MEASURES = [
  { measure: 'first_lesson', first: 0, last: 0, need: 1 },
  { measure: 'learned_d1', first: 1, last: 1, need: 1 },
  { measure: 'back_d1_2', first: 1, last: 2, need: 1 },
  { measure: 'three_days_week1', first: 0, last: 6, need: 3 },
  { measure: 'learned_d7', first: 7, last: 7, need: 1 },
  { measure: 'second_week', first: 7, last: 13, need: 1 },
  { measure: 'learned_d30', first: 30, last: 30, need: 1 },
] as const;
export type LearningMeasure = (typeof LEARNING_MEASURES)[number]['measure'];

/** The day's learning totals kept beside the active counts, with the people who posted, so learning can be weighed against it. */
export const LEARNING_DAILY = ['learners', 'posters', 'reminders_sent', 'reminders_followed', 'repairs', 'freezes_used'] as const;
export type LearningDaily = (typeof LEARNING_DAILY)[number];

/** Retained fraction of a cohort in [0,1]; 0 for an empty cohort. */
export function retentionRate(cohortSize: number, retained: number): number {
  if (cohortSize <= 0) return 0;
  return retained / cohortSize;
}

export interface FunnelStep {
  step: string;
  users: number;
}

export interface FunnelStepRate extends FunnelStep {
  /** Share of the first step's users still present (top-of-funnel conversion). */
  rateFromFirst: number;
  /** Share of the previous step's users retained (step-to-step conversion). */
  rateFromPrev: number;
}

/** Annotate funnel step counts with conversion rates. */
export function conversionRates(steps: readonly FunnelStep[]): FunnelStepRate[] {
  const first = steps[0]?.users ?? 0;
  return steps.map((s, i) => {
    const prev = i === 0 ? s.users : steps[i - 1]!.users;
    return {
      ...s,
      rateFromFirst: first > 0 ? s.users / first : 0,
      rateFromPrev: prev > 0 ? s.users / prev : 0,
    };
  });
}

/** The first day of an N-day window ending on `day` (inclusive), as YYYY-MM-DD. */
export function windowStart(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

/** `day` shifted back `n` days, as YYYY-MM-DD (used for retention cohorts). */
export function daysBefore(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}
