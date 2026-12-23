/**
 * Kevok on the website, alone on the screen like a lesson. The page mounts the flight (games/flight/engine) and is its
 * host: the words in the reader's language, the learner's own pigeon, what this browser kept, haptics, and the round
 * calls the phone makes the same way (shared flight/host.ts). The engine loads only when the page opens. Once the day's
 * round is played (games/dailyRound.tsx) the page says when the next one comes in the flight's place.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FLIGHT_GAME,
  FLIGHT_TEXT_KEYS,
  FLIGHT_TEXT_SOURCES,
  flightRounds,
  isLetterBird,
  localeDir,
  roundLocale,
  readFlightSaved,
  type FlightConfig,
  type FlightHaptic,
  type FlightHost,
  type FlightSaved,
  type FlightTexts,
  type LettersHome,
} from '@kurda/shared';
import { useAuth } from '../../auth/AuthProvider';
import { ErrorState, Loading } from '../../components/states';
import type { MessageKey } from '../../i18n/en';
import { useI18n } from '../../i18n/I18nProvider';
import { dialectName } from '../../learn/dialectName';
import { haptic, type WebHapticEvent } from '../../lib/haptics';
import { useReader } from '../reader';
import { RoundPlayed, useDailyRound } from '../dailyRound';
import { useAvailabilityRead, useGameDialect } from '../soloRounds';
import type { FlightMount } from './engine';
import './flight-page.css';

/** Where this browser keeps the flight's bests, today's goals and the sound switch. */
const KEPT = 'hevalo_flight_v1';

/** The page's haptic moments as the website's vibration patterns. */
const HAPTICS: Readonly<Record<FlightHaptic, WebHapticEvent>> = {
  tap: 'tap',
  right: 'correct',
  golden: 'celebrate',
  wrong: 'wrong',
  goal: 'celebrate',
  star: 'tap',
};

function readKept(): FlightSaved {
  try {
    return readFlightSaved(JSON.parse(localStorage.getItem(KEPT) ?? 'null'));
  } catch {
    return readFlightSaved(null);
  }
}

function keep(saved: FlightSaved): void {
  try {
    localStorage.setItem(KEPT, JSON.stringify(saved));
  } catch {
    // a full or blocked store only loses the bests, never the flight
  }
}

export function FlightPage(): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const reader = useReader();
  const navigate = useNavigate();
  const dialect = useGameDialect();
  const { availability, failed, reload } = useAvailabilityRead(dialect);
  const stage = useRef<HTMLDivElement>(null);
  // The learner's own letter bird; the first, grey one when they have none or letters are not theirs to use.
  const [bird, setBird] = useState<number | null>(null);
  // The flight is on screen; its code could not be fetched; each Retry asks for it again.
  const [flying, setFlying] = useState(false);
  const [broken, setBroken] = useState(false);
  const [tries, setTries] = useState(0);
  const round = useDailyRound('cloud-flight');
  const { spent, asking, refused } = round;

  useEffect(() => {
    let live = true;
    void client.get<Pick<LettersHome, 'bird'>>('/letters?landings=1').then((res) => {
      if (live) setBird(res.ok && isLetterBird(res.data.bird) ? res.data.bird : 0);
    });
    return () => {
      live = false;
    };
  }, [client]);

  // A variety without enough words has no entry yet; the flight then says so on its own first panel.
  const difficulties = useMemo(
    () => (availability ? (availability.games.find((g) => g.id === FLIGHT_GAME)?.difficulties ?? []) : null),
    [availability],
  );

  useEffect(() => {
    const root = stage.current;
    if (!root || !difficulties || bird === null || asking || spent) return;
    const texts = Object.fromEntries(FLIGHT_TEXT_KEYS.map((key) => [key, t(FLIGHT_TEXT_SOURCES[key] as MessageKey)])) as FlightTexts;
    const config: FlightConfig = {
      texts,
      locale,
      dir: localeDir(locale),
      dialectName: dialectName(t, dialect),
      kurdishDir: dialect === 'ckb' ? 'rtl' : 'ltr',
      difficulties,
      bird,
      saved: readKept(),
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      insets: { top: 0, bottom: 0 },
    };
    const rounds = flightRounds(
      async <T,>(path: string, body?: unknown) => {
        const res = await client.post<T>(path, body);
        if (!res.ok) refused(res.error);
        return res;
      },
      dialect,
      roundLocale(reader, dialect),
    );
    const host: FlightHost = {
      ...rounds,
      save: keep,
      haptic: (kind) => haptic(HAPTICS[kind]),
      exit: () => navigate('/app/games'),
    };
    let mount: FlightMount | null = null;
    let gone = false;
    import('./engine').then(
      ({ mountFlight }) => {
        if (gone) return;
        mount = mountFlight(root, config, host);
        setFlying(true);
      },
      () => {
        if (!gone) setBroken(true);
      },
    );
    return () => {
      gone = true;
      mount?.destroy();
    };
  }, [asking, bird, client, dialect, difficulties, locale, navigate, reader, refused, spent, t, tries]);

  const retry = (): void => {
    setBroken(false);
    setTries((n) => n + 1);
    if (!availability) reload();
  };
  const unreachable = broken || (failed && !availability);
  return (
    <section className="flight-page" aria-label={t('games.flight.name')}>
      <div ref={stage} className="flight-page__stage" />
      {unreachable ? (
        <div className="flight-page__over">
          <ErrorState message={t('error.offline')} onRetry={retry} back={{ to: '/app/games', label: t('games.solo.backToGames') }} />
        </div>
      ) : spent ? (
        <div className="flight-page__over">
          <RoundPlayed round={round}>
            <Link to="/app/games" className="btn btn-primary">
              {t('games.solo.backToGames')}
            </Link>
          </RoundPlayed>
        </div>
      ) : flying ? null : (
        <div className="flight-page__over">
          <Loading />
        </div>
      )}
    </section>
  );
}
