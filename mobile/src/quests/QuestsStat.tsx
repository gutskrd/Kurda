import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, RadialGradient, Stop } from 'react-native-svg';
import type { Quest, QuestDay } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { TodayStat, TodayStatSkeleton, useStatArt } from '../home/TodayStat';
import { useMoment, usePlayOnce, useSeen } from '../home/moments';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { ChestArt } from './ChestArt';

/** How long a newly ready chest's glow takes to swell in. */
const GLOW_MS = 1600;
/** The ring reaches a little past the square, so the chest inside it is drawn as large as the other columns' drawings. */
const RING_REACH = 1.12;
/** The chest's width against the square. */
const CHEST_SHARE = 0.7;

/** Today's quests as Home's card reads them, again whenever Home comes into view. */
export interface QuestToday {
  day: QuestDay | null;
  status: 'loading' | 'ready' | 'failed';
  reload: () => void;
  /** Chests ready to open, today's and earlier days'. */
  chests: Quest[];
  /** Today's quests done. */
  done: number;
}

export function useQuestToday(): QuestToday {
  const { client } = useAuth();
  const [day, setDay] = useState<QuestDay | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const load = useCallback(() => {
    let live = true;
    void client.get<QuestDay>('/me/quests').then((res) => {
      if (!live) return;
      if (res.ok && Array.isArray(res.data?.quests)) setDay(res.data);
      // A failed reload keeps what was shown.
      setStatus((was) => (res.ok ? 'ready' : was === 'ready' ? 'ready' : 'failed'));
    });
    return () => {
      live = false;
    };
  }, [client]);
  useFocusEffect(load);
  const reload = useCallback(() => {
    setStatus('loading');
    load();
  }, [load]);
  // An earlier day's unopened chest counts as waiting, as today's do.
  const chests = useMemo(() => (day ? [...day.quests, ...(day.waiting ?? [])].filter((q) => q.claimable) : []), [day]);
  const done = day ? day.quests.filter((q) => q.progress >= q.target).length : 0;
  return { day, status, reload, chests, done };
}

/**
 * Today's quests as the middle column of Home's "Today" card, as on the website: the next chest inside a ring of one arc
 * per quest, each filling with its progress, and how many are done ("1/3"). While a chest waits, today's or an earlier
 * day's, a soft gold glow sits behind it; it swells in once when a new one is ready. A tap opens the quests in full
 * (QuestsScreen), where chests are opened. A failed read keeps the column, and a tap reads again.
 */
export function QuestsStat({ quests, onOpen }: { quests: QuestToday; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const art = useStatArt();
  const { day, status, chests, done } = quests;
  const { ready: seenReady, visit, read: readSeen, remember } = useSeen();
  // A chest this device has not glowed for yet: the visit's own news, so each visit hears it again.
  const news = useMemo(() => {
    if (day && seenReady) {
      const glowed = new Set(readSeen().chests ?? []);
      return { has: chests.some((q) => !glowed.has(q.id)), visit };
    }
    return status === 'failed' ? { has: false, visit } : undefined;
  }, [day, chests, seenReady, visit, readSeen, status]);
  const moment = useMoment('quests', news);
  useEffect(() => {
    if (moment) remember({ chests: chests.map((q) => q.id) });
  }, [moment, chests, remember]);
  const glow = usePlayOnce(moment, GLOW_MS);

  if (status === 'loading') return <TodayStatSkeleton kind="quests" />;
  if (!day) {
    return (
      <TodayStat
        kind="quests"
        failed
        art={<ChestArt tier="common" size={art * CHEST_SHARE} />}
        number="–"
        label={t('home.tile.quests')}
        name={t('quests.loadFailed')}
        onPress={quests.reload}
      />
    );
  }

  const n = (v: number) => formatNumber(v, locale);
  const ready = chests[0] ?? null;
  // The chest drawn is the next one to open, or the last quest's while none waits.
  const chest = ready ?? day.quests[day.quests.length - 1] ?? null;
  const summary = day.quests.length > 0 ? t('quests.card.summary', { done: n(done), total: n(day.quests.length) }) : t('quests.empty');
  return (
    <TodayStat
      kind="quests"
      art={
        <>
          {ready ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.layer, { opacity: glow, transform: [{ scale: glow.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0.6, 1.15, 1] }) }] }]}
              testID={moment ? 'quests-stat-glow-swelling' : 'quests-stat-glow'}
            >
              <Glow size={art * 1.4} />
            </Animated.View>
          ) : null}
          <View pointerEvents="none" style={styles.layer}>
            <QuestRing quests={day.quests} size={art * RING_REACH} />
          </View>
          <ChestArt tier={chest?.chest ?? 'common'} size={art * CHEST_SHARE} open={chest?.claimed ?? false} testID="quests-stat-chest" />
        </>
      }
      glow={colors.gold}
      number={day.quests.length > 0 ? `${n(done)}/${n(day.quests.length)}` : '–'}
      label={t('home.tile.quests')}
      name={[t('quests.title'), summary, ready ? t('quests.ready') : null].filter(Boolean).join(', ')}
      onPress={onOpen}
    />
  );
}

/** Today's quests as a ring of arcs, one per quest, each filling in gold with its progress, clockwise in the reading direction. */
function QuestRing({ quests, size }: { quests: readonly Quest[]; size: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const count = Math.max(1, quests.length);
  const r = 22;
  const around = 2 * Math.PI * r;
  // The space between two arcs, in the ring's own units; the rounded ends take a little of it.
  const gap = count > 1 ? 7 : 0;
  const arc = around / count - gap;
  return (
    <View style={dir.rtl ? styles.mirrored : null} testID="quests-stat-ring">
      <Svg width={size} height={size} viewBox="0 0 48 48">
        {(quests.length > 0 ? quests : [null]).map((q, i) => {
          const share = q && q.target > 0 ? Math.min(1, q.progress / q.target) : 0;
          const turn = -90 + (360 / count) * i + (gap / around) * 180;
          return (
            <G key={q?.id ?? 'none'} transform={`rotate(${turn} 24 24)`}>
              <Circle
                cx={24}
                cy={24}
                r={r}
                fill="none"
                stroke={colors.controlTrack}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray={`${arc} ${around}`}
              />
              {share > 0 ? (
                <Circle
                  cx={24}
                  cy={24}
                  r={r}
                  fill="none"
                  stroke={colors.gold}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeDasharray={`${arc * share} ${around}`}
                  testID={share >= 1 ? 'quests-stat-arc-done' : 'quests-stat-arc'}
                />
              ) : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

/** The soft gold light behind a waiting chest, fading out from its middle. */
function Glow({ size }: { size: number }): React.JSX.Element {
  const { colors } = useTheme();
  const id = `glow${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={colors.gold} stopOpacity={0.34} />
          <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={50} fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  // The glow and the ring stack behind the chest, centred on the drawing's square and free to reach past it.
  layer: { position: 'absolute', alignItems: 'center', justifyContent: 'center', top: -24, bottom: -24, left: -24, right: -24 },
  mirrored: { transform: [{ scaleX: -1 }] },
});
