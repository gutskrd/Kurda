import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, StyleSheet } from 'react-native';
import { ART_LEAGUE_METAL, type LeagueView } from '@kurda/shared';
import { useFocusRead } from '../api/focusRead';
import { useAuth } from '../auth/AuthContext';
import { TodayStat, TodayStatSkeleton, useStatArt } from '../home/TodayStat';
import { useMoment, usePlayOnce, useSeen, type Seen } from '../home/moments';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { LeagueEmblem } from '../ranks/art';
import { getLeague } from '../ranks/api';
import { leagueTint } from '../ranks/tint';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { GoalRing } from './GoalRing';
import { knownTier, leagueLabel, leagueName } from './format';

/** How long the arrow of a move takes to rise or sink in. */
const MARK_MS = 700;

/** Which way the place moved since this device last showed it, in the same week; null when it did not or cannot say. */
export function movement(seen: Seen, league: LeagueView): 'up' | 'down' | null {
  if (!league.joined || league.mode === 'personal' || league.optedOut) return null;
  if (seen.week !== league.weekKey || !seen.rank || seen.rank === league.rank) return null;
  return league.rank < seen.rank ? 'up' : 'down';
}

/**
 * The week's league as the third column of Home's "Today" card, as on the website: the league's emblem in its colour,
 * the place ("#2") and the league's name, with a check on the emblem once safe and a small arrow when the place moved
 * since the last visit. Out of the leagues it is the week's goal ring with the XP. A tap opens the week's rankings. Read
 * again whenever Home comes into view; a failed read keeps the column, and a tap reads again.
 */
export function LeagueStat(): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const art = useStatArt();
  const [league, setLeague] = useState<LeagueView | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useFocusRead(
    useCallback(
      (live: () => boolean) => {
        void getLeague(client).then((res) => {
          if (!live()) return;
          // An answer without the week's numbers is not shown; a failed reload keeps what was.
          if (res.ok && typeof res.data?.weeklyXp === 'number') {
            setLeague(res.data);
            setFailed(false);
          } else setFailed(true);
        });
      },
      [client],
    ),
  );

  const { ready: seenReady, visit, read: readSeen, remember } = useSeen();
  // Worked out once per answer and per visit against the place last shown, which is then kept for the next visit.
  const seen = useMemo(
    () => (league && seenReady ? { visit, move: movement(readSeen(), league) } : null),
    [league, seenReady, visit, readSeen],
  );
  const move = seen?.move ?? null;
  useEffect(() => {
    if (league && seenReady && league.joined) remember({ week: league.weekKey, rank: league.rank });
  }, [league, seenReady, remember]);
  // The visit's own news, so each visit hears it again.
  const news = useMemo(
    () => (seen ? { has: seen.move !== null, visit } : failed && !league ? { has: false, visit } : undefined),
    [seen, failed, league, visit],
  );
  const moment = useMoment('league', news);
  const rise = usePlayOnce(moment, MARK_MS);
  const open = () => navigation.navigate('Rankings', { board: 'xp', span: 'week' });

  if (!league) {
    if (!failed) return <TodayStatSkeleton kind="league" />;
    return (
      <TodayStat
        kind="league"
        failed
        art={<GoalRing xp={0} goal={1} size={art} tint={leagueTint(null, scheme)} showNumbers={false} />}
        number="–"
        label={t('leagues.home.join')}
        name={[t('leagues.home.join'), t('net.loadFailed'), t('common.retry')].join('. ')}
        onPress={reload}
      />
    );
  }

  const n = (v: number) => formatNumber(v, locale);
  const tier = knownTier(league.tier);
  const personal = league.mode === 'personal' || league.optedOut;
  const goal = t('leagues.goalProgress', { xp: n(league.weeklyXp), goal: n(league.goalXp) });
  const ring = <GoalRing xp={league.weeklyXp} goal={league.goalXp} size={art} tint={leagueTint(tier, scheme)} showNumbers={false} />;

  if (personal || !tier) {
    const title = personal ? t('leagues.home.personal') : t('leagues.home.join');
    const sub = league.safe ? t('leagues.safe') : personal ? goal : t('leagues.home.joinHint');
    return (
      <TodayStat
        kind="league"
        art={ring}
        number={personal ? n(league.weeklyXp) : '–'}
        label={personal ? t('profile.stat.xp') : title}
        name={`${title}. ${sub}`}
        onPress={open}
      />
    );
  }

  const placed = league.joined;
  const sub = !placed ? t('leagues.home.joinHint') : league.safe ? t('leagues.safe') : goal;
  const moved = move === 'up' ? t('home.tile.movedUp') : move === 'down' ? t('home.tile.movedDown') : null;
  const place = placed ? t('leagues.home.place', { tier: leagueName(t, tier), rank: n(league.rank) }) : leagueLabel(t, tier);
  const shift = rise.interpolate({ inputRange: [0, 1], outputRange: [move === 'down' ? -6 : 6, 0] });
  return (
    <TodayStat
      kind="league"
      art={<LeagueEmblem tier={tier} size={art} label={leagueLabel(t, tier)} />}
      glow={ART_LEAGUE_METAL[tier].mid}
      mark={
        move ? (
          <Animated.View
            style={[styles.mark, { backgroundColor: colors.surfaceRaised, opacity: rise, transform: [{ translateY: shift }] }]}
            testID={`league-stat-${move}`}
          >
            <Icon name={move === 'up' ? 'move-up' : 'move-down'} size={13} color={move === 'up' ? colors.success : colors.textSecondary} />
          </Animated.View>
        ) : placed && league.safe ? (
          <Animated.View style={[styles.mark, { backgroundColor: colors.surfaceRaised }]} testID="league-stat-safe">
            <Icon name="check" size={13} color={colors.success} />
          </Animated.View>
        ) : null
      }
      number={placed ? t(league.rank === 1 ? 'home.tile.placeOne' : 'home.tile.place', { rank: n(league.rank) }) : '–'}
      label={leagueName(t, tier)}
      name={[place, sub, moved].filter(Boolean).join('. ')}
      onPress={open}
    />
  );
}

const styles = StyleSheet.create({
  mark: { width: 20, height: 20, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
