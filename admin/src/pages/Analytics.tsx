import { useState } from 'react';
import type { PlusFunnelRow } from '@kurda/shared';
import { api } from '../api';
import { Button, EmptyState, ErrorState, Loading, PageHeader, Section, Stat, errorLine, useLoad, useToast, type Tone } from '../ui';

interface ActivityPoint {
  day: string;
  dau: number;
  wau: number;
  mau: number;
  signups: number;
}
interface FunnelStep {
  step: string;
  users: number;
  /** Of the first step's people, the share still here. */
  rateFromFirst: number;
  rateFromPrev: number;
}
export interface RetentionPoint {
  cohortDay: string;
  dayN: number;
  cohortSize: number;
  retained: number;
  rate: number;
}

/** The early learning marks the server counts for everyone who started on a day. */
export type LearningMeasure = 'first_lesson' | 'learned_d1' | 'back_d1_2' | 'three_days_week1' | 'learned_d7' | 'second_week' | 'learned_d30';
export interface LearningCohort {
  cohortDay: string;
  measure: LearningMeasure;
  cohortSize: number;
  reached: number;
}
/** A day's learning totals; one not kept for that day is absent. */
interface LearningDay {
  day: string;
  learners?: number;
  posters?: number;
  reminders_sent?: number;
  reminders_followed?: number;
  repairs?: number;
  freezes_used?: number;
}

/** The week-one marks shown first, in the order a new learner meets them. */
const WEEK_ONE: ReadonlyArray<{ measure: LearningMeasure; label: string }> = [
  { measure: 'first_lesson', label: 'Learned the day they started' },
  { measure: 'back_d1_2', label: 'Learned on day 1 or 2' },
  { measure: 'three_days_week1', label: 'Learned on 3 days of week one' },
  { measure: 'second_week', label: 'Learned in their second week' },
];

/** Of everyone who started in the range, the share who reached a mark (start days too young for it left out). */
export function markAt(cohorts: readonly LearningCohort[], measure: LearningMeasure): { rate: number; people: number } | null {
  const at = cohorts.filter((c) => c.measure === measure && c.cohortSize > 0);
  const people = at.reduce((n, c) => n + c.cohortSize, 0);
  if (people === 0) return null;
  return { rate: at.reduce((n, c) => n + c.reached, 0) / people, people };
}

/** The learning-return marks as retention points, so the same grid shows who came back to learn on day 1, 7 and 30. */
export function learningRetention(cohorts: readonly LearningCohort[]): RetentionPoint[] {
  const dayOf: Partial<Record<LearningMeasure, number>> = { learned_d1: 1, learned_d7: 7, learned_d30: 30 };
  return cohorts.flatMap((c) => {
    const dayN = dayOf[c.measure];
    return dayN === undefined ? [] : [{ cohortDay: c.cohortDay, dayN, cohortSize: c.cohortSize, retained: c.reached, rate: c.cohortSize > 0 ? c.reached / c.cohortSize : 0 }];
  });
}

/** A day total summed over the range; null when no day in it kept that total. */
function sumOf(days: readonly LearningDay[], key: Exclude<keyof LearningDay, 'day'>): number | null {
  const kept = days.filter((d) => d[key] !== undefined);
  return kept.length === 0 ? null : kept.reduce((n, d) => n + (d[key] ?? 0), 0);
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The day `n` days before `day` (YYYY-MM-DD), in UTC like the rollups. */
function daysBefore(day: string, n: number): string {
  return ymd(new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000));
}

/** How many days a range covers, both ends counted. */
function spanDays(from: string, to: string): number {
  return Math.max(1, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1);
}

/** "12 Oct" from "2026-10-12", in the reader's language. */
function dayLabel(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Where the plan page was opened from, in words. */
const PLUS_FROM_NAMES: Record<PlusFunnelRow['from'], string> = {
  games: 'Day’s free round of a game played',
  host: 'Quiz room full',
  offline: 'Keeping a unit for offline',
  family: 'Family page',
  shop: 'Shop',
  looks: 'Looks and the royal set',
  letters: 'Letters',
  composer: 'Writing a long post',
  vault: 'Vault',
  settings: 'Settings',
  week: 'Note after a first week-long streak',
  page: 'Opened plainly, or from an older app',
};

/** Plans begun per look at the page on a phone, where plans are sold; null with no looks to divide by. */
export function plusRate(row: Pick<PlusFunnelRow, 'views' | 'starts'>): number | null {
  const phone = row.views.ios + row.views.android;
  return phone === 0 ? null : row.starts / phone;
}

/** The ranges people ask for, and a custom one. */
const PRESETS = [
  { key: '7', label: '7 days', days: 7 },
  { key: '30', label: '30 days', days: 30 },
  { key: '90', label: '90 days', days: 90 },
] as const;
type Preset = (typeof PRESETS)[number]['key'] | 'custom';

/** What each funnel step means, in words; a step the panel does not know is shown as its name. */
const STEP_NAMES: Record<string, string> = {
  screen_view: 'Opened the app',
  lesson_start: 'Started a lesson',
  lesson_complete: 'Finished a lesson',
  signup: 'Signed up',
};
export function stepName(step: string): string {
  return STEP_NAMES[step] ?? step.replace(/_/g, ' ');
}

/** "+12% on the 30 days before", or nothing to compare with. */
export function versus(now: number, before: number, days: number): { text: string; tone: Tone } {
  const span = days === 1 ? 'the day before' : `the ${days} days before`;
  if (before === 0) return { text: now === 0 ? `None in ${span} either` : `None in ${span}`, tone: 'neutral' };
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { text: `Same as ${span}`, tone: 'neutral' };
  return { text: `${pct > 0 ? '+' : ''}${pct}% on ${span}`, tone: pct > 0 ? 'ok' : 'warn' };
}

/** Of everyone who joined in the range, the share back on day N (cohorts too young for N left out). */
export function retentionAt(points: readonly RetentionPoint[], dayN: number): { rate: number; people: number } | null {
  const at = points.filter((p) => p.dayN === dayN && p.cohortSize > 0);
  const people = at.reduce((n, p) => n + p.cohortSize, 0);
  if (people === 0) return null;
  return { rate: at.reduce((n, p) => n + p.retained, 0) / people, people };
}

/**
 * Core analytics: active people, sign-ups, the onboarding and lesson funnels and retention for a chosen range, each
 * beside the period before. A failure is said as one, never drawn as zeros.
 */
export function Analytics(): React.JSX.Element {
  const toast = useToast();
  const today = ymd(new Date());
  const [preset, setPreset] = useState<Preset>('30');
  const [from, setFrom] = useState(daysBefore(today, 29));
  const [to, setTo] = useState(today);
  const [refreshing, setRefreshing] = useState(false);
  const days = spanDays(from, to);

  function choose(p: Preset): void {
    setPreset(p);
    const found = PRESETS.find((x) => x.key === p);
    if (found) {
      setTo(today);
      setFrom(daysBefore(today, found.days - 1));
    }
  }

  const data = useLoad(async () => {
    const q = `from=${from}&to=${to}`;
    // The same number of days just before, to compare with.
    const before = `from=${daysBefore(from, days)}&to=${daysBefore(from, 1)}`;
    const [a, p, on, le, re, lr, pl] = await Promise.all([
      api<{ points: ActivityPoint[] }>(`/admin/analytics/activity?${q}`),
      api<{ points: ActivityPoint[] }>(`/admin/analytics/activity?${before}`),
      api<{ steps: FunnelStep[] }>(`/admin/analytics/funnel?${q}&name=onboarding`),
      api<{ steps: FunnelStep[] }>(`/admin/analytics/funnel?${q}&name=lesson`),
      api<{ cohorts: RetentionPoint[] }>(`/admin/analytics/retention?${q}`),
      api<{ days: LearningDay[]; cohorts: LearningCohort[] }>(`/admin/analytics/learning?${q}`),
      // a server from before this table answers nothing for it, which leaves the rest of the page as it was
      api<{ rows: PlusFunnelRow[] }>(`/admin/analytics/plus?${q}`).catch(() => null),
    ]);
    return { activity: a.points, previous: p.points, onboarding: on.steps, lesson: le.steps, retention: re.cohorts, learning: lr, plus: pl?.rows ?? null };
  }, [from, to]);

  async function refreshRollups(): Promise<void> {
    setRefreshing(true);
    try {
      await api('/admin/analytics/refresh', { method: 'POST' });
      toast.success('The daily numbers were worked out again from the raw events.');
      await data.reload();
    } catch (err) {
      toast.error(errorLine(err, 'analytics'));
    } finally {
      setRefreshing(false);
    }
  }

  const d = data.data;
  const latest = d?.activity[d.activity.length - 1];
  const average = (points: readonly ActivityPoint[]): number => (points.length === 0 ? 0 : Math.round(points.reduce((n, p) => n + p.dau, 0) / points.length));
  const signups = (points: readonly ActivityPoint[]): number => points.reduce((n, p) => n + p.signups, 0);

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Active people, sign-ups, funnels, retention, learning and the Hevalo+ funnel, most beside the same number for the period before."
        actions={
          <Button icon="refresh" onClick={() => void refreshRollups()} busy={refreshing}>
            {refreshing ? 'Working out…' : 'Recount'}
          </Button>
        }
      />

      <div className="range-bar">
        <div className="chips" role="radiogroup" aria-label="Days shown">
          {[...PRESETS, { key: 'custom' as const, label: 'Custom' }].map((p) => (
            <button key={p.key} type="button" role="radio" aria-checked={preset === p.key} className={`chip${preset === p.key ? ' is-on' : ''}`} onClick={() => choose(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'custom' ? (
          <div className="range">
            <label>
              From
              <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
            </label>
            <label>
              To
              <input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} />
            </label>
          </div>
        ) : (
          <span className="subtle range-says">
            {dayLabel(from)} – {dayLabel(to)}
          </span>
        )}
      </div>

      {data.error != null ? (
        <ErrorState error={data.error} onRetry={() => void data.reload()} what="analytics" />
      ) : !d ? (
        <Loading rows={6} />
      ) : (
        <>
          <div className="stats">
            <Stat
              label="Active per day"
              value={average(d.activity).toLocaleString()}
              hint={versus(average(d.activity), average(d.previous), days).text}
              tone={d.previous.length > 0 ? versus(average(d.activity), average(d.previous), days).tone : 'neutral'}
              icon="users"
            />
            {/* The last day shown, which is today only when the range ends today. */}
            <Stat label="Active in a day" value={(latest?.dau ?? 0).toLocaleString()} hint={latest ? `On ${dayLabel(latest.day)}` : 'No data in this range'} />
            <Stat label="Active in a month" value={(latest?.mau ?? 0).toLocaleString()} hint={latest ? `The 30 days to ${dayLabel(latest.day)}` : undefined} />
            <Stat
              label="New sign-ups"
              value={signups(d.activity).toLocaleString()}
              hint={versus(signups(d.activity), signups(d.previous), days).text}
              tone={versus(signups(d.activity), signups(d.previous), days).tone}
              icon="plus"
            />
          </div>

          <Section title="Active people per day">
            <Bars points={d.activity.map((p) => ({ day: p.day, value: p.dau }))} unit="active" />
          </Section>

          <Section
            title="New sign-ups per day"
            description="Counted from when accounts were made, so this covers the whole history — unlike active people, which start from when activity began to be recorded."
          >
            <Bars points={d.activity.map((p) => ({ day: p.day, value: p.signups }))} unit="sign-ups" />
          </Section>

          <div className="two-up">
            <Funnel title="First steps" description="Of the people who opened the app, how many went on to each step." steps={d.onboarding} />
            <Funnel title="Lessons" description="Of the lessons started, how many were finished." steps={d.lesson} />
          </div>

          <Retention points={d.retention} />

          <Learning days={d.learning.days} cohorts={d.learning.cohorts} />

          <PlusFunnel rows={d.plus} />
        </>
      )}
    </div>
  );
}

/**
 * A bar per day with the highest value and the first and last day beside it, and the total under it unless it is a
 * level (`total={false}`). Pointing at a bar, or touching and sliding, puts that day's number in the total's place.
 */
export function Bars({ points, unit, total: showTotal = true }: { points: Array<{ day: string; value: number }>; unit: string; total?: boolean }): React.JSX.Element {
  const [at, setAt] = useState<number | null>(null);
  if (points.length === 0) return <EmptyState title="Nothing in this range." compact icon="chart" />;
  const max = Math.max(1, ...points.map((p) => p.value));
  const total = points.reduce((n, p) => n + p.value, 0);
  const peak = points.reduce((a, b) => (b.value > a.value ? b : a));
  const chosen = at === null ? undefined : points[at];

  // The bar under the pointer, or the nearest one: a bar can be a few pixels wide.
  const pick = (e: React.PointerEvent<HTMLDivElement>): void => {
    const bars = [...e.currentTarget.children] as HTMLElement[];
    let best = 0;
    let gap = Infinity;
    bars.forEach((b, i) => {
      const r = b.getBoundingClientRect();
      const d = Math.abs(e.clientX - (r.left + r.width / 2));
      if (d < gap) {
        gap = d;
        best = i;
      }
    });
    setAt(best);
  };

  return (
    <figure className="chart">
      <div className="chart-plot">
        <div className="chart-axis" aria-hidden="true">
          <span>{max.toLocaleString()}</span>
          <span>0</span>
        </div>
        <div
          className={`bars${points.length > 45 ? ' is-dense' : ''}`}
          role="img"
          aria-label={`${points.length} days, from ${dayLabel(points[0]!.day)} to ${dayLabel(points[points.length - 1]!.day)}. Highest: ${peak.value.toLocaleString()} ${unit} on ${dayLabel(peak.day)}.`}
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setAt(null);
          }}
        >
          {points.map((p, i) => (
            <div key={p.day} className={`b${i === at ? ' is-on' : ''}`} style={{ height: `${(Math.max(0, p.value) / max) * 100}%` }} />
          ))}
        </div>
      </div>
      <figcaption className="chart-x">
        <span>{dayLabel(points[0]!.day)}</span>
        {chosen ? (
          <span className="chart-at">
            {dayLabel(chosen.day)}: <strong>{chosen.value.toLocaleString()}</strong> {unit}
          </span>
        ) : showTotal ? (
          <span className="subtle">{total.toLocaleString()} in all</span>
        ) : (
          <span />
        )}
        {/* One day is named once. */}
        <span>{points.length > 1 ? dayLabel(points[points.length - 1]!.day) : ''}</span>
      </figcaption>
    </figure>
  );
}

/**
 * Whether new learners come back to learn, from the learning the server keeps rather than app opens: the week-one marks,
 * learners per day, the learning-return grid and how reminders and streak help are used. Children's profiles are not
 * counted, and the reminder and freeze totals start from the day they began to be kept.
 */
function Learning({ days, cohorts }: { days: readonly LearningDay[]; cohorts: readonly LearningCohort[] }): React.JSX.Element {
  const sent = sumOf(days, 'reminders_sent');
  const followed = sumOf(days, 'reminders_followed');
  const repairs = sumOf(days, 'repairs');
  const freezes = sumOf(days, 'freezes_used');
  const learnerDays = sumOf(days, 'learners');
  const posterDays = sumOf(days, 'posters');
  return (
    <>
      <Section title="Week one" description="Of the people who started on a day in this range, the share who reached each step of a first learning week. Children’s profiles are not counted.">
        <div className="stats is-flat">
          {WEEK_ONE.map(({ measure, label }) => {
            const r = markAt(cohorts, measure);
            return <Stat key={measure} label={label} value={r ? `${Math.round(r.rate * 100)}%` : '—'} hint={r ? `of ${r.people.toLocaleString()}` : 'Too soon'} />;
          })}
        </div>
      </Section>

      <Section title="Learners per day" description="People who finished a lesson, a practice or a story that day.">
        <Bars points={days.filter((p) => p.learners !== undefined).map((p) => ({ day: p.day, value: p.learners ?? 0 }))} unit="learners" />
      </Section>

      {/* The evidence the Australian self-assessment rests on: Hevalo is used to learn, and posting stays a small part of it. */}
      <Section
        title="Learning beside posting"
        description="Each day’s learners and the people who posted or commented, added up over the range, a person counted once a day. Children’s profiles are not counted."
      >
        <div className="stats is-flat">
          <Stat label="Learner days" value={learnerDays === null ? '—' : learnerDays.toLocaleString()} />
          <Stat
            label="Posting days"
            value={posterDays === null ? '—' : posterDays.toLocaleString()}
            hint={learnerDays && posterDays !== null ? `${Math.round((posterDays / learnerDays) * 100)}% of the learner days` : undefined}
          />
        </div>
        <Bars points={days.filter((p) => p.learners !== undefined).map((p) => ({ day: p.day, value: p.posters ?? 0 }))} unit="people posting" />
      </Section>

      <Retention
        points={learningRetention(cohorts)}
        title="Came back to learn"
        description="Of the people who started on a day, the share who learned again a day, a week and a month later."
      />

      <Section title="Reminders and streak help">
        <div className="stats is-flat">
          <Stat
            label="Reminders followed by learning"
            value={sent && followed !== null ? `${Math.round((followed / sent) * 100)}%` : '—'}
            hint={sent ? `of ${sent.toLocaleString()} sent, within two hours` : 'None counted in this range'}
          />
          <Stat label="Streaks repaired" value={repairs === null ? '—' : repairs.toLocaleString()} />
          <Stat label="Freezes used" value={freezes === null ? '—' : freezes.toLocaleString()} hint={freezes === null ? 'Counted from the day this began' : undefined} />
        </div>
      </Section>
    </>
  );
}

/**
 * The members' funnel: for each place the plan page opens from, how often adults who are not members looked at it
 * (once a day each), and how many plans began there. Plans are sold on phones, so the rate is per phone look.
 */
function PlusFunnel({ rows }: { rows: readonly PlusFunnelRow[] | null }): React.JSX.Element {
  const seen = (rows ?? []).filter((r) => r.views.ios + r.views.android + r.views.web + r.starts > 0);
  const total = seen.reduce(
    (n, r) => ({ views: { ios: n.views.ios + r.views.ios, android: n.views.android + r.views.android, web: n.views.web + r.views.web }, starts: n.starts + r.starts, trials: n.trials + r.trials }),
    { views: { ios: 0, android: 0, web: 0 }, starts: 0, trials: 0 },
  );
  const pct = (rate: number | null): string => (rate === null ? '—' : `${(rate * 100).toFixed(rate < 0.1 ? 1 : 0)}%`);
  return (
    <Section
      title="Hevalo+ funnel"
      description="Where the plan page was opened from, how often adults who could join looked at it (each person once a day for each place), and how many plans began after opening it there. Only totals are kept."
    >
      {rows === null ? (
        <EmptyState title="The server does not count this yet." compact icon="chart" />
      ) : seen.length === 0 ? (
        <EmptyState title="Nobody opened the plan page in this range." compact icon="chart" />
      ) : (
        <>
          <div className="stats is-flat">
            <Stat label="Looks on a phone" value={(total.views.ios + total.views.android).toLocaleString()} hint={`${total.views.web.toLocaleString()} more on the website`} />
            <Stat label="Plans begun" value={total.starts.toLocaleString()} hint={`${total.trials.toLocaleString()} with a free week`} />
            <Stat label="Begun per phone look" value={pct(plusRate(total))} />
          </div>
          <div className="table-scroll">
            <table className="plus-funnel">
              <thead>
                <tr>
                  <th scope="col">Opened from</th>
                  <th scope="col">Phone looks</th>
                  <th scope="col">Website looks</th>
                  <th scope="col">Plans begun</th>
                  <th scope="col">Free weeks</th>
                  <th scope="col">Per phone look</th>
                </tr>
              </thead>
              <tbody>
                {seen.map((r) => (
                  <tr key={r.from}>
                    <th scope="row">{PLUS_FROM_NAMES[r.from]}</th>
                    <td>{(r.views.ios + r.views.android).toLocaleString()}</td>
                    <td>{r.views.web.toLocaleString()}</td>
                    <td>{r.starts.toLocaleString()}</td>
                    <td>{r.trials.toLocaleString()}</td>
                    <td>{pct(plusRate(r))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Section>
  );
}

function Funnel({ title, description, steps }: { title: string; description: string; steps: FunnelStep[] }): React.JSX.Element {
  const top = steps[0]?.users ?? 0;
  return (
    <Section title={title} description={description}>
      {steps.length === 0 || top === 0 ? (
        <EmptyState title="No one in this range yet." compact icon="chart" />
      ) : (
        <ol className="funnel">
          {steps.map((s, i) => {
            const pct = Math.round((s.users / top) * 100);
            return (
              <li key={s.step} className="funnel-step">
                <div className="funnel-label">
                  <span>{stepName(s.step)}</span>
                  <span className="subtle">
                    {s.users.toLocaleString()} · {pct}%
                  </span>
                </div>
                <div className="funnel-track" aria-hidden="true">
                  <div className="funnel-fill" style={{ width: `${pct}%` }} />
                </div>
                {i > 0 && <span className="funnel-step-rate">{Math.round(s.rateFromPrev * 100)}% of the step before</span>}
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

/**
 * Retention as a grid that fits a phone: a row per join day, newest first, a column per day after (1, 7, 30), each
 * cell the shaded share who came back, totals on top. Fourteen rows at first.
 */
export function Retention({
  points,
  title = 'Retention',
  description = 'Of the people who joined on a day, the share who came back a day, a week and a month later.',
}: {
  points: readonly RetentionPoint[];
  title?: string;
  description?: string;
}): React.JSX.Element {
  const [all, setAll] = useState(false);
  const dayNs = [...new Set(points.map((p) => p.dayN))].sort((a, b) => a - b);
  const cohorts = [...new Set(points.map((p) => p.cohortDay))].sort((a, b) => b.localeCompare(a));
  const shown = all ? cohorts : cohorts.slice(0, 14);
  const cell = new Map(points.map((p) => [`${p.cohortDay}|${p.dayN}`, p]));
  const sizeOf = (day: string): number => Math.max(0, ...points.filter((p) => p.cohortDay === day).map((p) => p.cohortSize));
  const after = (n: number): string => (n === 1 ? 'Next day' : n === 7 ? 'After a week' : n === 30 ? 'After a month' : `Day ${n}`);

  return (
    <Section title={title} description={description}>
      {cohorts.length === 0 ? (
        <EmptyState title="No group has been around long enough in this range." compact icon="chart" />
      ) : (
        <>
          <div className="stats is-flat retention-totals">
            {dayNs.map((n) => {
              const r = retentionAt(points, n);
              return <Stat key={n} label={after(n)} value={r ? `${Math.round(r.rate * 100)}%` : '—'} hint={r ? `of ${r.people.toLocaleString()}` : 'Too soon'} />;
            })}
          </div>
          <div className="cohorts" role="table" aria-label={`${title} by the day people joined`} style={{ '--cohort-cols': dayNs.length } as React.CSSProperties}>
            <div className="cohort-row is-head" role="row">
              <span role="columnheader">Joined</span>
              {dayNs.map((n) => (
                <span key={n} role="columnheader">
                  {after(n)}
                </span>
              ))}
            </div>
            {shown.map((day) => (
              <div key={day} className="cohort-row" role="row">
                <span role="rowheader" className="cohort-day">
                  {dayLabel(day)}
                  <span className="subtle">{sizeOf(day).toLocaleString()} joined</span>
                </span>
                {dayNs.map((n) => {
                  const p = cell.get(`${day}|${n}`);
                  if (!p || p.cohortSize === 0) {
                    return (
                      <span key={n} role="cell" className="cohort-cell is-empty" aria-label={`${after(n)}: not yet`}>
                        —
                      </span>
                    );
                  }
                  const pct = Math.round(p.rate * 100);
                  return (
                    <span
                      key={n}
                      role="cell"
                      className="cohort-cell"
                      style={{ '--share': Math.min(1, p.rate) } as React.CSSProperties}
                      title={`${p.retained.toLocaleString()} of ${p.cohortSize.toLocaleString()}`}
                      aria-label={`${after(n)}: ${pct}%, ${p.retained} of ${p.cohortSize}`}
                    >
                      {pct}%
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          {cohorts.length > shown.length && (
            <div className="load-more">
              <Button onClick={() => setAll(true)}>Show all {cohorts.length} days</Button>
            </div>
          )}
        </>
      )}
    </Section>
  );
}
