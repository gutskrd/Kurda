import { useEffect, useMemo, useState } from 'react';
import { ART_LEAGUE_METAL, type LeagueView } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { CheckIcon, DownIcon, UpIcon } from '../components/icons';
import { TodayStat, TodayStatSkeleton } from '../home/TodayStat';
import { readSeen, useMoment, writeSeen, type Seen } from '../home/moments';
import { useLocale, useT } from '../i18n/I18nProvider';
import { LeagueEmblem } from '../ranks/art';
import { leagueName, leagueNamed, withMeaning } from '../ranks/names';
import { GoalRing } from './GoalRing';

/** The emblem's and the ring's size: the card's largest drawing box, so the stylesheet only ever scales them down. */
const STAT_ART = 72;

/** Which way the place moved since this browser last showed it, in the same week; null when it did not or cannot say. */
export function movement(seen: Seen, league: LeagueView): 'up' | 'down' | null {
  if (!league.joined || league.mode === 'personal' || league.optedOut) return null;
  if (seen.week !== league.weekKey || !seen.rank || seen.rank === league.rank) return null;
  return league.rank < seen.rank ? 'up' : 'down';
}

/**
 * The week's league as the third column of Home's "Today" card: the league's emblem in its colour, the place ("#2") and
 * the league's name, with a check on the emblem once safe and a small arrow when the place moved since the last visit.
 * Out of the leagues it is the week's goal ring with the XP. A press opens the rankings.
 */
export function LeagueStat(): React.JSX.Element {
  const { client, user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const [league, setLeague] = useState<LeagueView | null>(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  const who = user?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void client.get<LeagueView>('/me/league').then((res) => {
      if (cancelled) return;
      // An answer without the week's numbers is not shown.
      if (res.ok && typeof res.data?.weeklyXp === 'number') setLeague(res.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [client, asked]);

  // Settled once per answer, then the place is kept for the next visit to compare with.
  const move = useMemo(() => (league && who ? movement(readSeen(who), league) : null), [league, who]);
  useEffect(() => {
    if (league && who && league.joined) writeSeen(who, { week: league.weekKey, rank: league.rank });
  }, [league, who]);
  const moment = useMoment('league', league ? move !== null : failed ? false : undefined);

  if (!league) {
    if (!failed) return <TodayStatSkeleton kind="league" />;
    return (
      <TodayStat
        kind="league"
        failed
        art={<GoalRing xp={0} goal={1} size={STAT_ART} label={false} />}
        number="–"
        label={t('home.league.title')}
        name={[t('home.league.title'), t('net.loadFailed'), t('common.retry')].join('. ')}
        onClick={() => setAsked((n) => n + 1)}
      />
    );
  }

  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const xp = number(league.weeklyXp);
  const goal = number(league.goalXp);
  const personal = league.mode === 'personal' || league.optedOut;
  const tier = personal ? null : league.tier;
  const safe = league.safe || league.goalMet;
  const ring = <GoalRing xp={league.weeklyXp} goal={league.goalXp} size={STAT_ART} label={false} />;

  if (personal || !tier) {
    const title = personal ? t('leagues.personal.title') : t('home.league.title');
    const detail = personal ? (league.goalMet ? t('leagues.personal.met') : t('home.league.goal', { xp, goal })) : t('home.league.join');
    return (
      <TodayStat
        kind="league"
        to="/app/rankings"
        art={ring}
        number={personal ? xp : '–'}
        label={personal ? t('profile.stat.xp') : title}
        name={`${title}. ${detail}`}
      />
    );
  }

  const placed = league.joined;
  const detail = !placed ? t('home.league.join') : safe ? t('leagues.safe') : t('home.league.place', { rank: league.rank, size: league.groupSize, xp, goal });
  const moved = move === 'up' ? t('home.tile.movedUp') : move === 'down' ? t('home.tile.movedDown') : null;
  return (
    <TodayStat
      kind="league"
      to="/app/rankings"
      art={<LeagueEmblem tier={tier} size={STAT_ART} title={withMeaning(t, leagueNamed(t, tier))} />}
      glow={ART_LEAGUE_METAL[tier].mid}
      mark={
        move ? (
          <span className={`today-stat-mark is-${move}`}>{move === 'up' ? <UpIcon size={12} /> : <DownIcon size={12} />}</span>
        ) : placed && safe ? (
          <span className="today-stat-mark is-safe">
            <CheckIcon size={12} weight="bold" />
          </span>
        ) : null
      }
      moment={moment}
      number={placed ? t(league.rank === 1 ? 'home.tile.placeOne' : 'home.tile.place', { rank: number(league.rank) }) : '–'}
      label={leagueNamed(t, tier).name}
      name={[leagueName(t, tier), detail, moved].filter(Boolean).join('. ')}
    />
  );
}
