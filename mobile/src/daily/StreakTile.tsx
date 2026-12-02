import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Animated, StyleSheet } from 'react-native';
import { fireLevel, fireSizeToFit } from '@kurda/shared';
import { HomeTile, HomeTileSkeleton, useTileSize } from '../home/HomeTile';
import { useMoment, usePlayOnce, useSeen } from '../home/moments';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { dailyAction, hasDailyZer } from '../rewards/daily';
import { Fire } from '../theme/Fire';
import { Icon } from '../theme/Icon';
import { DailySheet } from './DailySheet';
import { useToday } from './today';

/** How long the new day's flicker takes. */
const FLICKER_MS = 1100;
/** A fire is wider than it is tall, so it may reach past the square's sides to stand as large as its neighbours. */
const FIRE_REACH = 1.24;

/**
 * The streak's tile on Home, as on the website: the fire at its stage, the days in a row and "day streak", with a coin
 * on the fire's corner while a Hevalo+ member's Zêr waits to be claimed. The fire stands still and flickers once on the
 * first visit of a new day. A tap opens the whole daily view (`DailySheet`), the week and today's Zêr included. It is
 * read again each time Home comes back; a failed read keeps the tile, and a tap reads again.
 */
export function StreakTile({ onLearn }: { onLearn?: () => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { art } = useTileSize();
  const today = useToday();
  const [open, setOpen] = useState(false);
  // The first focus is the first load; each later one asks again, since a lesson may have changed the day.
  const { reload } = today;
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) reload();
      seen.current = true;
    }, [reload]),
  );

  const view = today.view;
  const kept = useSeen();
  // Whether the fire has a new day to greet, against what this device last showed.
  const news = useMemo(
    () => (view && kept.ready ? { has: view.streak.current > 0 && kept.read().day !== view.today } : today.failed ? { has: false } : undefined),
    [view, kept.ready, kept.visit, today.failed],
  );
  const moment = useMoment('streak', news);
  useEffect(() => {
    if (moment && view) kept.remember({ day: view.today });
  }, [moment, view]);
  const flicker = usePlayOnce(moment, FLICKER_MS);

  if (!view) {
    if (!today.failed) return <HomeTileSkeleton kind="streak" />;
    return (
      <HomeTile
        kind="streak"
        failed
        art={<Fire size={fireSizeToFit('cold', art * FIRE_REACH, art)} level={fireLevel(0)} framed still />}
        number="–"
        label={t('daily.view.unit')}
        name={[t('profile.stat.streak'), t('net.loadFailed'), t('common.retry')].join('. ')}
        onPress={reload}
      />
    );
  }

  const days = view.streak.current;
  const n = (v: number) => formatNumber(v, locale);
  const action = dailyAction(view.daily);
  const level = fireLevel(days);
  const streakWords = days > 0 ? t(days === 1 ? 'streak.day' : 'streak.days', { count: n(days) }) : t('learn.today.streakStart');
  // The daily Zêr is a member's: anyone else's tile is the streak alone.
  const zer = hasDailyZer(view.daily);
  const zerWords = !zer
    ? null
    : action === 'claim'
      ? t('daily.card.claim', { amount: n(view.daily.reward) })
      : action === 'learnFirst'
        ? t('daily.card.learn', { amount: n(view.daily.reward) })
        : t('daily.card.taken');
  const claim = zer && action === 'claim';
  const scaleY = flicker.interpolate({ inputRange: [0, 0.18, 0.36, 0.56, 0.76, 1], outputRange: [1, 1.12, 0.95, 1.06, 0.98, 1] });
  const scaleX = flicker.interpolate({ inputRange: [0, 0.18, 0.36, 0.56, 0.76, 1], outputRange: [1, 1.06, 0.97, 1.03, 0.99, 1] });
  return (
    <>
      <HomeTile
        kind="streak"
        art={
          <Animated.View style={[styles.fire, { transform: [{ scaleX }, { scaleY }] }]} testID={moment ? 'streak-tile-flicker' : undefined}>
            <Fire size={fireSizeToFit(level.stage, art * FIRE_REACH, art)} level={level} framed still />
          </Animated.View>
        }
        mark={claim ? <Icon name="coin" size={18} /> : null}
        reward={claim}
        number={n(days)}
        label={days === 1 ? t('daily.view.unitOne') : t('daily.view.unit')}
        name={zerWords ? `${streakWords}. ${zerWords}` : streakWords}
        onPress={() => setOpen(true)}
      />
      <DailySheet visible={open} onClose={() => setOpen(false)} today={today} onLearn={onLearn} />
    </>
  );
}

const styles = StyleSheet.create({
  // Flickers from its base, where the logs are.
  fire: { alignItems: 'center', justifyContent: 'center', transformOrigin: 'bottom' },
});
