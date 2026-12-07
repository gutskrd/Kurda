import { useCallback, useEffect, useState } from 'react';
import { listedLearnGames, type GameDialect, type GamesAvailability, type LearnGameId, type ListedLearnGame } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { TranslationKey } from '../i18n/translations';
import { useCourseDialect } from '../learn/courseDialect';
import { LAST_LETTER_CARD, offeredDialects, useLastLetterAvailability } from '../lastletter/learnCard';

/**
 * The learning games on the phone: which of the shared registry's games this app has a screen for, and the words on
 * each card in Learn's Games group. A game is listed once it has enough approved content in the learner's Kurdish (GET
 * /games/availability). Build a Sentence and Hear It, Find It are practice exercises (practice/exercises.ts), never
 * listed here.
 */

/** The screens the learning games open on (root stack routes). */
export type LearnGameRoute = 'MemoryThief' | 'Detective' | 'LastLetter' | 'Impostor' | 'WhoAmI' | 'Quiz';

/** One way to play a game whose one screen holds several: what its button says, and the way the screen opens on. */
export interface PhoneGameWay {
  /** Names its button for the tests (`game-<key>`). */
  key: string;
  label: TranslationKey;
  way: 'phone' | 'friends';
}

export interface PhoneGame {
  route: LearnGameRoute;
  name: TranslationKey;
  /** One line: what you do in it. */
  line: TranslationKey;
  /** Its ways to play, where its card offers a button for each rather than one Play. */
  ways?: readonly PhoneGameWay[];
}

export const PHONE_LEARN_GAMES: Partial<Record<LearnGameId, PhoneGame>> = {
  'memory-thief': { route: 'MemoryThief', name: 'games.memory.name', line: 'games.card.memory' },
  detective: { route: 'Detective', name: 'games.detective.name', line: 'games.card.detective' },
  'last-letter': { route: LAST_LETTER_CARD.route, name: LAST_LETTER_CARD.nameKey, line: LAST_LETTER_CARD.lineKey },
  // Listed where /games/availability finds enough approved cards for the learner's Kurdish.
  impostor: { route: 'Impostor', name: 'games.impostor.name', line: 'games.invite.blurb.impostor' },
  // Never played alone: on one phone passed round a room, or with friends online, each a button on its card.
  'who-am-i': {
    route: 'WhoAmI',
    name: 'games.whoAmI.name',
    line: 'games.card.whoAmI',
    ways: [
      { key: 'who-am-i-phone', label: 'games.whoAmI.onePhone', way: 'phone' },
      { key: 'who-am-i-friends', label: 'games.mode.friends', way: 'friends' },
    ],
  },
  // One host's screen and everyone's phone; listed where enough approved words are in the learner's Kurdish.
  quiz: { route: 'Quiz', name: 'games.quiz.name', line: 'games.card.quiz' },
};

const PLAYABLE = Object.keys(PHONE_LEARN_GAMES) as LearnGameId[];

/** What can be played in a variety: null until it answers. */
export interface AvailabilityRead {
  availability: GamesAvailability | null;
  /** The last ask went unanswered, so a screen can say so rather than show a list that is merely empty. */
  failed: boolean;
  /** Asks again. */
  reload: () => void;
}

/** What can be played in a variety, asked when the screen opens and again on `reload`. */
export function useAvailability(dialect: GameDialect): AvailabilityRead {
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

/** A round this learner left unfinished in a variety, to offer first; null when there is none (or until it answers). */
export function useOpenRound(game: LearnGameId, dialect: GameDialect): string | null {
  const { client } = useAuth();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void client.get<{ id: string | null }>(`/games/solo/open?game=${game}&dialect=${dialect}`).then((res) => {
      if (live && res.ok) setOpen(res.data.id);
    });
    return () => {
      live = false;
    };
  }, [client, game, dialect]);
  return open;
}

/**
 * Whether the phone lists games still short of approved content: off, since store review rejects cards that say "coming
 * soon" and open nothing. The website lists them all; the cards can still say "coming soon" (learn/GamesView).
 */
let listsUpcoming = false;

/** Test seam: list the games that cannot be played yet, or stop. */
export function setListsUpcomingGames(on: boolean): void {
  listsUpcoming = on;
}

/** The learning games to list for this learner now, in their own Kurdish, each with whether it can be played yet. */
export function useListedLearnGames(): ListedLearnGame[] {
  return useLearnGamesListing().games;
}

/** The learning games to list, with whether their list is missing for want of an answer and a way to ask again. */
export function useLearnGamesListing(): { games: ListedLearnGame[]; failed: boolean; reload: () => void } {
  const dialect = useCourseDialect();
  const { availability, failed, reload } = useAvailability(dialect);
  // The Last Letter is offered where its dictionary can check words (from the multiplayer games' API).
  const chain = useLastLetterAvailability();
  const offered = [...offeredDialects(chain, 'group'), ...offeredDialects(chain, 'solo')].includes(dialect);
  // Both answers before anything is listed, so its card does not start as coming soon and then move.
  const merged =
    availability && chain !== null
      ? { ...availability, games: [...(availability.games ?? []).filter((g) => g.id !== 'last-letter'), { id: 'last-letter', available: offered }] }
      : null;
  const listed = listedLearnGames(merged, PLAYABLE);
  return { games: listsUpcoming ? listed : listed.filter((g) => g.ready), failed: failed && !availability, reload };
}
