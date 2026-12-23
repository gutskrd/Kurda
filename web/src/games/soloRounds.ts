import { useCallback, useEffect, useState } from 'react';
import { toDialect, type GameDialect, type GamesAvailability, type LearnGameId, type SoloStanding } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';
import { defaultVariety } from '../stories/prefs';

/**
 * What every solo round checks before starting: the learner's variety, what is available in it (GET
 * /games/availability), and where they stand: a round to come back to, today's shared rounds and their record. Separate from games/learnGames.tsx so lesson practice
 * (learn/practiceTools.tsx) can use it without the games' cards and stylesheets.
 */

/** The learner's variety for the games: their course's, else the interface's, else the one chosen last, else Kurmancî. */
export function useGameDialect(): GameDialect {
  const { locale } = useI18n();
  return toDialect(defaultVariety(locale)) ?? 'kmr';
}

/** What can be played in a variety: null until it answers, whether the last ask went unanswered, and a way to ask again. */
export interface AvailabilityRead {
  availability: GamesAvailability | null;
  failed: boolean;
  reload: () => void;
}

/** What can be played in a variety, asked as the page opens and again on `reload`. */
export function useAvailabilityRead(dialect: GameDialect): AvailabilityRead {
  const { client } = useAuth();
  const [availability, setAvailability] = useState<GamesAvailability | null>(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let live = true;
    void client.get<GamesAvailability>(`/games/availability?dialect=${dialect}`).then((res) => {
      if (!live) return;
      if (res.ok) setAvailability(res.data);
      setFailed(!res.ok);
    });
    return () => {
      live = false;
    };
  }, [client, dialect, asked]);
  const reload = useCallback(() => setAsked((n) => n + 1), []);
  return { availability, failed, reload };
}

/** What can be played in a variety, asked once per visit; null until it answers (or when it cannot). */
export function useAvailability(dialect: GameDialect): GamesAvailability | null {
  return useAvailabilityRead(dialect).availability;
}

/** Where the learner stands in a game in a variety; null until it is known. */
export function useStanding(game: LearnGameId, dialect: GameDialect): SoloStanding | null {
  const { client } = useAuth();
  const [standing, setStanding] = useState<SoloStanding | null>(null);
  useEffect(() => {
    let live = true;
    void client.get<SoloStanding>(`/games/solo/open?game=${game}&dialect=${dialect}`).then((res) => {
      if (live && res.ok) setStanding(res.data);
    });
    return () => {
      live = false;
    };
  }, [client, game, dialect]);
  return standing;
}
