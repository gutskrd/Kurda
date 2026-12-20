import { useEffect, useId, useState } from 'react';
import { WELCOME_BACK_CARD_FROM, daysMissed, showWelcomeBack, welcomeBackTier, type WelcomeBackView, dateTag } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { HevaloWindow } from '../characters/HevaloWindow';
import { LinkButton } from '../components/Button';
import { CloseIcon } from '../components/icons';
import { learnedToday, type TodayView } from '../daily/today';
import { useLocale, useT } from '../i18n/I18nProvider';
import { showSnack } from '../lib/snack';
import { FROM_HOME } from './FirstLessonCard';
import './welcome-back.css';

/** Where the warm-up starts (pages/Review.tsx), and where Learn opens the road to change it (pages/Learn.tsx). */
const WARM_UP = '/app/learn/review?mode=warmup';
const LEARN = '/app/learn';
const NEXT_LESSON = '/app/learn/next';
/** The absence last put away on this browser, per account, and the last kept-streak day said, so each shows once. */
const PUT_AWAY_KEY = 'hevalo.welcomeBack.putAway';
const KEPT_KEY = 'hevalo.welcomeBack.kept';
const WINDOW_H = 96;

function readKey(key: string, userId: string): string | null {
  try {
    const value = localStorage.getItem(key);
    return value?.startsWith(`${userId}:`) ? value.slice(userId.length + 1) : null;
  } catch {
    return null;
  }
}

function writeKey(key: string, userId: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, `${userId}:${value}`);
  } catch {
    // Nowhere to keep it: it shows again on the next visit, which is harmless.
  }
}

/**
 * Whether Home greets a return after a gap, and with what (GET /me/welcome-back), asked only when the day's
 * `lastLearnedOn` shows three or more days missed. A day or two away that a freeze covered is said once as a note
 * instead. `putAway` hides the card for this absence on this browser, with Undo.
 */
export function useWelcomeBack(view: TodayView | null): { back: WelcomeBackView | null; putAway: () => void } {
  const t = useT();
  const { client, user } = useAuth();
  const who = user?.id ?? '';
  const [putAwaySince, setPutAwaySince] = useState(() => readKey(PUT_AWAY_KEY, who));
  const [back, setBack] = useState<WelcomeBackView | null>(null);
  const since = view?.lastLearnedOn ?? null;
  const missed = view ? daysMissed(since, view.today) : null;
  const learned = view ? learnedToday(view) : false;
  const wanted = !!who && missed !== null && missed >= WELCOME_BACK_CARD_FROM && !learned && since !== putAwaySince;

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void client.get<{ welcome: WelcomeBackView | null }>('/me/welcome-back').then((res) => {
      if (live && res.ok) setBack(res.data.welcome);
    });
    return () => {
      live = false;
    };
  }, [wanted, client]);

  // A day or two away that a freeze covered: the run lives on, so say so once, and only to someone shown a day count.
  const kept = view?.streak.freezeUsedOn ?? null;
  const keptNews =
    !!who && welcomeBackTier(missed) === 'kept' && view?.dailyStreak === true && view.streak.current > 0 && !!kept && !!since && kept > since && !learned;
  useEffect(() => {
    if (!keptNews || !kept || readKey(KEPT_KEY, who) === kept) return;
    writeKey(KEPT_KEY, who, kept);
    showSnack({ text: t('home.back.kept') });
  }, [keptNews, kept, who, t]);

  const putAway = (): void => {
    if (!back) return;
    const was = putAwaySince;
    writeKey(PUT_AWAY_KEY, who, back.since);
    setPutAwaySince(back.since);
    showSnack({
      text: t('home.back.hidden'),
      action: {
        label: t('common.undo'),
        onPress: () => {
          writeKey(PUT_AWAY_KEY, who, was);
          setPutAwaySince(was);
        },
      },
    });
  };
  return { back: view && showWelcomeBack(back, learned, putAwaySince) ? back : null, putAway };
}

/** A calendar day ('YYYY-MM-DD') in words, with its year only when it is not this year. */
function dayInWords(date: string, locale: string): string {
  const at = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(at.getTime())) return date;
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', timeZone: 'UTC' };
  if (at.getUTCFullYear() !== new Date().getFullYear()) options.year = 'numeric';
  try {
    return new Intl.DateTimeFormat(dateTag(locale), options).format(at);
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(at);
  }
}

/**
 * Home's welcome back, graded by time away (shared `welcomeBackTier`): Hevalo at his window, how long it has been and
 * that nothing was lost; from a week away what the learner built, from a month away where they began; then a short
 * warm-up as the one main button, with the lesson beside it, and a way to look at their road again. No gift, no
 * countdown, nothing about what was missed. Its ✕ puts it away for this absence.
 */
export function WelcomeBackCard({
  back,
  view,
  onPutAway,
  onRepair,
}: {
  back: WelcomeBackView;
  view: TodayView;
  onPutAway: () => void;
  /** Opens the day sheet, where the streak's win-back offer lives. */
  onRepair: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { user } = useAuth();
  const titleId = useId();
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const road = user?.road ?? null;
  const title = back.tier === 'memories' ? t('home.back.memoriesTitle') : back.tier === 'fresh' ? t('home.back.freshTitle') : t('home.back.title');
  const repair = view.dailyStreak === true ? view.streak.repair : null;

  let line: string;
  if (back.tier === 'fresh') line = t('home.back.fresh');
  else if (back.tier === 'memories') line = t('home.back.check');
  else if (back.tier === 'built') line = t('home.back.built');
  else line = t('home.back.warm');

  return (
    <section className="welcome-back" aria-labelledby={titleId}>
      <HevaloWindow size={WINDOW_H} className="welcome-back-art" />
      <div className="welcome-back-text">
        <p className="welcome-back-kicker">{t('home.back.away', { count: number(back.daysMissed) })}</p>
        <h2 className="welcome-back-title" id={titleId}>
          {title}
        </h2>
      </div>
      <button type="button" className="icon-btn welcome-back-hide" aria-label={t('home.back.hide')} title={t('home.back.hide')} onClick={onPutAway}>
        <CloseIcon size={18} />
      </button>
      <div className="welcome-back-body">
        {back.memories && (
          <p className="welcome-back-line">
            {t('home.back.began', { date: dayInWords(back.memories.startedOn, locale), lesson: back.memories.firstLesson })}
            {back.memories.firstStory && <> {t('home.back.story', { story: back.memories.firstStory })}</>}
          </p>
        )}
        <p className="welcome-back-line">{line}</p>
      </div>
      {back.built && (
        <dl className="welcome-back-stats">
          <div>
            <dt>{t('home.back.stat.days')}</dt>
            <dd>{number(back.built.daysLearned)}</dd>
          </div>
          <div>
            <dt>{t('home.back.stat.lessons')}</dt>
            <dd>{number(back.built.lessons)}</dd>
          </div>
          <div>
            <dt>{t('home.back.stat.best')}</dt>
            <dd>{number(back.built.longestStreak)}</dd>
          </div>
          {back.built.garden > 0 && (
            <div>
              <dt>{t('home.back.stat.garden')}</dt>
              <dd>{number(back.built.garden)}</dd>
            </div>
          )}
        </dl>
      )}
      {repair && repair.days > 0 && (
        <p className="welcome-back-note">
          {t('home.back.repair', { count: number(repair.days) })}{' '}
          <button type="button" className="link-btn" aria-haspopup="dialog" onClick={onRepair}>
            {t('home.back.repairHow')}
          </button>
        </p>
      )}
      <div className="welcome-back-actions">
        {back.warmup > 0 ? (
          <>
            <LinkButton block to={WARM_UP} state={{ from: FROM_HOME }}>
              {t('home.back.warmup')}
            </LinkButton>
            <LinkButton block variant="secondary" to={NEXT_LESSON} state={{ from: FROM_HOME }}>
              {t('home.back.lesson')}
            </LinkButton>
          </>
        ) : (
          <LinkButton block to={NEXT_LESSON} state={{ from: FROM_HOME }}>
            {t('home.back.lesson')}
          </LinkButton>
        )}
      </div>
      {road && back.tier !== 'warm' && (
        <LinkButton variant="ghost" size="sm" to={LEARN} state={{ editRoad: true }} className="welcome-back-road">
          {back.tier === 'fresh' ? t('home.back.road') : road.when ? t('home.back.whenChange') : t('home.back.when')}
        </LinkButton>
      )}
    </section>
  );
}
