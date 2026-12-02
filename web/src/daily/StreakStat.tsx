import { useEffect, useMemo } from 'react';
import { fireColours, fireLevel, fireSizeToFit } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Fire } from '../components/Fire';
import { CoinIcon } from '../components/icons';
import { TodayStat, TodayStatSkeleton } from '../home/TodayStat';
import { readSeen, useMoment, writeSeen } from '../home/moments';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useDarkPage } from '../theme/useDarkPage';
import { hasDailyZer } from './DailyZer';
import { dailyAction, type Today } from './today';
import './daily.css';

/** The square the fire is drawn to fit, the card's largest drawing box, so the stylesheet only ever scales it down. */
const STAT_FIRE = 72;

/**
 * The streak's column on Home's "Today" card: the fire at its stage, the days in a row and "day streak", with a coin on
 * the fire's corner while a Hevalo+ member's Zêr waits to be claimed. The fire stands still and flickers once on the
 * first visit of a new day. A press opens the whole daily view (`DailySheet`, held by the card), the week and today's
 * Zêr included. A failed read keeps the column, and a press reads again.
 */
export function StreakStat({ today, onOpen }: { today: Today; onOpen: () => void }): React.JSX.Element {
  const { user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const dark = useDarkPage();
  const view = today.view;
  const who = user?.id ?? null;
  // Whether the fire has a new day to greet, settled once per answer so marking the day does not take it back.
  const newDay = useMemo(() => (view && who ? view.streak.current > 0 && readSeen(who).day !== view.today : undefined), [view, who]);
  const moment = useMoment('streak', view ? !!newDay : today.loading ? undefined : false);
  useEffect(() => {
    if (moment && view && who) writeSeen(who, { day: view.today });
  }, [moment, view, who]);

  if (!view) {
    if (today.loading) return <TodayStatSkeleton kind="streak" />;
    return (
      <TodayStat
        kind="streak"
        failed
        art={<Fire size={fireSizeToFit('cold', STAT_FIRE, STAT_FIRE)} level={fireLevel(0)} framed still />}
        number="–"
        label={t('daily.view.unit')}
        name={[t('profile.stat.streak'), t('net.loadFailed'), t('common.retry')].join('. ')}
        onClick={today.reload}
      />
    );
  }

  const days = view.streak.current;
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const action = dailyAction(view.daily);
  const level = fireLevel(days);
  const streakWords = days > 0 ? t('learn.today.streak', { count: number(days) }) : t('learn.today.noStreak');
  const zer = hasDailyZer(view.daily);
  const zerWords = !zer
    ? null
    : action === 'claim'
      ? t('daily.card.claim', { amount: number(view.daily.reward) })
      : action === 'learnFirst'
        ? t('daily.card.learn', { amount: number(view.daily.reward) })
        : t('daily.card.taken');
  return (
    <TodayStat
      kind="streak"
      art={
        <span className="today-stat-fire">
          <Fire size={fireSizeToFit(level.stage, STAT_FIRE, STAT_FIRE)} level={level} framed still />
        </span>
      }
      mark={
        zer && action === 'claim' ? (
          <span className="today-stat-mark is-coin">
            <CoinIcon size={16} />
          </span>
        ) : null
      }
      glow={fireColours({ stage: level.stage, scheme: dark ? 'dark' : 'light' }).glow?.colour}
      moment={moment}
      number={number(days)}
      label={days === 1 ? t('daily.view.unitOne') : t('daily.view.unit')}
      name={zerWords ? `${streakWords}. ${zerWords}` : streakWords}
      dialog
      onClick={onOpen}
    />
  );
}
