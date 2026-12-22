import { useState } from 'react';
import {
  BREAK_MAX_DAYS,
  addDays,
  breakDayOpen,
  breakLength,
  breakMonths,
  figureDigits,
  localeDir,
  monthWeeks,
  shiftMonth,
  tapBreakDay,
  weekdayName,
  type BreakPick,
  type BreakRefusal,
  type StreakHolds,
  dateTag,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { MONTH_KEY } from '../auth/BirthMonthFields';
import { Button } from '../components/Button';
import { ChevronIcon, MoonIcon } from '../components/icons';
import { useLocale, useT, type Translate } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { describeError } from '../lib/api';
import { haptic } from '../lib/haptics';
import { namesDates } from '../parental/api';

/**
 * The weekly rest day and planned breaks (shared streak-holds): a row in the day sheet saying what is set, and the step it
 * opens, where a weekday is chosen and a break is picked on a calendar, first day then last. The server decides; each
 * change answers with what the sheet then shows.
 */

/**
 * A calendar day ('YYYY-MM-DD') said in full in the reader's language, or briefly with `short`. Where the browser has no
 * dates for the language (Kurdish, often) the app's own day and month names stand in.
 */
function dayWords(t: Translate, date: string, locale: string, short = false): string {
  const at = new Date(`${date}T00:00:00Z`);
  if (namesDates(locale)) {
    const options: Intl.DateTimeFormatOptions = short ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' };
    return new Intl.DateTimeFormat(dateTag(locale), options).format(at);
  }
  const day = `${figureDigits(locale)(at.getUTCDate())} ${t(MONTH_KEY[at.getUTCMonth()]!)}`;
  return short ? day : `${weekdayName(at.getUTCDay(), locale)}${localeDir(locale) === 'rtl' ? '،' : ','} ${day}`;
}

/** A calendar month ('YYYY-MM') with its year, as the calendar heads it. */
function monthWords(t: Translate, month: string, locale: string): string {
  if (namesDates(locale)) return new Intl.DateTimeFormat(dateTag(locale), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
  return `${t(MONTH_KEY[Number(month.slice(5)) - 1]!)} ${figureDigits(locale)(month.slice(0, 4))}`;
}

const REFUSED: Record<BreakRefusal, MessageKey> = {
  order: 'daily.rest.refused.order',
  too_soon: 'daily.rest.refused.too_soon',
  too_far: 'daily.rest.refused.too_far',
  too_long: 'daily.rest.refused.too_long',
  overlap: 'daily.rest.refused.overlap',
  year: 'daily.rest.refused.year',
};

/** The row: a moon, the name, and what is set now (a break first, then the next rest day). */
export function RestRow({ holds, today, onOpen }: { holds: StreakHolds; today: string; onOpen: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const note = holds.break
    ? holds.break.from <= today
      ? t('daily.rest.rowBreak', { date: dayWords(t, holds.break.until, locale, true) })
      : t('daily.rest.rowPlanned', { date: dayWords(t, holds.break.from, locale, true) })
    : holds.nextRest
      ? t('daily.rest.rowNext', { date: dayWords(t, holds.nextRest, locale) })
      : t('daily.rest.rowNone');
  return (
    <button type="button" className="daily-row" onClick={onOpen}>
      <span className="daily-row-icon rest-row-icon" aria-hidden="true">
        <MoonIcon size={18} />
      </span>
      <span className="daily-row-words">
        {t('daily.rest.row')}
        <span className="rest-row-note">{note}</span>
      </span>
      <ChevronIcon size={18} className="daily-row-go" />
    </button>
  );
}

/** The step: the weekly rest day, then the break under way or planned, or the calendar to plan one. */
export function RestStep({
  holds,
  today,
  weekStart,
  onBack,
  onChange,
}: {
  holds: StreakHolds;
  today: string;
  weekStart: number;
  onBack: () => void;
  onChange: (holds: StreakHolds) => void;
}): React.JSX.Element {
  const t = useT();
  return (
    <div className="daily daily-step rest-step">
      <button type="button" className="daily-back" onClick={onBack}>
        <ChevronIcon size={18} className="daily-back-icon" />
        {t('daily.back')}
      </button>
      <h2 className="daily-step-title">{t('daily.rest.title')}</h2>
      <p className="rest-lead">{t('daily.rest.lead')}</p>
      <RestDayPicker holds={holds} today={today} weekStart={weekStart} onChange={onChange} />
      <BreakPlanner holds={holds} today={today} weekStart={weekStart} onChange={onChange} />
    </div>
  );
}

/** None or one of the seven days, in the reader's week order, with when the next rest day comes. */
function RestDayPicker({
  holds,
  today,
  weekStart,
  onChange,
}: {
  holds: StreakHolds;
  today: string;
  weekStart: number;
  onChange: (holds: StreakHolds) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client } = useAuth();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = holds.rest?.weekday ?? null;

  async function choose(weekday: number | null): Promise<void> {
    if (busy || weekday === chosen) return;
    setBusy(true);
    setProblem(null);
    const res = await client.put<{ holds: StreakHolds }>('/me/streak/rest-day', { weekday });
    setBusy(false);
    if (!res.ok) {
      setProblem(describeError(res.error, t));
      return;
    }
    haptic('correct');
    onChange(res.data.holds);
  }

  const days = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
  // A changed day begins a week after the last, so the next one may be further off than the weekday suggests.
  const waits = holds.rest !== null && holds.rest.from > addDays(today, 1);
  return (
    <section className="daily-card rest-card" aria-labelledby="rest-weekly-title">
      <h3 className="daily-card-title" id="rest-weekly-title">
        {t('daily.rest.weekly')}
      </h3>
      <div className="rest-days" role="group" aria-labelledby="rest-weekly-title" aria-busy={busy}>
        <button type="button" className={`rest-chip rest-chip-none${chosen === null ? ' is-on' : ''}`} aria-pressed={chosen === null} onClick={() => void choose(null)}>
          {t('daily.rest.none')}
        </button>
        {days.map((day) => (
          <button
            key={day}
            type="button"
            className={`rest-chip${chosen === day ? ' is-on' : ''}`}
            aria-pressed={chosen === day}
            aria-label={weekdayName(day, locale)}
            onClick={() => void choose(day)}
          >
            {weekdayName(day, locale, 'narrow')}
          </button>
        ))}
      </div>
      {holds.nextRest && (
        <p className="rest-note">
          {t('daily.rest.next', { date: dayWords(t, holds.nextRest, locale) })}
          {waits && <> {t('daily.rest.waits')}</>}
        </p>
      )}
      {problem && (
        <p className="rest-problem" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}

/**
 * The break: one under way or planned, with a way to end or cancel it, or else a month calendar on which a break is
 * picked by its first and last days, with the year's days left and why the server refused one, if it did.
 */
function BreakPlanner({
  holds,
  today,
  weekStart,
  onChange,
}: {
  holds: StreakHolds;
  today: string;
  weekStart: number;
  onChange: (holds: StreakHolds) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client } = useAuth();
  const months = breakMonths(today);
  const [month, setMonth] = useState(months.first);
  const [pick, setPick] = useState<BreakPick>({ from: null, until: null });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const left = holds.breakDaysLeft;
  const pause = holds.break;

  async function send(call: () => ReturnType<typeof client.post<{ holds: StreakHolds }>>): Promise<void> {
    setBusy(true);
    setProblem(null);
    const res = await call();
    setBusy(false);
    if (!res.ok) {
      const reason = (res.error.details as { reason?: string } | undefined)?.reason;
      setProblem(reason && reason in REFUSED ? t(REFUSED[reason as BreakRefusal]) : describeError(res.error, t));
      haptic('wrong');
      return;
    }
    haptic('correct');
    setPick({ from: null, until: null });
    onChange(res.data.holds);
  }

  // A break that goes on past today, or is still to come, is shown with a way out; one ending today leaves room to plan.
  if (pause && pause.until > today) {
    const under = pause.from <= today;
    return (
      <section className="daily-card rest-card" aria-labelledby="rest-break-title">
        <h3 className="daily-card-title" id="rest-break-title">
          {t('daily.rest.break')}
        </h3>
        <p className="rest-break-now">
          {under
            ? t('daily.rest.on', { date: dayWords(t, pause.until, locale) })
            : t('daily.rest.planned', { from: dayWords(t, pause.from, locale), until: dayWords(t, pause.until, locale) })}
        </p>
        <Button variant="secondary" onClick={() => void send(() => client.delete<{ holds: StreakHolds }>('/me/streak/break'))} busy={busy}>
          {under ? t('daily.rest.end') : t('daily.rest.cancel')}
        </Button>
        {problem && (
          <p className="rest-problem" role="alert">
            {problem}
          </p>
        )}
      </section>
    );
  }

  const monthName = monthWords(t, month, locale);
  const prompt =
    pick.from === null
      ? t('daily.rest.pickFirst')
      : pick.until === null
        ? t('daily.rest.pickLast')
        : breakLength(pick.from, pick.until) === 1
          ? t('daily.rest.pickedOne', { from: dayWords(t, pick.from, locale, true) })
          : t('daily.rest.picked', {
              count: number(breakLength(pick.from, pick.until)),
              from: dayWords(t, pick.from, locale, true),
              until: dayWords(t, pick.until, locale, true),
            });
  const inPick = (date: string): 'start' | 'end' | 'inside' | null => {
    if (pick.from === null) return null;
    const until = pick.until ?? pick.from;
    if (date === pick.from) return 'start';
    if (date === until) return 'end';
    return date > pick.from && date < until ? 'inside' : null;
  };
  // The band behind a picked break of two days or more, so the days between read as one stretch.
  const band = (date: string): string => {
    const place = pick.until !== null && pick.until !== pick.from ? inPick(date) : null;
    return place ? `rest-band is-${place}` : '';
  };
  return (
    <section className="daily-card rest-card" aria-labelledby="rest-break-title">
      <h3 className="daily-card-title" id="rest-break-title">
        {t('daily.rest.break')}
      </h3>
      {pause && <p className="rest-break-now">{t('daily.rest.endsToday')}</p>}
      <p className="rest-note">{t('daily.rest.breakLead', { max: number(BREAK_MAX_DAYS) })}</p>
      {left === 0 ? (
        <p className="rest-note">{t('daily.rest.noneLeft')}</p>
      ) : (
        <>
          <div className="rest-month">
            <button
              type="button"
              className="icon-btn rest-month-go is-back"
              aria-label={t('daily.rest.prevMonth')}
              disabled={month <= months.first}
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <ChevronIcon size={18} />
            </button>
            <span className="rest-month-name" aria-live="polite">
              {monthName}
            </span>
            <button
              type="button"
              className="icon-btn rest-month-go"
              aria-label={t('daily.rest.nextMonth')}
              disabled={month >= months.last}
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <ChevronIcon size={18} />
            </button>
          </div>
          <table className="rest-calendar">
            <thead>
              <tr>
                {Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7).map((day) => (
                  <th key={day} scope="col" abbr={weekdayName(day, locale)}>
                    {weekdayName(day, locale, 'narrow')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthWeeks(month, weekStart).map((week, w) => (
                <tr key={w}>
                  {week.map((date, d) =>
                    date === null ? (
                      <td key={d} />
                    ) : (
                      <td key={date} className={band(date) || undefined}>
                        <button
                          type="button"
                          className={`rest-cal-day${inPick(date) ? ` is-${inPick(date)}` : ''}${date === today ? ' is-today' : ''}`}
                          aria-label={dayWords(t, date, locale)}
                          aria-pressed={inPick(date) !== null}
                          disabled={busy || !breakDayOpen(pick, date, today, left)}
                          onClick={() => setPick(tapBreakDay(pick, date, today, left))}
                        >
                          {new Intl.NumberFormat(locale, { useGrouping: false }).format(Number(date.slice(8)))}
                        </button>
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="rest-pick" aria-live="polite">
            {prompt}
          </p>
          <Button
            variant="primary"
            block
            disabled={pick.from === null}
            whyDisabled={t('daily.rest.pickFirst')}
            busy={busy}
            onClick={() => {
              if (pick.from === null) return;
              const from = pick.from;
              const until = pick.until ?? pick.from;
              void send(() => client.post<{ holds: StreakHolds }>('/me/streak/break', { from, until }));
            }}
          >
            {t('daily.rest.plan')}
          </Button>
          <p className="rest-note">{left === 1 ? t('daily.rest.leftOne') : t('daily.rest.left', { count: number(left) })}</p>
        </>
      )}
      {problem && (
        <p className="rest-problem" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
