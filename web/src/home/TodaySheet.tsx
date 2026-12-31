import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { LeagueView } from '@kurda/shared';
import { numberText } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { ChevronIcon } from '../components/icons';
import { Sheet } from '../components/Sheet';
import { DailyBody } from '../daily/DailySheet';
import type { Today } from '../daily/today';
import { useLocale, useT } from '../i18n/I18nProvider';
import { GoalRing } from '../leagues/GoalRing';
import { useApiGet } from '../lib/useApi';
import { QuestsBody } from '../quests/QuestsBody';
import type { QuestBoard } from '../quests/useQuestDay';
import { LeagueEmblem } from '../ranks/art';
import { leagueNamed, withMeaning } from '../ranks/names';
import { TodayScene } from './TodayScene';
import '../daily/daily.css';
import '../quests/quests.css';
import './today-sheet.css';

/** Where the sheet opens: at the top, or scrolled to today's quests. */
export type TodayPart = 'top' | 'quests';

/** The league's emblem or the goal ring in a row of the sheet. */
const LEAGUE_ART = 36;

/**
 * Home's day in one sheet, opened from the row over the wall, the fire by the title or the module in the friends column:
 * the painting of the hour, the streak (or for anyone not shown a day count, the week) with today's Zêr, today's quests,
 * the week's league for an adult who takes part, and the choice to keep the day's row on Home.
 */
export function TodaySheet({
  open,
  at,
  onClose,
  today,
  board,
  weekly,
  onHome,
  onShowOnHome,
  onOpenChest,
}: {
  open: boolean;
  at: TodayPart;
  onClose: () => void;
  today: Today;
  board: QuestBoard;
  weekly: boolean;
  /** Whether the day's row shows on Home. */
  onHome: boolean;
  onShowOnHome: (show: boolean) => void;
  onOpenChest: () => void;
}): React.JSX.Element {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} label={t('learn.today.title')} className="daily-sheet today-sheet">
      {open ? (
        <TodayBody at={at} today={today} board={board} weekly={weekly} onHome={onHome} onShowOnHome={onShowOnHome} onOpenChest={onOpenChest} onClose={onClose} />
      ) : null}
    </Sheet>
  );
}

/** The open sheet's contents, mounted only while open, so it opens fresh at its part each time. */
function TodayBody({
  at,
  today,
  board,
  weekly,
  onHome,
  onShowOnHome,
  onOpenChest,
  onClose,
}: {
  at: TodayPart;
  today: Today;
  board: QuestBoard;
  weekly: boolean;
  onHome: boolean;
  onShowOnHome: (show: boolean) => void;
  onOpenChest: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const t = useT();
  const { user } = useAuth();
  const quests = useRef<HTMLElement>(null);
  const hour = new Date().getHours();
  // An adult in the leagues sees the week's place; everyone else's week is the streak and the quests alone.
  const league = user?.knownAdult === true && user.leaguesEnabled !== false;

  useLayoutEffect(() => {
    if (at === 'quests') quests.current?.scrollIntoView?.({ block: 'start' });
  }, [at]);

  return (
    <DailyBody
      today={today}
      onLearn={onClose}
      weekly={weekly}
      top={<TodayScene hour={hour} />}
      after={
        <>
          {board.day && (
            <section className="today-sheet-part quests-sheet" ref={quests} aria-label={t('quests.title')}>
              <QuestsBody board={board} active onOpenChest={onOpenChest} />
            </section>
          )}
          {league && <LeagueLine />}
          <div className="today-sheet-home">
            <Button variant="secondary" size="sm" onClick={() => onShowOnHome(!onHome)}>
              {onHome ? t('home.today.hide') : t('home.today.show')}
            </Button>
            <p className="daily-quiet">{onHome ? t('home.today.hideNote') : t('home.today.showNote')}</p>
          </div>
        </>
      }
    />
  );
}

/** The week's league in one row leading to the rankings: the emblem, the league's name and the place, or the weekly goal. */
function LeagueLine(): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const number = (n: number): string => numberText(n, locale);
  const answer = useApiGet<LeagueView>('/me/league');
  const league = answer.data && typeof answer.data.weeklyXp === 'number' ? answer.data : null;
  if (!league) return null;
  const xp = number(league.weeklyXp);
  const goal = number(league.goalXp);
  const personal = league.mode === 'personal' || league.optedOut;
  const tier = personal ? null : league.tier;
  let title: string;
  let detail: string;
  if (!tier) {
    // Out of the leagues it is the week's own goal; someone never placed is told how to join.
    title = personal ? t('leagues.personal.title') : t('home.league.title');
    detail = personal ? (league.goalMet ? t('leagues.personal.met') : t('home.league.goal', { xp, goal })) : t('home.league.join');
  } else {
    title = leagueNamed(t, tier).name;
    detail = !league.joined
      ? t('home.league.join')
      : league.safe || league.goalMet
        ? t('leagues.safe')
        : t('home.league.place', { rank: number(league.rank), size: number(league.groupSize), xp, goal });
  }
  return (
    <Link to="/app/rankings" className="daily-row today-sheet-league">
      <span className="today-sheet-league-art" aria-hidden="true">
        {tier ? <LeagueEmblem tier={tier} size={LEAGUE_ART} title={withMeaning(t, leagueNamed(t, tier))} /> : <GoalRing xp={league.weeklyXp} goal={league.goalXp} size={LEAGUE_ART} label={false} />}
      </span>
      <span className="daily-row-words">
        <span>{title}</span>
        <span className="today-sheet-league-detail">{detail}</span>
      </span>
      <ChevronIcon size={18} className="daily-row-go" />
    </Link>
  );
}
