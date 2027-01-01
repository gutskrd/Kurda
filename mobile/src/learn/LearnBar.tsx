import { useCallback, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { fireLevel } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useIntents } from '../api/optimistic';
import { DailySheet } from '../daily/DailySheet';
import { useToday } from '../daily/today';
import { GoalPicker } from '../goals/GoalPicker';
import type { DailyGoalStatus, GoalOption } from '../goals/format';
import { formatCompact, formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { GoalRing } from '../leagues/GoalRing';
import type { RootNavigation } from '../navigation/rootStack';
import { useTabFocusLoad } from '../navigation/tabFocusLoad';
import { useDirection } from '../reports/direction';
import { streakLabelKey, type Streak } from '../streak/format';
import { BottomSheet } from '../theme/BottomSheet';
import { Fire } from '../theme/Fire';
import { Icon } from '../theme/Icon';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { pressedDim } from '../theme/motion';
import { useSteady } from '../theme/useSteady';

/** Every picture in the bar is one size, so the stats read as one even row. */
const ART = 22;

/** The stats the bar can show, each its own button. */
type StatKey = 'streak' | 'goal' | 'gems' | 'zer';

/** The least room between two stats. */
const MIN_GAP = spacing.sm;
/** Room kept free before the search button: numbers that would run closer than this give way to the ring. */
const END_ROOM = spacing.sm;

/**
 * Today's status in Learn's top corner, one line of the same picture-and-number stats: the streak, the daily goal as a
 * filling ring, the garden's gems and the Zêr, each opening more (the daily view, the goal picker, the shop). The Zêr
 * shows only to a Hevalo+ member or someone holding some, since nobody else earns it. The numbers are plain: nothing
 * counts down or warns of loss, and a zero streak shows a cold fire saying a lesson today starts one. Some readers are
 * children.
 *
 * The streak and goal it reads are passed on (`onStreak`, `onGoal`) for Learn's own moments; a new `reloadKey` reloads all three
 * (pull to refresh). `onLearn` brings the lesson to do now into view when the daily view's "Go to Learn" is pressed.
 */
export function LearnBar({
  reloadKey = 0,
  onStreak,
  onGoal,
  onLearn,
}: {
  reloadKey?: number;
  onStreak?: (streak: Streak) => void;
  onGoal?: (goal: DailyGoalStatus) => void;
  onLearn?: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [goal, setGoal] = useState<DailyGoalStatus | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [purse, setPurse] = useState<{ zer: number; gewher?: number } | null>(null);
  const [member, setMember] = useState(false);
  const [settled, setSettled] = useState(false);
  const [open, setOpen] = useState<'streak' | 'goal' | null>(null);
  const today = useToday(open === 'streak');
  // How the row fits, measured as it lays out: the room it has, each stat's width, and the goal's width with its numbers.
  const [ringOnly, setRingOnly] = useState(false);
  const fit = useRef<{ room: number; goalFull: number; widths: Map<StatKey, number> }>({ room: 0, goalFull: 0, widths: new Map() });
  const zerShown = purse !== null && (purse.gewher === undefined || member || purse.zer > 0);
  const measure = useSteady((key: StatKey | 'room', width: number) => {
    const shown = ([['streak', streak], ['goal', goal], ['gems', purse?.gewher !== undefined], ['zer', zerShown]] as const).flatMap(([k, there]) => (there ? [k] : []));
    const f = fit.current;
    if (key === 'room') f.room = width;
    else {
      f.widths.set(key, width);
      if (key === 'goal' && !ringOnly) f.goalFull = width;
    }
    setRingOnly((was) => {
      if (f.room <= 0 || shown.some((k) => !f.widths.has(k))) return was;
      // The goal counts at its full width even while it shows the ring alone, so the row does not flip back and forth.
      const need = shown.reduce((sum, k) => sum + (k === 'goal' && was ? f.goalFull : f.widths.get(k)!), 0) + MIN_GAP * (shown.length - 1);
      return need > f.room - END_ROOM + 1;
    });
  });

  // Fresh each time Learn comes back from a lesson or any other page, since a lesson moves all three; a quick tab
  // switch keeps them (navigation/tabFocusLoad). The streak is only on GET /me.
  const load = useCallback(
    async (live: () => boolean) => {
      const [g, me, wallet] = await Promise.all([
        client.get<DailyGoalStatus>('/me/daily-goal'),
        client.get<{ user: { streak?: Streak; premium?: boolean } }>('/me'),
        client.get<{ balances: { zer: number; gewher?: number } }>('/me/wallet'),
      ]);
      if (!live()) return false;
      if (g.ok) {
        setGoal(g.data);
        onGoal?.(g.data);
      }
      if (me.ok && me.data.user.streak) {
        setStreak(me.data.user.streak);
        onStreak?.(me.data.user.streak);
      }
      if (me.ok) setMember(me.data.user.premium === true);
      if (wallet.ok) setPurse({ zer: wallet.data.balances.zer, gewher: wallet.data.balances.gewher });
      setSettled(true);
      return g.ok && me.ok && wallet.ok;
    },
    [client, onStreak, onGoal],
  );
  useTabFocusLoad(load, reloadKey);

  // The choice is shown at once; the server's answer brings what follows from it (the ring's goal for today).
  const choosing = useIntents<'goal', GoalOption, DailyGoalStatus>(
    async (_key, next) => {
      const res = await client.put<DailyGoalStatus>('/me/daily-goal', { goal: next });
      if (res.ok) {
        setGoal(res.data);
        onGoal?.(res.data);
      }
      return res;
    },
    { answered: (status) => status.goal },
  );
  const chosen = goal ? choosing.shown('goal', goal.goal) : null;
  const changeGoal = (next: GoalOption): void => {
    if (goal) choosing.want('goal', next, goal.goal);
  };

  const days = streak?.current ?? 0;
  const lit = days > 0;
  const streakWords = lit ? t(streakLabelKey(days), { count: formatNumber(days, locale) }) : t('learn.today.streakStart');
  const goalWords = goal
    ? goal.completed
      ? t('learn.today.goalMet')
      : t('learn.today.goal', { xp: formatNumber(goal.earnedXp, locale), goal: formatNumber(goal.effectiveGoal, locale) })
    : '';
  // A button that opens a sheet: the sheet arriving is the answer, not a buzz.
  const show = (which: 'streak' | 'goal') => setOpen(which);

  // Measured from the first frame, the placeholder's included, since the row keeps its width once the stats arrive.
  const onRoom = (e: LayoutChangeEvent): void => measure('room', e.nativeEvent.layout.width);

  if (!settled) {
    return (
      <View style={[styles.bar, { flexDirection: dir.row }]} onLayout={onRoom}>
        <Skeleton width={44} height={ART} radius={radii.pill} />
        <Gap />
        <Skeleton width={64} height={ART} radius={radii.pill} />
        <Gap />
        <Skeleton width={44} height={ART} radius={radii.pill} />
      </View>
    );
  }

  // Each stat is a picture and one short number, one button each. The gaps between them give way on a narrow phone first;
  // when even the smallest gaps leave too little room, the goal shows its ring alone. The labels say everything whole.
  const stat = (key: StatKey, label: string, onPress: () => void, content: React.ReactNode): React.JSX.Element => (
    <Pressable
      key={key}
      onPress={onPress}
      onLayout={(e) => measure(key, e.nativeEvent.layout.width)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.stat, { flexDirection: dir.row, opacity: pressed ? pressedDim : 1 }]}
      testID={`learn-bar-${key}`}
    >
      {content}
    </Pressable>
  );
  const stats: React.JSX.Element[] = [];
  if (streak) {
    stats.push(
      stat('streak', t('learn.bar.streak', { days: streakWords }), () => show('streak'), (
        <>
          <Fire size={ART + 2} level={fireLevel(days)} />
          <StatNumber value={formatNumber(days, locale)} muted={!lit} />
        </>
      )),
    );
  }
  if (goal) {
    stats.push(
      stat('goal', goalWords, () => show('goal'), (
        <>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <GoalRing xp={goal.earnedXp} goal={goal.effectiveGoal} size={ART} tint={[colors.gold, colors.goldText]} track={colors.locked} showNumbers={false} period="day" />
          </View>
          {/* The ring says it is the day's XP, so the numbers go without the word; a passed goal shows what was earned. */}
          {ringOnly ? null : (
            <StatNumber
              value={
                goal.completed
                  ? formatNumber(goal.earnedXp, locale)
                  : `${formatNumber(goal.earnedXp, locale)}/${formatNumber(goal.effectiveGoal, locale)}`
              }
            />
          )}
        </>
      )),
    );
  }
  // Short once large (12.3K), so the row keeps to one line.
  if (purse?.gewher !== undefined) {
    stats.push(
      stat('gems', t('learn.bar.gems', { count: formatNumber(purse.gewher, locale) }), () => navigation.navigate('Shop'), (
        <>
          <Icon name="gem" size={ART} />
          <StatNumber value={formatCompact(purse.gewher, locale)} />
        </>
      )),
    );
  }
  if (purse && zerShown) {
    stats.push(
      stat('zer', t('learn.bar.zer', { count: formatNumber(purse.zer, locale) }), () => navigation.navigate('Shop'), (
        <>
          <Icon name="coin" size={ART} color={colors.gold} />
          <StatNumber value={formatCompact(purse.zer, locale)} />
        </>
      )),
    );
  }

  return (
    <View style={[styles.bar, { flexDirection: dir.row }]} onLayout={onRoom}>
      {stats.flatMap((s, i) => (i === 0 ? [s] : [<Gap key={`gap-${i}`} />, s]))}

      <DailySheet
        visible={open === 'streak'}
        onClose={() => setOpen(null)}
        today={today}
        onLearn={onLearn}
        // A streak restored in the daily view is the streak everywhere: the bar's fire and Learn's own moments.
        onStreak={(next) => {
          setStreak(next);
          onStreak?.(next);
        }}
      />
      <BottomSheet visible={open === 'goal'} onClose={() => setOpen(null)} title={t('learn.today.title')} icon="bolt">
        {goal ? (
          <View style={styles.sheetBody}>
            <View style={[styles.goalHead, { flexDirection: dir.row }]}>
              <GoalRing xp={goal.earnedXp} goal={goal.effectiveGoal} size={56} tint={[colors.gold, colors.goldText]} showNumbers={false} period="day" />
              <Text style={[styles.goalWords, dir.text, { color: colors.textPrimary }]}>{goalWords}</Text>
            </View>
            <Text style={[styles.caption, dir.text, { color: colors.textSecondary }]}>
              {t('learn.today.goalSetting', { xp: formatNumber(chosen ?? goal.goal, locale) })}
            </Text>
            <GoalPicker value={chosen ?? goal.goal} onChange={changeGoal} />
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

/** A stat's number: bold, even-width digits, one line, and growing with the reader's text only so far that the row still fits. */
function StatNumber({ value, muted = false }: { value: string; muted?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Text style={[styles.number, { color: muted ? colors.textSecondary : colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
      {value}
    </Text>
  );
}

/** The room between two stats: a comfortable gap that shrinks on a narrow phone, never below a small one. */
function Gap(): React.JSX.Element {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  bar: { flex: 1, alignItems: 'center', paddingEnd: END_ROOM },
  // Each stat is a 44pt target however small its number.
  stat: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0 },
  gap: { width: spacing.lg, minWidth: MIN_GAP, flexShrink: 1 },
  number: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  sheetBody: { gap: spacing.md, paddingBottom: spacing.sm },
  goalHead: { alignItems: 'center', gap: spacing.md },
  goalWords: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  caption: { fontSize: typography.sizes.text, lineHeight: 23 },
});
