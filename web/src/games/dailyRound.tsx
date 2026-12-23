/**
 * The day's round of each game on the website (shared daily-play.ts): which are played today, the line under a Start
 * that says it uses the round, and the calm notice that stands in the Start's place once it is played. A Hevalo+ member
 * is never asked about, since nothing is counted for them.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DAILY_PLAY_USED, isHostedGame, readDailyPlayDetails, type DailyPlayGame, type DailyPlays } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { isPlusMember, plusOfferAllowed } from '../gifts/nudges';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { ApiError } from '../lib/types';
import { durationInWords } from '../lib/timeWords';
import { useApiGet } from '../lib/useApi';
import { useParentalOff } from '../parental/ParentalNote';
import { PLUS_PAGE_OPEN } from '../plus/open';
import './daily-round.css';

/** The day's rounds as the server has them; null for a visitor, a member, and until it answers. */
export function useDailyPlays(ask = true): { plays: DailyPlays | null; asking: boolean; reload: () => void } {
  const { status, user } = useAuth();
  const counted = ask && status === 'signedIn' && !isPlusMember(user);
  const { data, error, reload } = useApiGet<DailyPlays>(counted ? '/me/daily-plays' : null, { fresh: true });
  const plays = data && data.unlimited === false && Array.isArray(data.used) ? data : null;
  // A page left open past the hour the rounds start again reads them again by itself.
  useAtReset(plays && plays.used.length > 0 ? plays.resetsInSec : null, reload);
  // Asked from the first draw on, before the request itself is under way, so nothing starts ahead of the answer.
  const asking = ask && (status === 'restoring' || (counted && data === null && error === null));
  return { plays, asking, reload };
}

function useAtReset(inSec: number | null, then: () => void): void {
  useEffect(() => {
    if (inSec === null) return;
    const timer = window.setTimeout(then, (inSec + 1) * 1000);
    return () => window.clearTimeout(timer);
  }, [inSec, then]);
}

/** One game's round, as its page needs it. */
export interface DailyRound {
  game: DailyPlayGame | null;
  /** The rounds are still being asked for. */
  asking: boolean;
  /** Counted for this account, and still to play today. */
  unplayed: boolean;
  /** Played today: nothing new can be started or hosted until `resetsInSec` have passed. */
  spent: boolean;
  resetsInSec: number;
  /** Call once a game on one phone is dealt, which uses the round at once. */
  dealt: () => void;
  /** Whether a refused start was refused for this; the notice then says so in place of an error. */
  refused: (error: ApiError) => boolean;
}

/**
 * `game` null counts nothing: a story's game, or a lesson's exercise. With `ask` false only a refusal says the round is
 * played, for a start that may still go through when it is (a rematch, where either player's Hevalo+ covers both).
 * `over` says that the round on screen was played to the end, which is what uses it.
 */
export function useDailyRound(game: DailyPlayGame | null, { ask = true, over = false }: { ask?: boolean; over?: boolean } = {}): DailyRound {
  const { plays, asking, reload } = useDailyPlays(ask && game !== null);
  // A refusal stands even if the read failed or has not caught up with another device.
  const [refusal, setRefusal] = useState<{ game: DailyPlayGame; retryAfterSec: number } | null>(null);
  const clear = useCallback(() => setRefusal(null), []);
  useAtReset(refusal?.retryAfterSec ?? null, clear);
  const refused = useCallback(
    (error: ApiError): boolean => {
      if (error.code !== DAILY_PLAY_USED || game === null) return false;
      setRefusal(readDailyPlayDetails(error.details) ?? { game, retryAfterSec: error.retryAfterSec ?? 0 });
      return true;
    },
    [game],
  );
  const refusedNow = game !== null && refusal?.game === game ? refusal : null;
  useEffect(() => {
    if (over) reload();
  }, [over, reload]);
  const spent = refusedNow !== null || (game !== null && plays !== null && (over || plays.used.includes(game)));
  return {
    game,
    asking,
    unplayed: game !== null && plays !== null && !spent,
    spent,
    resetsInSec: refusedNow?.retryAfterSec ?? plays?.resetsInSec ?? 0,
    dealt: reload,
    refused,
  };
}

/** Under a Start, for whoever's rounds are counted: that it uses today's; as a host, that the people invited join free. */
export function RoundNote({ round, hosting = false }: { round: DailyRound; hosting?: boolean }): React.JSX.Element | null {
  const t = useT();
  if (!round.unplayed) return null;
  return <p className="dr-note">{t(hosting ? 'games.daily.hostUsesRound' : 'games.daily.usesRound')}</p>;
}

/** The way to Hevalo+ from the day's rounds, shown only to a known adult who could join: a button, or `inline` in a line of text. */
export function PlayOnLink({ inline = false }: { inline?: boolean }): React.JSX.Element | null {
  const t = useT();
  const { user } = useAuth();
  if (!PLUS_PAGE_OPEN || !plusOfferAllowed(user)) return null;
  return (
    <Link to="/app/plus?from=games" className={inline ? 'gp-daily-plus reach-line' : 'btn btn-secondary'}>
      {t('games.daily.plus')}
    </Link>
  );
}

/**
 * Today's round is played: not a fault, so it is said calmly, with when the next one comes, that a friend's game can
 * still be joined where the game has one, and the way to play on. `children` are the page's own ways from here.
 */
export function RoundPlayed({ round, children }: { round: DailyRound; children?: React.ReactNode }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const onlineOff = useParentalOff('games');
  return (
    <div className="dr-played" role="status">
      <Postmark className="dr-played-mark" />
      <p className="dr-played-text">{t('error.code.dailyPlayUsed', { duration: durationInWords(round.resetsInSec, t, locale) })}</p>
      {round.game && isHostedGame(round.game) && !onlineOff && <p className="dr-played-more">{t('games.daily.friendHosts')}</p>}
      <div className="dr-played-ways">
        {children}
        <PlayOnLink />
      </div>
    </div>
  );
}

const WAVES = 'M2 22c5-4 9-4 14 0s9 4 14 0M2 32c5-4 9-4 14 0s9 4 14 0M2 42c5-4 9-4 14 0s9 4 14 0';

/** The mark of a used stamp: two rings, a tick and wavy lines in plain ink, on paper of its own so it shows on a dark cover too. */
export function Postmark({ className }: { className: string }): React.JSX.Element {
  return (
    <svg className={`dr-postmark ${className}`} viewBox="0 0 96 64" aria-hidden="true">
      <path className="dr-postmark-paper" d={WAVES} />
      <circle className="dr-postmark-seal" cx="64" cy="32" r="26" />
      <circle cx="64" cy="32" r="20.5" />
      <path className="dr-postmark-tick" d="M54 32.5l6.5 6.5 13-14" />
      <path d={WAVES} />
    </svg>
  );
}
