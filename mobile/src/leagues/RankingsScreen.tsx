import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { FIRST_LEAGUE_TIER, dateText, leagueSeasonOf, seasonEndsAt, seasonStartsAt, weekDaysLeft, weekEndsAt, weekStart, type LeagueView } from '@kurda/shared';
import type { ApiError } from '../api/types';
import { useKept } from '../api/kept';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useClock } from '../i18n/useClock';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { getLeague } from '../ranks/api';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, spacing, typography } from '../theme/tokens';
import { knownTier, leagueLabel, leagueName, weekLeftText, zoneRules } from './format';
import { Leaderboard, leagueTable, useBoardTable } from './Leaderboard';
import { LeagueMoment } from './LeagueMoment';
import { MedalArc } from './MedalArc';
import { OnStage, SpanSwitch, StagePill, StagePills, TablePicker, type Table } from './Stage';
import { STAGE_TOP } from './stagePalette';
import { OwnWeekCard } from './OwnWeekCard';
import { useBoard, type BoardScope, type XpSpan } from './useBoard';

const BOARDS: readonly BoardScope[] = ['friends', 'global', 'country'];

/**
 * Rankings: who has the most XP this week, this season or of all time, the first three on a podium. This week opens on
 * the reader's own league: its emblem among the others, how to move up and how long is left, and the group's table; the
 * emblem leads to the whole league (LeagueScreen). A link may name the time to open on.
 */
export function RankingsScreen({ span, onExit }: { span?: XpSpan; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const navigation = useNavigation<RootNavigation>();
  const focused = useIsFocused();
  const [time, setTime] = useState<XpSpan>(span ?? 'week');
  const [wanted, setWanted] = useState<Table>('league');
  // Opened again with a time named, as from the league's old address, the screen turns to it.
  useEffect(() => {
    if (span) setTime(span);
  }, [span]);

  const [league, setLeague] = useKept<LeagueView | null>('league', null);
  const [leagueError, setLeagueError] = useState<ApiError | null>(null);
  const loadLeague = useCallback(
    () =>
      getLeague(client).then((res) => {
        if (res.ok) setLeague(res.data);
        setLeagueError(res.ok ? null : res.error);
      }),
    [client, setLeague],
  );
  useFocusEffect(
    useCallback(() => {
      void loadLeague();
    }, [loadLeague]),
  );

  // A league runs for a week, and somebody out of the leagues has none: everybody is compared then.
  const alone = league !== null && (league.mode === 'personal' || league.optedOut);
  const inLeague = time === 'week' && !alone;
  const shown: Table = wanted === 'league' && !inLeague ? 'global' : wanted;
  const scope = shown === 'league' ? null : shown;
  const read = useBoard(time, scope);
  const boardTable = useBoardTable(`${time}:${shown}`, read, scope ?? 'global');
  const table = shown === 'league' ? leagueTable(league, leagueError) : boardTable;

  const openLeague = () => navigation.navigate('LeagueTable');
  const picker = <TablePicker value={shown} options={inLeague ? ['league', ...BOARDS] : BOARDS} onChange={setWanted} />;
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {focused ? <StatusBar style="light" animated /> : null}
      <OnStage>
        <View style={{ backgroundColor: STAGE_TOP }}>
          <ScreenHeader title={t('rankings.title')} onBack={onExit} />
        </View>
      </OnStage>
      {/* The week that closed: its ceremony, once, the first time the rankings are opened after. */}
      <LeagueMoment league={league} />
      <Leaderboard
        table={table}
        onRetry={() => void (scope === null ? loadLeague() : read.again())}
        onRefresh={() => Promise.all([loadLeague(), read.again()])}
        onMore={scope === null ? undefined : read.more}
        head={
          <View style={styles.head}>
            <OnStage>
              <View style={styles.switch}>
                <SpanSwitch value={time} onChange={setTime} />
              </View>
              {shown === 'league' ? <LeagueTitle league={league} onOpen={openLeague} /> : time === 'season' ? <SeasonDates /> : null}
            </OnStage>
            <StagePills>
              <OnStage>{time === 'week' ? <WeekLeft endsAt={league?.endsAt} /> : time === 'season' ? <SeasonLeft /> : null}</OnStage>
              {picker}
            </StagePills>
          </View>
        }
        after={time === 'week' && alone ? <OwnWeekCard league={league} onOpen={openLeague} /> : null}
      />
    </View>
  );
}

/** The reader's league: its emblem on the way through the leagues, its name, and how to move up or what starts the week. */
function LeagueTitle({ league, onOpen }: { league: LeagueView | null; onOpen: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const tier = knownTier(league?.tier) ?? FIRST_LEAGUE_TIER;
  const resting = league !== null && !league.joined;
  const line = !league ? null : resting ? t('leagues.resting.title') : (zoneRules(t, { ...league, tier })[0] ?? null);
  return (
    <View style={styles.league}>
      <PressableScale
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={[leagueLabel(t, tier), line].filter(Boolean).join(', ')}
        accessibilityHint={t('leagues.card.open')}
        style={styles.leagueWay}
        testID="league-title"
      >
        <MedalArc tier={tier} />
        <View style={[styles.nameRow, { flexDirection: dir.row }]}>
          {/* As wide as the arrow at the other end, so the name keeps the middle. */}
          <View style={styles.arrow} />
          <Text style={[styles.name, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading}>
            {t('leagues.leagueName', { tier: leagueName(t, tier) })}
          </Text>
          <Icon name="chevron-right" size={18} weight="bold" color={colors.textSecondary} style={dir.flip} grows />
        </View>
        {line ? <Text style={[styles.line, { color: colors.textSecondary }]}>{line}</Text> : null}
      </PressableScale>
      {resting ? (
        <ClayButton
          label={t('leagues.notJoined.start')}
          icon="book"
          tone="primary"
          onPress={() => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } })}
          style={styles.start}
        />
      ) : null}
    </View>
  );
}

/** How long the week still runs: the league's own end, or the same Monday where the league has not answered. */
function WeekLeft({ endsAt }: { endsAt: string | undefined }): React.JSX.Element {
  const { t, locale } = useI18n();
  const left = useClock((now) => weekLeftText(t, endsAt ?? weekEndsAt(weekStart(new Date(now))).toISOString(), locale, now));
  return <StagePill icon="timer">{left}</StagePill>;
}

/** What "this season" is: its first and last day, which turn at 00:00 UTC and so are named there. */
function SeasonDates(): React.JSX.Element {
  const { locale } = useI18n();
  const { colors } = useTheme();
  const dates = useClock((now) => {
    const season = leagueSeasonOf(new Date(now));
    const day = (at: Date): string => dateText(at, locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
    // The last day is the one before the next season opens.
    return `${day(seasonStartsAt(season))} – ${day(new Date(seasonEndsAt(season).getTime() - 1))}`;
  });
  return <Text style={[styles.line, { color: colors.textPrimary }]} testID="rankings-season">{dates}</Text>;
}

function SeasonLeft(): React.JSX.Element {
  const { t } = useI18n();
  const days = useClock((now) => weekDaysLeft(seasonEndsAt(leagueSeasonOf(new Date(now))).toISOString(), now) ?? 0);
  return <StagePill icon="timer">{days === 0 ? t('rankings.season.lastDay') : days === 1 ? t('leagues.dayLeft') : t('leagues.daysLeft', { count: days })}</StagePill>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { gap: spacing.md, paddingBottom: spacing.lg },
  switch: { paddingHorizontal: layout.gutter },
  league: { alignItems: 'center', gap: spacing.ms },
  start: { marginHorizontal: layout.gutter },
  leagueWay: { alignSelf: 'stretch', alignItems: 'stretch' },
  nameRow: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: layout.gutter },
  arrow: { width: 18 },
  name: { ...display(typography.sizes.title), textAlign: 'center', flexShrink: 1 },
  line: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', paddingHorizontal: spacing.xl, marginTop: 2 },
});
