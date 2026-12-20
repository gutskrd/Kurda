/**
 * Reads an experiment against Hevalo's number, week one: of the people who first saw a variant at least a week ago,
 * the share who learned on 3 of the 7 days starting that day. Each variant is weighed against control with a
 * two-proportion test and called only once both sides are large enough to trust.
 */

/** How many people each side needs, a week past their first sight of it, before a difference is called. */
export const MIN_SETTLED = 200;
/** How many standard errors apart two rates must be for the difference to count as clear (about 95% sure). */
export const CLEAR_Z = 1.96;
/** Learning days needed in the week, the same mark as `three_days_week1` on the learning dashboard. */
export const WEEK_ONE_DAYS = 3;

export interface VariantCount {
  variant: string;
  /** people who saw this variant */
  exposed: number;
  /** of them, those who first saw it at least seven days ago */
  settled: number;
  /** of the settled, those who learned on at least `WEEK_ONE_DAYS` of their seven days */
  reached: number;
}

export type Verdict = 'better' | 'worse' | 'unclear' | 'too_few';

export interface VariantResult extends VariantCount {
  /** reached over settled, or null while nobody has settled */
  rate: number | null;
  /** Against control: the difference in rate (0.05 is 5 points) and how sure it is; null for control itself, or with no control. */
  vsControl: { difference: number; z: number; verdict: Verdict } | null;
}

/** Each variant's week-one rate and its standing against control, control first and the rest by name. */
export function readExperiment(counts: readonly VariantCount[], control = 'control'): VariantResult[] {
  const base = counts.find((c) => c.variant === control);
  const ordered = [...counts].sort((a, b) => (a.variant === control ? -1 : b.variant === control ? 1 : a.variant.localeCompare(b.variant)));
  return ordered.map((c) => ({
    ...c,
    rate: c.settled > 0 ? c.reached / c.settled : null,
    vsControl: base && c.variant !== control ? compare(base, c) : null,
  }));
}

function compare(base: VariantCount, other: VariantCount): { difference: number; z: number; verdict: Verdict } {
  const p1 = base.settled > 0 ? base.reached / base.settled : 0;
  const p2 = other.settled > 0 ? other.reached / other.settled : 0;
  const difference = p2 - p1;
  const pooled = base.settled + other.settled > 0 ? (base.reached + other.reached) / (base.settled + other.settled) : 0;
  const se = base.settled > 0 && other.settled > 0 ? Math.sqrt(pooled * (1 - pooled) * (1 / base.settled + 1 / other.settled)) : 0;
  const z = se > 0 ? difference / se : 0;
  let verdict: Verdict;
  if (base.settled < MIN_SETTLED || other.settled < MIN_SETTLED) verdict = 'too_few';
  else if (Math.abs(z) >= CLEAR_Z) verdict = z > 0 ? 'better' : 'worse';
  else verdict = 'unclear';
  return { difference, z, verdict };
}
