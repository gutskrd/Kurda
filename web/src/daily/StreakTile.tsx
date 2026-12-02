import { useEffect, useMemo, useState } from 'react';
import { fireLevel, fireSizeToFit } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Fire } from '../components/Fire';
import { CoinIcon } from '../components/icons';
import { HomeTile, HomeTileSkeleton } from '../home/HomeTile';
import { readSeen, useMoment, writeSeen } from '../home/moments';
import { useLocale, useT } from '../i18n/I18nProvider';
import { DailySheet } from './DailySheet';
import { hasDailyZer } from './DailyZer';
import { dailyAction, useToday } from './today';
import './daily.css';

/** The square the fire is drawn to fit; the tile's stylesheet scales it to the drawing's box. */
const TILE_FIRE = 44;

/**
 * The streak's tile on Home: the fire at its stage, the days in a row and "day streak", with a coin on the fire's corner
 * while a Hevalo+ member's Zêr waits to be claimed. The fire stands still, and flickers once on the first visit of a new
 * day. One press opens the whole daily view (`DailySheet`), the week and today's Zêr included.
 */
export function StreakTile(): React.JSX.Element {
  const { user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const today = useToday();
  const [open, setOpen] = useState(false);
  const view = today.view;
  const who = user?.id ?? null;
  // Whether the fire has a new day to greet, settled once per answer so marking the day does not take it back.
  const newDay = useMemo(() => (view && who ? view.streak.current > 0 && readSeen(who).day !== view.today : undefined), [view, who]);
  const moment = useMoment('streak', view ? !!newDay : today.loading ? undefined : false);
  useEffect(() => {
    if (moment && view && who) writeSeen(who, { day: view.today });
  }, [moment, view, who]);

  if (!view) {
    if (today.loading) return <HomeTileSkeleton kind="streak" />;
    return (
      <HomeTile
        kind="streak"
        failed
        art={<Fire size={fireSizeToFit('cold', TILE_FIRE, TILE_FIRE)} level={fireLevel(0)} framed still />}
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
  const claim = zer && action === 'claim';
  return (
    <>
      <HomeTile
        kind="streak"
        art={
          <span className="home-tile-fire">
            <Fire size={fireSizeToFit(level.stage, TILE_FIRE, TILE_FIRE)} level={level} framed still />
          </span>
        }
        mark={
          claim ? (
            <span className="home-tile-mark is-coin">
              <CoinIcon size={16} />
            </span>
          ) : null
        }
        reward={claim}
        moment={moment}
        number={number(days)}
        label={days === 1 ? t('daily.view.unitOne') : t('daily.view.unit')}
        name={zerWords ? `${streakWords}. ${zerWords}` : streakWords}
        dialog
        onClick={() => setOpen(true)}
      />
      <DailySheet open={open} onClose={() => setOpen(false)} today={today} />
    </>
  );
}
