import { useCallback, useState, type ReactNode } from 'react';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { FIRST_LEAGUE_TIER, LEAGUE_TIERS, dateText, type LeagueView, type LeagueWeekXp } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError, isMaintenance } from '../api/errors';
import { useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber, sideBySide } from '../i18n/format';
import { useClock } from '../i18n/useClock';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { usePullRefresh } from '../net/usePullRefresh';
import { getLeague } from '../ranks/api';
import { LeagueEmblem } from '../ranks/art';
import { leagueTint } from '../ranks/tint';
import { useDirection } from '../reports/direction';
import { Alert } from '../theme/Alert';
import { showNotice } from '../theme/notice';
import { display, sectionLabel } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { ScrollView } from '../theme/Scroll';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { knownTier, lastWeekLine, leagueLabel, leagueName, weekLeftText, zoneRules } from './format';
import { GoalRing } from './GoalRing';
import { LeagueMoment } from './LeagueMoment';
import { LeagueWay, WAY_EMBLEM } from './LeagueWay';
import { MedalArc } from './MedalArc';
import { OnStage, Stage, StagePill } from './Stage';
import { STAGE, STAGE_TOP } from './stagePalette';

/**
 * The reader's league, opened from its emblem at the top of Rankings, where the group's table is, and standing on the same
 * green stage: its emblem among the others, its name, how to move up or the lesson that starts the week, and the days
 * left. Under the stage, the week's goal with "Safe this week" once met, last week's result in one kind sentence, and all
 * six leagues, so your place reads as a journey, not only a rank.
 *
 * Leaving is a quiet control at the end of the page, confirmed once in plain words with no pressure to stay. Someone out
 * of the leagues (by choice, or a teen by default) gets a personal week: their own goal on the stage, compared with their
 * past weeks, with nobody else in it.
 */
export function LeagueScreen({ onExit }: { onExit: () => void }) {
  const { client } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const focused = useIsFocused();
  const [league, setLeague] = useKept<LeagueView | null>('league', null);
  const [leagueError, setLeagueError] = useState<ApiError | null>(null);

  const loadLeague = useCallback(
    () =>
      getLeague(client).then((res) => {
        if (res.ok) {
          setLeague(res.data);
          setLeagueError(null);
        } else setLeagueError(res.error);
      }),
    [client, setLeague],
  );

  useFocusEffect(
    useCallback(() => {
      void loadLeague();
    }, [loadLeague]),
  );
  // Pulled down, the week is read again.
  const pull = usePullRefresh(loadLeague, STAGE.textPrimary);

  /** In or out, one tap from where the table is or would be (Settings has the other). */
  const [joining, setJoining] = useState(false);
  const setTakingPart = useCallback(
    async (on: boolean) => {
      setJoining(true);
      const res = await client.patch('/me', { leaguesEnabled: on });
      setJoining(false);
      // Refused as the Settings switch is: the reason is shown, and nothing over the maintenance notice.
      if (res.ok) void loadLeague();
      else if (!isMaintenance(res.error)) showNotice(describeError(res.error, t));
    },
    [client, loadLeague, t],
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      {focused ? <StatusBar style="light" animated /> : null}
      <OnStage>
        <View style={{ backgroundColor: STAGE_TOP }}>
          <ScreenHeader title={t('leagues.screenTitle')} onBack={onExit} />
        </View>
      </OnStage>
      {/* The week that closed: its ceremony, once, the first time the league is opened after. */}
      <LeagueMoment league={league} />
      <AsyncBoundary loading={!league && !leagueError} error={!league ? leagueError : null} onRetry={() => void loadLeague()} skeleton={<LeagueSkeleton />}>
        {league ? (
          <View style={styles.fill}>
            {/* Pulled down, the page above the stage is the stage's own green. */}
            <View style={[styles.above, { backgroundColor: STAGE_TOP }]} />
            {league.mode === 'personal' ? (
              <PersonalWeek league={league} joining={joining} onJoin={() => void setTakingPart(true)} refreshControl={pull} />
            ) : (
              <LeagueWeek league={league} leaving={joining} onLeave={() => void setTakingPart(false)} refreshControl={pull} />
            )}
          </View>
        ) : null}
      </AsyncBoundary>
    </View>
  );
}

/** What stands on the green, and under it the cards. */
function StagePage({ stage, refreshControl, children }: { stage: ReactNode; refreshControl: React.JSX.Element; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const bottom = useScreenBottomInset(spacing.sm);
  return (
    <ScrollView contentContainerStyle={[styles.page, { backgroundColor: colors.background, paddingBottom: bottom + spacing.lg }]} refreshControl={refreshControl}>
      <Stage>
        <OnStage>
          <View style={styles.stage}>{stage}</View>
        </OnStage>
      </Stage>
      <View style={styles.cards}>{children}</View>
    </ScrollView>
  );
}

/** A week in a league: the league on the stage, then the goal, last week, and the six leagues. */
function LeagueWeek({
  league,
  leaving,
  onLeave,
  refreshControl,
}: {
  league: LeagueView;
  leaving: boolean;
  onLeave: () => void;
  refreshControl: React.JSX.Element;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const tier = knownTier(league.tier) ?? FIRST_LEAGUE_TIER;
  const [up, down] = zoneRules(t, { ...league, tier });
  return (
    <StagePage stage={<LeagueOnStage league={league} line={league.joined ? up : t('leagues.resting.title')} />} refreshControl={refreshControl}>
      {league.joined ? <GoalCard league={league} /> : null}
      {league.lastWeek ? <LastWeekCard result={league.lastWeek} /> : null}
      <LeagueWay tier={tier} />
      {league.joined && down ? <Text style={[styles.quiet, { color: colors.textSecondary }]}>{down}</Text> : null}
      <LeaveLeagues busy={leaving} onLeave={onLeave} />
    </StagePage>
  );
}

/** The league's emblem among the others, its name, one line, the way to the week's first lesson before it is done, and the days left. */
function LeagueOnStage({ league, line }: { league: LeagueView; line: string | undefined }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const tier = knownTier(league.tier) ?? FIRST_LEAGUE_TIER;
  const left = useClock((now) => weekLeftText(t, league.endsAt, locale, now));
  return (
    <>
      <View style={styles.arc}>
        <MedalArc tier={tier} />
      </View>
      <Text style={[styles.name, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading} accessibilityRole="header">
        {t('leagues.leagueName', { tier: leagueName(t, tier) })}
      </Text>
      {line ? <Text style={[styles.line, { color: colors.textPrimary }]}>{line}</Text> : null}
      {league.joined ? null : (
        <ClayButton
          label={t('leagues.notJoined.start')}
          icon="book"
          tone="primary"
          onPress={() => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } })}
        />
      )}
      <StagePill icon="timer">{left}</StagePill>
    </>
  );
}

/** The week's XP against its goal, and what meeting it brings. */
function GoalCard({ league }: { league: LeagueView }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.card, styles.across, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
      <GoalRing xp={league.weeklyXp} goal={league.goalXp} size={84} tint={leagueTint(knownTier(league.tier) ?? FIRST_LEAGUE_TIER, scheme)} />
      <View style={styles.words}>
        <Text style={[styles.strong, dir.text, { color: colors.textPrimary }]}>
          {t('leagues.goalProgress', { xp: formatNumber(league.weeklyXp, locale), goal: formatNumber(league.goalXp, locale) })}
        </Text>
        {league.safe ? (
          <View style={[styles.safe, { flexDirection: dir.row, alignSelf: dir.rtl ? 'flex-end' : 'flex-start', backgroundColor: colors.successFill }]} accessibilityLiveRegion="polite">
            <Icon name="seal-check" size={16} color={colors.success} grows />
            <Text style={[styles.strong, { color: colors.success }]}>{t('leagues.safe')}</Text>
          </View>
        ) : (
          <Text style={[styles.small, dir.text, { color: colors.textSecondary }]}>{league.demoteCount > 0 ? t('leagues.goalHintSafe') : t('leagues.goalHintUp')}</Text>
        )}
        {league.groupSize > 0 ? (
          <Text style={[styles.small, dir.text, { color: colors.textSecondary }]}>{t('leagues.place', { rank: league.rank, count: league.groupSize })}</Text>
        ) : null}
      </View>
    </View>
  );
}

/** How last week ended, in one kind sentence. */
function LastWeekCard({ result }: { result: NonNullable<LeagueView['lastWeek']> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.card, styles.across, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
      {result.tierAfter ? (
        <LeagueEmblem tier={result.tierAfter} size={WAY_EMBLEM} label={leagueLabel(t, result.tierAfter)} />
      ) : (
        <Icon name="calendar" size={28} color={colors.textSecondary} />
      )}
      <View style={styles.words}>
        <Text style={[sectionLabel, dir.text, { color: colors.textSecondary }]}>{t('leagues.lastWeek.title')}</Text>
        <Text style={[styles.strong, dir.text, { color: colors.textPrimary }]}>{lastWeekLine(t, result)}</Text>
        <Text style={[styles.small, dir.text, { color: colors.textSecondary }]}>
          {sideBySide(
            [
              result.rank && result.groupSize ? t('leagues.place', { rank: result.rank, count: result.groupSize }) : null,
              t('leagues.xpCount', { xp: formatNumber(result.weeklyXp, locale) }),
              result.zer > 0 ? t('leagues.zer', { count: result.zer }) : null,
            ],
            locale,
          )}
        </Text>
      </View>
    </View>
  );
}

/**
 * Leaving, at the end of the page: confirmed once in plain words (what changes, and that it can be undone), with
 * Leave and Cancel side by side and neither favoured. A quiet text control rather than a button, since almost
 * nobody comes here to leave; it is in Settings too.
 */
function LeaveLeagues({ busy, onLeave }: { busy: boolean; onLeave: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const ask = () =>
    Alert.alert(t('leagues.leave.title'), t('leagues.leave.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('leagues.leave.confirm'), onPress: onLeave },
    ]);
  return (
    <View style={styles.leave}>
      <Pressable
        onPress={ask}
        disabled={busy}
        accessibilityRole="button"
        accessibilityState={{ busy, disabled: busy }}
        style={({ pressed }) => [styles.leaveLink, pressed && heldDim]}
      >
        <Text style={[styles.leaveText, { color: colors.textSecondary }]}>{t('leagues.leave')}</Text>
      </Pressable>
    </View>
  );
}

/** The page while it loads: the emblem, the name and the pill on the stage, and the six cards. */
function LeagueSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.fill} accessible accessibilityLabel={t('common.loading')}>
      <Stage>
        <OnStage>
          <View style={styles.stage}>
            <Skeleton width={112} height={112} radius={radii.pill} />
            <SkeletonText size={typography.sizes.title} width="52%" align="center" />
            <Skeleton width={140} height={40} radius={radii.pill} />
          </View>
        </OnStage>
      </Stage>
      <View style={styles.cards}>
        {LEAGUE_TIERS.map((key) => (
          <View key={key} style={[styles.card, styles.across, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
            <Skeleton width={40} height={40} radius={radii.pill} />
            <SkeletonText size={typography.sizes.text} width="44%" />
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Out of the leagues: no group or table, and nothing that reads as missing out; just the week's goal ring and
 * this week beside past weeks.
 */
function PersonalWeek({
  league,
  joining,
  onJoin,
  refreshControl,
}: {
  league: LeagueView;
  joining: boolean;
  onJoin: () => void;
  refreshControl: React.JSX.Element;
}): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const weeks = league.recentWeeks.slice(-6);
  return (
    <StagePage stage={<OwnGoalOnStage league={league} before={weeks.length >= 2 ? weeks[weeks.length - 2]!.xp : null} />} refreshControl={refreshControl}>
      {weeks.length > 1 ? <WeekBars weeks={weeks} goal={league.goalXp} tint={leagueTint(knownTier(league.tier) ?? 'kani', scheme)} /> : null}
      <Text style={[styles.quiet, { color: colors.textSecondary }]}>{t('leagues.personal.body')}</Text>
      <ClayButton label={t('leagues.optedOut.join')} variant="outline" busy={joining} onPress={onJoin} />
    </StagePage>
  );
}

/** The reader's own week, large on the stage: the goal ring, last week's XP and the days left. */
function OwnGoalOnStage({ league, before }: { league: LeagueView; before: number | null }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const left = useClock((now) => weekLeftText(t, league.endsAt, locale, now));
  return (
    <>
      <Text style={[styles.name, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading} accessibilityRole="header">
        {t('leagues.personal.title')}
      </Text>
      <GoalRing xp={league.weeklyXp} goal={league.goalXp} size={148} tint={[colors.textPrimary, colors.textPrimary]} track={colors.controlTrack} />
      {before === null ? null : (
        <Text style={[styles.line, { color: colors.textPrimary }]}>{t('leagues.personal.lastWeek', { xp: formatNumber(before, locale) })}</Text>
      )}
      <StagePill icon="timer">{left}</StagePill>
    </>
  );
}

/** The recent weeks as bars in the league's water, this one full and those before paler, with the goal as a line across them. */
function WeekBars({ weeks, goal, tint }: { weeks: LeagueWeekXp[]; goal: number; tint: readonly [string, string] }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const top = Math.max(goal, ...weeks.map((w) => w.xp), 1);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={[styles.barsHead, { flexDirection: dir.row }]}>
        <Text style={[sectionLabel, { color: colors.textSecondary }]} accessibilityRole="header">
          {t('leagues.personal.weeks')}
        </Text>
        <Text style={[styles.small, { color: colors.textSecondary }]}>{t('leagues.personal.goalLine', { goal: formatNumber(goal, locale) })}</Text>
      </View>
      <View style={[styles.bars, { flexDirection: dir.row }]}>
        {weeks.map((w, i) => (
          <View
            key={w.weekKey}
            style={styles.barCol}
            accessible
            accessibilityLabel={t('leagues.personal.weekA11y', { date: dateText(w.weekKey, locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }), xp: w.xp })}
          >
            <View style={[styles.bar, i < weeks.length - 1 && styles.barBefore, { height: Math.max(4, (w.xp / top) * BARS), backgroundColor: tint[1] }]} />
          </View>
        ))}
        <View style={[styles.goalLine, { bottom: (goal / top) * BARS, backgroundColor: colors.textSecondary }]} />
      </View>
      <View style={[styles.barLabels, { flexDirection: dir.row }]}>
        {weeks.map((w, i) => (
          <Text key={w.weekKey} style={[styles.barLabel, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {i === weeks.length - 1 ? t('leagues.personal.now') : dateText(w.weekKey, locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' })}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** How tall the best week, or the goal, stands. */
const BARS = 96;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  above: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%' },
  page: { flexGrow: 1 },
  stage: { alignItems: 'center', gap: spacing.ms, paddingTop: spacing.sm, paddingBottom: spacing.lg, paddingHorizontal: layout.gutter },
  // The arc runs off both edges of the page, past the stage's gutter.
  arc: { alignSelf: 'stretch', marginHorizontal: -layout.gutter },
  name: { ...display(typography.sizes.title), textAlign: 'center' },
  line: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  cards: { paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.sm },
  card: { borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.ms },
  // An emblem and words, set as far in as the six rows under them.
  across: { alignItems: 'center', gap: spacing.ms, paddingHorizontal: spacing.ms },
  words: { flex: 1, gap: spacing.xs },
  strong: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  small: { fontSize: typography.sizes.text, lineHeight: 23 },
  safe: { alignItems: 'center', gap: 6, borderRadius: radii.pill, paddingHorizontal: spacing.sm + 2, paddingVertical: 4 },
  quiet: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', paddingHorizontal: spacing.sm, paddingTop: spacing.sm },
  leave: { alignItems: 'center', paddingTop: spacing.md },
  // A fingertip tall, however few its words.
  leaveLink: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md },
  leaveText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  barsHead: { flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm },
  bars: { height: BARS, alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  goalLine: { position: 'absolute', left: 0, right: 0, height: 1, opacity: 0.6 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  bar: { width: '70%', borderRadius: radii.xs },
  barBefore: { opacity: 0.4 },
  barLabels: { gap: spacing.sm, marginTop: spacing.xs },
  barLabel: { flex: 1, fontSize: typography.sizes.text, textAlign: 'center' },
});
