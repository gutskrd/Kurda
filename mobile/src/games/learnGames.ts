import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { listedLearnGames, type GameDialect, type GamesAvailability, type LearnGameId, type ListedLearnGame, type SoloStanding } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { TranslationKey } from '../i18n/translations';
import { deviceStore } from '../keyboard/deviceStore';
import { useCourseDialect } from '../learn/courseDialect';
import { GAME_CARDS, learnGameCard, type GameCard, type GameMode } from './gameCards';
import { LAST_LETTER_CARD, offeredDialects, useLastLetterAvailability } from '../lastletter/learnCard';

/**
 * The learning games on the phone: which of the shared registry's games this app has a screen for, and the words on
 * each card on the Games page. A game is listed once it has enough approved content in the learner's Kurdish (GET
 * /games/availability). Build a Sentence and Hear It, Find It are practice exercises (practice/exercises.ts), never
 * listed here.
 */

/** The screens the learning games open on (root stack routes). */
export type LearnGameRoute = 'MemoryThief' | 'Detective' | 'Flight' | 'LastLetter' | 'Impostor' | 'WhoAmI' | 'Quiz';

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
  'cloud-flight': { route: 'Flight', name: 'games.flight.name', line: 'games.card.flight' },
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

/** Where the learner stands in a game in a variety: a round to come back to, today's shared rounds, their record. Null until known. */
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

/**
 * Whether the phone lists games still short of approved content: off, since store review rejects cards that say "coming
 * soon" and open nothing. The website lists them all; the cards can still say "coming soon" (games/GamesScreen).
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

/** Whether each learning game can be played, as the two answers merge below. */
type Openings = Array<{ id: string; available: boolean }>;

/**
 * Where this phone keeps the last list it was given, per Kurdish and per guest or member, so Games opens on it at once
 * while the list is asked again. It holds only which games are open, the same for everybody.
 */
const KEPT = 'hevalo_games_listing_v1';
/** What the phone said of it, for every place that lists games after the first; null until it has been read in this run. */
let read: Record<string, unknown> | null = null;

function openings(value: unknown): Openings | null {
  if (!Array.isArray(value)) return null;
  return value.every((g) => typeof g?.id === 'string' && typeof g?.available === 'boolean') ? (value as Openings) : null;
}

async function readKept(): Promise<Record<string, unknown>> {
  if (read) return read;
  const raw = await deviceStore.get(KEPT);
  if (read) return read;
  try {
    const all: unknown = JSON.parse(raw ?? '{}');
    read = all && typeof all === 'object' ? (all as Record<string, unknown>) : {};
  } catch {
    read = {};
  }
  return read;
}

async function keep(key: string, games: Openings): Promise<void> {
  read = { ...(await readKept()), [key]: games.map(({ id, available }) => ({ id, available })) };
  await deviceStore.set(KEPT, JSON.stringify(read));
}

/** Test seam: the app as it starts, with the phone's list not read yet. */
export function forgetListing(): void {
  read = null;
}

const keptKey = (dialect: GameDialect, isGuest: boolean): string => `${dialect}:${isGuest ? 'guest' : 'member'}`;

/** The list this phone was last given under `key`: null where there is none, undefined until the phone has said. */
function useKept(key: string): Openings | null | undefined {
  const [all, setAll] = useState(read);
  useEffect(() => {
    let live = true;
    void readKept().then((said) => {
      if (live) setAll(said);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return useMemo(() => all && openings(all[key]), [all, key]) ?? (all ? null : undefined);
}

/** Every game's card on the phone: those with screens of their own, then the learning games as listed. */
export function phoneGameCards(listed: readonly ListedLearnGame[]): GameCard[] {
  return [
    ...GAME_CARDS,
    ...listed.flatMap(({ game: g, ready }): GameCard[] => {
      const phone = PHONE_LEARN_GAMES[g.id];
      const mode: GameMode = g.mode === 'solo' ? 'solo' : g.mode === 'multi' ? 'friends' : 'both';
      return phone ? [learnGameCard({ id: g.id, ...phone, mode, ready })] : [];
    }),
  ];
}

/** The cards of the games this phone last heard can be played, without asking again: for one game's picture elsewhere (garden/GamesDoor.tsx). */
export function useKeptGameCards(): GameCard[] {
  const dialect = useCourseDialect();
  const { isGuest } = useAuth();
  const kept = useKept(keptKey(dialect, isGuest));
  return useMemo(() => phoneGameCards(listedLearnGames(kept ? { games: kept } : null, PLAYABLE).filter((g) => g.ready)), [kept]);
}

export interface LearnGamesListing {
  games: ListedLearnGame[];
  /** Whether the list is known: answered, kept from an earlier answer, or failed. Until then a screen holds its place. */
  known: boolean;
  /** The phone has not said yet whether it kept one, which takes a moment nobody sees: nothing need stand in its place. */
  reading: boolean;
  /** No list to show for want of an answer, so a screen can say so rather than show a list that is merely short. */
  failed: boolean;
  /** The last ask went unanswered, even where a kept list stands in for it. */
  unanswered: boolean;
  reload: () => void;
}

/** The learning games to list, whether their list is known yet, and a way to ask again. */
export function useLearnGamesListing(): LearnGamesListing {
  const dialect = useCourseDialect();
  const { isGuest } = useAuth();
  const { availability, failed, reload } = useAvailability(dialect);
  // The Last Letter is offered where its dictionary can check words (from the multiplayer games' API).
  const chain = useLastLetterAvailability();
  const offered = [...offeredDialects(chain, 'group'), ...offeredDialects(chain, 'solo')].includes(dialect);
  // Both answers before anything is listed, so its card does not start as coming soon and then move.
  const fresh: Openings | null =
    availability && chain !== null ? [...(availability.games ?? []).filter((g) => g.id !== 'last-letter'), { id: 'last-letter', available: offered }] : null;
  const key = keptKey(dialect, isGuest);
  const kept = useKept(key);
  const freshKey = fresh ? JSON.stringify(fresh.map(({ id, available }) => [id, available])) : null;
  // Kept again only when the answer itself changes.
  const keepFresh = useEffectEvent(() => {
    if (fresh) void keep(key, fresh);
  });
  useEffect(() => keepFresh(), [key, freshKey]);
  const shown = fresh ?? kept;
  const listed = listedLearnGames(shown ? { games: shown } : null, PLAYABLE);
  return {
    games: listsUpcoming ? listed : listed.filter((g) => g.ready),
    known: shown != null || failed,
    reading: shown === undefined && !failed,
    failed: failed && !shown,
    unanswered: failed,
    reload,
  };
}
