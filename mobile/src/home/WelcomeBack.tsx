import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { dateText, WELCOME_BACK_CARD_FROM, daysMissed, showWelcomeBack, type WelcomeBackView } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { HevaloWindow } from '../characters/HevaloWindow';
import { learnedToday, type TodayView } from '../daily/today';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import type { TabNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { pressedDim } from '../theme/motion';
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/** The absence last put away on this phone, as `<account>:<last learned day>`, so a card put away stays away until the next gap. */
const PUT_AWAY_KEY = 'hevalo.welcomeBack.putAway';
const WINDOW_H = 96;

export interface WelcomeBack {
  back: WelcomeBackView | null;
  /** There may be a card, and what decides it has not been answered yet. */
  asking: boolean;
  putAway: () => void;
}

/**
 * Whether Home greets a return after a gap, and with what (GET /me/welcome-back), as on the website: asked only when the
 * day's `lastLearnedOn` shows three or more days missed and nothing is learned today yet. `putAway` hides the card for
 * this absence on this phone, with Undo. A day or two kept by a freeze is said in Learn instead (streak/KeptStreak).
 */
export function useWelcomeBack(view: TodayView | null, store: DeviceStore = deviceStore): WelcomeBack {
  const { t } = useI18n();
  const { client, user } = useAuth();
  const who = user?.id ?? '';
  // Undefined until the phone's record is read, so a card put away never flashes up first.
  const [putAwaySince, setPutAwaySince] = useState<string | null | undefined>(undefined);
  const [back, setBack] = useState<WelcomeBackView | null>(null);
  const [answered, setAnswered] = useState(false);
  const since = view?.lastLearnedOn ?? null;
  const missed = view ? daysMissed(since, view.today) : null;
  const learned = view ? learnedToday(view) : false;

  useEffect(() => {
    if (!who) return undefined;
    let live = true;
    void store.get(PUT_AWAY_KEY).then((kept) => {
      if (live) setPutAwaySince(kept?.startsWith(`${who}:`) ? kept.slice(who.length + 1) : null);
    });
    return () => {
      live = false;
    };
  }, [store, who]);

  const away = !!who && missed !== null && missed >= WELCOME_BACK_CARD_FROM && !learned;
  const wanted = away && putAwaySince !== undefined && since !== putAwaySince;
  useEffect(() => {
    if (!wanted) return undefined;
    let live = true;
    void client.get<{ welcome: WelcomeBackView | null }>('/me/welcome-back').then((res) => {
      if (!live) return;
      if (res.ok) setBack(res.data.welcome);
      setAnswered(true);
    });
    return () => {
      live = false;
    };
  }, [wanted, client]);

  const putAway = useCallback(() => {
    if (!back || !who) return;
    haptic('tap');
    const was = putAwaySince ?? null;
    setPutAwaySince(back.since);
    void store.set(PUT_AWAY_KEY, `${who}:${back.since}`);
    showSnack({
      text: t('home.back.hidden'),
      action: {
        label: t('common.undo'),
        onPress: () => {
          setPutAwaySince(was);
          void (was === null ? store.remove(PUT_AWAY_KEY) : store.set(PUT_AWAY_KEY, `${who}:${was}`));
        },
      },
    });
  }, [back, who, putAwaySince, store, t]);

  const shown = view && putAwaySince !== undefined && showWelcomeBack(back, learned, putAwaySince) ? back : null;
  return { back: shown, asking: away && (putAwaySince === undefined || (wanted && !answered)), putAway };
}

/** A calendar day ('YYYY-MM-DD') in words, with its year only when it is not this year. */
function dayInWords(date: string, locale: string): string {
  const at = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(at.getTime())) return date;
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', timeZone: 'UTC' };
  if (at.getUTCFullYear() !== new Date().getFullYear()) options.year = 'numeric';
  return dateText(at, locale, options);
}

/**
 * Home's welcome back, graded by time away (shared `welcomeBackTier`), as on the website: Hevalo at his window, how long
 * it has been and that nothing was lost; from a week away what the learner built, from a month away where they began;
 * then a short warm-up as the one main button, the lesson under it, and a way to look at their road again. No gift, no
 * countdown, nothing about what was missed. Its ✕ puts it away for this absence.
 */
export function WelcomeBackCard({
  back,
  view,
  onPutAway,
  onLesson,
  onRepair,
}: {
  back: WelcomeBackView;
  view: TodayView;
  onPutAway: () => void;
  onLesson: () => void;
  /** Opens the day sheet, where the streak's win-back offer lives. */
  onRepair: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { user } = useAuth();
  const dir = useDirection();
  const navigation = useNavigation<TabNavigation>();
  const number = (n: number): string => formatNumber(n, locale);
  const road = user?.road ?? null;
  const title = back.tier === 'memories' ? t('home.back.memoriesTitle') : back.tier === 'fresh' ? t('home.back.freshTitle') : t('home.back.title');
  const line = t(back.tier === 'fresh' ? 'home.back.fresh' : back.tier === 'memories' ? 'home.back.check' : back.tier === 'built' ? 'home.back.built' : 'home.back.warm');
  const repair = view.dailyStreak === true ? (view.streak.repair ?? null) : null;
  const words = [styles.text, dir.text];
  const warmUp = (): void => navigation.navigate('Practice', { mode: 'warmup' });
  const lookAtRoad = (): void => {
    haptic('tap');
    navigation.navigate('Learn', { view: 'lessons', editRoad: true });
  };
  const stats = back.built
    ? [
        { key: 'days', label: t('home.back.stat.days'), value: back.built.daysLearned },
        { key: 'lessons', label: t('home.back.stat.lessons'), value: back.built.lessons },
        { key: 'best', label: t('home.back.stat.best'), value: back.built.longestStreak },
        ...(back.built.garden > 0 ? [{ key: 'garden', label: t('home.back.stat.garden'), value: back.built.garden }] : []),
      ]
    : [];

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="welcome-back">
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <HevaloWindow size={WINDOW_H} flip={dir.rtl} style={styles.art} />
        <View style={[styles.words, { alignItems: dir.rtl ? 'flex-end' : 'flex-start' }]}>
          <Text style={[words, styles.semibold, { color: colors.accentText }]}>{t('home.back.away', { count: number(back.daysMissed) })}</Text>
          <Text style={[words, styles.bold, { color: colors.textPrimary }]} accessibilityRole="header">
            {title}
          </Text>
        </View>
        <Pressable
          onPress={onPutAway}
          accessibilityRole="button"
          accessibilityLabel={t('home.back.hide')}
          style={({ pressed }) => [styles.hide, { opacity: pressed ? pressedDim : 1 }]}
          testID="welcome-back-hide"
        >
          <Icon name="close" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>
      {back.memories ? (
        <Text style={[words, { color: colors.textSecondary }]}>
          {t('home.back.began', { date: dayInWords(back.memories.startedOn, locale), lesson: back.memories.firstLesson })}
          {back.memories.firstStory ? ` ${t('home.back.story', { story: back.memories.firstStory })}` : ''}
        </Text>
      ) : null}
      <Text style={[words, { color: colors.textSecondary }]}>{line}</Text>
      {stats.length > 0 ? (
        <View style={[styles.stats, { flexDirection: dir.row }]}>
          {stats.map((s) => (
            <View
              key={s.key}
              style={[styles.stat, { backgroundColor: colors.surfaceRaised, borderColor: colors.separator }]}
              accessible
              accessibilityLabel={`${s.label}: ${number(s.value)}`}
            >
              <Text style={[words, styles.bold, { color: colors.textPrimary }]}>{number(s.value)}</Text>
              <Text style={[words, { color: colors.textSecondary }]} numberOfLines={2}>
                {s.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {repair && repair.days > 0 ? (
        <View style={[styles.repair, { flexDirection: dir.row }]}>
          <Text style={[words, styles.grow, { color: colors.textPrimary }]}>{t('home.back.repair', { count: number(repair.days) })}</Text>
          <Pressable
            onPress={() => {
              haptic('tap');
              onRepair();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.link, { opacity: pressed ? pressedDim : 1 }]}
            testID="welcome-back-repair"
          >
            <Text style={[styles.text, styles.semibold, { color: colors.accentText }]}>{t('home.back.repairHow')}</Text>
          </Pressable>
        </View>
      ) : null}
      {back.warmup > 0 ? (
        <View style={styles.actions}>
          <ClayButton label={t('home.back.warmup')} tone="primary" onPress={warmUp} testID="welcome-back-warmup" />
          <ClayButton label={t('home.back.lesson')} variant="outline" onPress={onLesson} testID="welcome-back-lesson" />
        </View>
      ) : (
        <ClayButton label={t('home.back.lesson')} tone="primary" onPress={onLesson} testID="welcome-back-lesson" />
      )}
      {road && back.tier !== 'warm' ? (
        <Pressable
          onPress={lookAtRoad}
          accessibilityRole="button"
          style={({ pressed }) => [styles.link, styles.road, { opacity: pressed ? pressedDim : 1 }]}
          testID="welcome-back-road"
        >
          <Text style={[styles.text, styles.semibold, { color: colors.accentText }]}>
            {back.tier === 'fresh' ? t('home.back.road') : road.when ? t('home.back.whenChange') : t('home.back.when')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg, marginBottom: spacing.md },
  top: { alignItems: 'flex-start', gap: spacing.ms },
  art: { alignSelf: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2, alignSelf: 'center' },
  text: { fontSize: typography.sizes.text, lineHeight: 22 },
  semibold: { fontWeight: typography.weights.semibold },
  bold: { fontWeight: typography.weights.bold },
  grow: { flex: 1, minWidth: 0 },
  // A 16pt ✕ in a fingertip's target, pulled into the corner so it lines up with the padding.
  hide: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginTop: -spacing.sm, marginEnd: -spacing.sm },
  stats: { flexWrap: 'wrap', gap: spacing.sm },
  stat: { flexGrow: 1, flexBasis: 88, paddingVertical: spacing.sm, paddingHorizontal: spacing.ms, borderRadius: radii.md, borderWidth: StyleSheet.hairlineWidth },
  repair: { alignItems: 'center', gap: spacing.sm },
  link: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  road: { alignSelf: 'center' },
  actions: { gap: spacing.sm },
});
