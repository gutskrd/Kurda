import { useEffect, useId, useState } from 'react';
import {
  addDays,
  numberText,
  splitWeeks,
  weekRecap,
  weekRecapDue,
  weekdayName,
  type WeekRecap,
  type WeekRecapExtras,
  type WeekRecapHeadline,
  type WeekRecapStatKey,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { CheckIcon, CloseIcon, IceIcon, MoonIcon } from '../components/icons';
import type { TodayView } from '../daily/today';
import type { MessageKey } from '../i18n/en';
import { useLocale, useT } from '../i18n/I18nProvider';
import { showSnack } from '../lib/snack';
import { leagueName } from '../ranks/names';
import './week-recap.css';

/** The week last put away on this browser, per account, as `<account>:<its first day>`, so a card put away stays away. */
const PUT_AWAY_KEY = 'hevalo.weekRecap.putAway';

const TITLE: Record<WeekRecapHeadline, MessageKey> = {
  first: 'home.recap.title.first',
  everyDay: 'home.recap.title.everyDay',
  strong: 'home.recap.title.strong',
  good: 'home.recap.title.good',
  start: 'home.recap.title.start',
};

const STAT: Record<WeekRecapStatKey, MessageKey> = {
  lessons: 'home.back.stat.lessons',
  xp: 'home.recap.stat.xp',
  stories: 'home.recap.stat.stories',
  practice: 'home.recap.stat.practice',
  words: 'home.recap.stat.words',
  garden: 'home.recap.stat.garden',
};

function readPutAway(userId: string): string | null {
  try {
    const value = localStorage.getItem(PUT_AWAY_KEY);
    return value?.startsWith(`${userId}:`) ? value.slice(userId.length + 1) : null;
  } catch {
    return null;
  }
}

function writePutAway(userId: string, week: string | null): void {
  try {
    if (week === null) localStorage.removeItem(PUT_AWAY_KEY);
    else localStorage.setItem(PUT_AWAY_KEY, `${userId}:${week}`);
  } catch {
    // Nowhere to keep it: the card shows again on the next visit this week, which is harmless.
  }
}

/**
 * Last week's card (GET /me/week-recap with the days GET /me/today already holds), asked for only in the first days of
 * a new week after a week with learning, and not while `held`, when Home greets a return or someone new instead.
 * `putAway` hides it on this browser until next week, with Undo.
 */
export function useWeekRecap(view: TodayView | null, held: boolean): { recap: WeekRecap | null; putAway: () => void } {
  const t = useT();
  const { client, user } = useAuth();
  const who = user?.id ?? '';
  // Read on each render rather than once, so it follows the account even when the page opens before it is known.
  const [, setStored] = useState(0);
  const putAwayWeek = who ? readPutAway(who) : null;
  const [extras, setExtras] = useState<WeekRecapExtras | null>(null);
  const weeks = view ? splitWeeks(view) : null;
  const weekOf = weeks?.last[0]?.date ?? null;
  const wanted = !!who && !held && !!weeks && weekRecapDue(weeks) && weekOf !== putAwayWeek;
  const weekStart = view?.weekStart ?? 1;

  // Asked once per week: a card held back and shown again uses the answer it already has.
  const ask = wanted && extras?.weekOf !== weekOf;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    void client.get<{ recap: WeekRecapExtras | null }>(`/me/week-recap?weekStart=${weekStart}`).then((res) => {
      if (live && res.ok) setExtras(res.data.recap);
    });
    return () => {
      live = false;
    };
  }, [ask, weekStart, client]);

  // Only extras for the week the days describe, so a card never mixes one week's days with another's numbers.
  const recap = wanted && weeks && extras && extras.weekOf === weekOf ? weekRecap(weeks.last, extras) : null;
  const putAway = (): void => {
    if (!recap) return;
    const was = putAwayWeek;
    writePutAway(who, recap.weekOf);
    setStored((n) => n + 1);
    showSnack({
      text: t('home.recap.hidden'),
      action: {
        label: t('common.undo'),
        onPress: () => {
          writePutAway(who, was);
          setStored((n) => n + 1);
        },
      },
    });
  };
  return { recap, putAway };
}

/**
 * Home's look back at last week, in the welcome back's shape: the headline by days learned, the seven days as dots,
 * up to four numbers, then a lesson milestone and the league's word when there is one. It only looks back: the day's
 * row under it keeps the one button. Nothing compares the learner with anyone, apart from an adult's own place in
 * their league group.
 */
export function WeekRecapCard({ recap, onPutAway }: { recap: WeekRecap; onPutAway: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const titleId = useId();
  const number = (n: number): string => numberText(n, locale);
  const daysLine = t('home.recap.days', { count: number(recap.daysLearned), total: number(recap.days.length) });
  const league = recap.league;
  let leagueLine: string | null = null;
  if (league?.mode === 'league' && league.outcome) {
    const tier = league.outcome === 'stayed' ? league.tier : (league.tierAfter ?? league.tier);
    const result = tier ? t(`leagues.result.${league.outcome}`, { tier: leagueName(t, tier) }) : null;
    const place = league.rank !== null && league.groupSize !== null ? t('home.recap.place', { rank: number(league.rank), size: number(league.groupSize) }) : null;
    leagueLine = [result, place].filter(Boolean).join(' ') || null;
  } else if (league?.mode === 'personal') {
    leagueLine = t('leagues.result.personalMet');
  }

  return (
    <section className="week-recap" aria-labelledby={titleId}>
      <div className="week-recap-text">
        <p className="week-recap-kicker">{t('home.recap.kicker')}</p>
        <h2 className="week-recap-title" id={titleId}>
          {t(TITLE[recap.headline])}
        </h2>
      </div>
      <button type="button" className="icon-btn week-recap-hide" aria-label={t('home.back.hide')} title={t('home.back.hide')} onClick={onPutAway}>
        <CloseIcon size={18} />
      </button>
      <div className="week-recap-week">
        <ol className="week-recap-days" aria-label={daysLine}>
          {recap.days.map((state, i) => {
            const date = addDays(recap.weekOf, i);
            return (
              <li key={date} className={`week-recap-day is-${state}`} aria-hidden="true">
                <span className="week-recap-initial">{weekdayName(new Date(`${date}T00:00:00Z`).getUTCDay(), locale, 'narrow')}</span>
                <span className={`week-recap-dot${state === 'kept' ? ' hue-blue' : ''}`}>
                  {state === 'learned' ? <CheckIcon size={14} /> : state === 'kept' ? <IceIcon size={14} /> : state === 'rest' ? <MoonIcon size={13} /> : null}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="week-recap-line" aria-hidden="true">
          {daysLine}
        </p>
      </div>
      {recap.stats.length > 0 && (
        <dl className="week-recap-stats">
          {recap.stats.map((s) => (
            <div key={s.key}>
              <dt>{t(STAT[s.key])}</dt>
              <dd>{number(s.value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {(recap.headline === 'start' || recap.milestone !== null || leagueLine) && (
        <div className="week-recap-notes">
          {recap.milestone !== null && <p className="week-recap-note is-milestone">{t('home.recap.milestone', { count: number(recap.milestone) })}</p>}
          {leagueLine && <p className="week-recap-note">{leagueLine}</p>}
          {recap.headline === 'start' && <p className="week-recap-note">{t('home.recap.start')}</p>}
        </div>
      )}
    </section>
  );
}
