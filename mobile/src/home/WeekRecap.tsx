import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  addDays,
  hueSteps,
  splitWeeks,
  weekRecap,
  weekRecapDue,
  weekdayName,
  type WeekRecap,
  type WeekRecapExtras,
  type WeekRecapHeadline,
  type WeekRecapStatKey,
} from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { useAuth } from '../auth/AuthContext';
import type { TodayView } from '../daily/today';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { lastWeekLine } from '../leagues/format';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { pressedDim } from '../theme/motion';
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/** The week last put away on this phone, per account, as `<account>:<its first day>`, so a card put away stays away. */
const PUT_AWAY_KEY = 'hevalo.weekRecap.putAway';
const DOT = 28;

const TITLE: Record<WeekRecapHeadline, TranslationKey> = {
  first: 'home.recap.title.first',
  everyDay: 'home.recap.title.everyDay',
  strong: 'home.recap.title.strong',
  good: 'home.recap.title.good',
  start: 'home.recap.title.start',
};

const STAT: Record<WeekRecapStatKey, TranslationKey> = {
  lessons: 'home.back.stat.lessons',
  xp: 'home.recap.stat.xp',
  stories: 'home.recap.stat.stories',
  practice: 'home.recap.stat.practice',
  words: 'home.recap.stat.words',
  garden: 'home.recap.stat.garden',
};

export interface WeekRecapState {
  recap: WeekRecap | null;
  /** There may be a card, and what decides it has not been answered yet. */
  asking: boolean;
  putAway: () => void;
}

/**
 * Last week's card, as on the website (GET /me/week-recap with the days GET /me/today already holds): asked only in
 * the first days of a new week after a week with learning, and not while `held`, when Home meets a return or someone
 * new first. `putAway` hides it on this phone until next week, with Undo.
 */
export function useWeekRecap(view: TodayView | null, held: boolean, store: DeviceStore = deviceStore): WeekRecapState {
  const { t } = useI18n();
  const { client, user } = useAuth();
  const who = user?.id ?? '';
  // Undefined until the phone's record is read, so a card put away never flashes up first.
  const [putAwayWeek, setPutAwayWeek] = useState<string | null | undefined>(undefined);
  const [extras, setExtras] = useState<WeekRecapExtras | null>(null);
  // The week asked about and answered, with a card to show or none.
  const [answered, setAnswered] = useState<string | null>(null);
  const weeks = view ? splitWeeks(view) : null;
  const weekOf = weeks?.last[0]?.date ?? null;
  const weekStart = view?.weekStart ?? 1;

  useEffect(() => {
    if (!who) return undefined;
    let live = true;
    void store.get(PUT_AWAY_KEY).then((kept) => {
      if (live) setPutAwayWeek(kept?.startsWith(`${who}:`) ? kept.slice(who.length + 1) : null);
    });
    return () => {
      live = false;
    };
  }, [store, who]);

  const due = !!who && !held && !!weeks && weekRecapDue(weeks);
  const wanted = due && putAwayWeek !== undefined && weekOf !== putAwayWeek;
  // Asked once per week: a card held back and shown again uses the answer it already has.
  const ask = wanted && extras?.weekOf !== weekOf;
  useEffect(() => {
    if (!ask) return undefined;
    let live = true;
    void client.get<{ recap: WeekRecapExtras | null }>(`/me/week-recap?weekStart=${weekStart}`).then((res) => {
      if (!live) return;
      if (res.ok) setExtras(res.data.recap);
      setAnswered(weekOf);
    });
    return () => {
      live = false;
    };
  }, [ask, weekOf, weekStart, client]);

  // Only extras for the week the days describe, so a card never mixes one week's days with another's numbers.
  const recap = wanted && weeks && extras && extras.weekOf === weekOf ? weekRecap(weeks.last, extras) : null;
  const shownWeek = recap?.weekOf ?? null;
  const putAway = useCallback(() => {
    if (!shownWeek || !who) return;
    haptic('tap');
    const was = putAwayWeek ?? null;
    setPutAwayWeek(shownWeek);
    void store.set(PUT_AWAY_KEY, `${who}:${shownWeek}`);
    showSnack({
      text: t('home.recap.hidden'),
      action: {
        label: t('common.undo'),
        onPress: () => {
          setPutAwayWeek(was);
          void (was === null ? store.remove(PUT_AWAY_KEY) : store.set(PUT_AWAY_KEY, `${who}:${was}`));
        },
      },
    });
  }, [shownWeek, who, putAwayWeek, store, t]);

  return { recap, asking: due && (putAwayWeek === undefined || (wanted && answered !== weekOf)), putAway };
}

/**
 * Home's look back at last week, in the welcome back's shape, as on the website: the headline by days learned, the
 * seven days as dots, up to four numbers, then a lesson milestone and the league's word when there is one. It only
 * looks back: the day's row under it keeps the one button. Nothing compares the learner with anyone, apart from an
 * adult's own place in their league group.
 */
export function WeekRecapCard({ recap, onPutAway }: { recap: WeekRecap; onPutAway: () => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  const ice = hueSteps(scheme, 'blue');
  const number = (n: number): string => formatNumber(n, locale);
  const daysLine = t('home.recap.days', { count: number(recap.daysLearned), total: number(recap.days.length) });
  const league = recap.league;
  const place =
    league?.mode === 'league' && league.rank !== null && league.groupSize !== null
      ? t('home.recap.place', { rank: number(league.rank), size: number(league.groupSize) })
      : null;
  const leagueLine = league ? [lastWeekLine(t, league), place].filter(Boolean).join(' ') : null;
  const words = [styles.text, dir.text];
  const large = useLargeText();

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="week-recap">
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <View style={[styles.words, { alignItems: dir.rtl ? 'flex-end' : 'flex-start' }]}>
          <Text style={[words, styles.semibold, { color: colors.accentText }]}>{t('home.recap.kicker')}</Text>
          <Text style={[words, styles.bold, { color: colors.textPrimary }]} accessibilityRole="header">
            {t(TITLE[recap.headline])}
          </Text>
        </View>
        <Pressable
          onPress={onPutAway}
          accessibilityRole="button"
          accessibilityLabel={t('home.back.hide')}
          style={({ pressed }) => [styles.hide, { opacity: pressed ? pressedDim : 1 }]}
          testID="week-recap-hide"
        >
          <Icon name="close" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>
      <View style={styles.week} accessible accessibilityLabel={daysLine} testID="week-recap-days">
        <View style={[styles.days, { flexDirection: dir.row }]}>
          {recap.days.map((state, i) => {
            const date = addDays(recap.weekOf, i);
            return (
              <View key={date} style={styles.day} testID={`week-recap-${state}`}>
                <Text style={[styles.initial, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3}>
                  {weekdayName(new Date(`${date}T00:00:00Z`).getUTCDay(), locale, 'narrow')}
                </Text>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: state === 'learned' ? colors.gold : state === 'kept' ? ice.wash : colors.controlTrack },
                  ]}
                >
                  {state === 'learned' ? (
                    <Icon name="check" size={16} color={colors.textOnGold} />
                  ) : state === 'kept' ? (
                    <Icon name="ice" size={16} color={ice.deep} />
                  ) : state === 'rest' ? (
                    <Icon name="moon" size={15} color={colors.textSecondary} />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
        <Text style={[words, { color: colors.textSecondary }]}>{daysLine}</Text>
      </View>
      {recap.stats.length > 0 ? (
        <View style={[styles.stats, { flexDirection: dir.row }]}>
          {recap.stats.map((s) => {
            const label = t(STAT[s.key]);
            return (
              <View
                key={s.key}
                style={[styles.stat, large && styles.statAlone, { backgroundColor: colors.surfaceRaised, borderColor: colors.separator }]}
                accessible
                accessibilityLabel={`${label}: ${number(s.value)}`}
              >
                <Text style={[words, styles.bold, { color: colors.textPrimary }]}>{number(s.value)}</Text>
                <Text style={[words, { color: colors.textSecondary }]} numberOfLines={2}>
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
      {recap.milestone !== null || leagueLine || recap.headline === 'start' ? (
        <View style={styles.notes}>
          {recap.milestone !== null ? (
            <Text style={[words, styles.semibold, { color: colors.textPrimary }]}>{t('home.recap.milestone', { count: number(recap.milestone) })}</Text>
          ) : null}
          {leagueLine ? <Text style={[words, { color: colors.textSecondary }]}>{leagueLine}</Text> : null}
          {recap.headline === 'start' ? <Text style={[words, { color: colors.textSecondary }]}>{t('home.recap.start')}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg, marginBottom: spacing.md },
  top: { alignItems: 'flex-start', gap: spacing.ms },
  words: { flex: 1, minWidth: 0, gap: 2, alignSelf: 'center' },
  text: { fontSize: typography.sizes.text, lineHeight: 22 },
  semibold: { fontWeight: typography.weights.semibold },
  bold: { fontWeight: typography.weights.bold },
  // A 16pt ✕ in a fingertip's target, pulled into the corner so it lines up with the padding.
  hide: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginTop: -spacing.sm, marginEnd: -spacing.sm },
  week: { gap: spacing.sm },
  days: { justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: spacing.xs },
  initial: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  stats: { flexWrap: 'wrap', gap: spacing.sm },
  notes: { gap: spacing.xs },
  // Two to a row, so a longer name in any language keeps its two lines whole.
  stat: { flexGrow: 1, flexBasis: '40%', paddingVertical: spacing.sm, paddingHorizontal: spacing.ms, borderRadius: radii.md, borderWidth: StyleSheet.hairlineWidth },
  // Large letters need the whole row, or a long name breaks inside a word.
  statAlone: { flexBasis: '100%' },
});
