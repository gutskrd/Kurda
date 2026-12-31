import { useEffect, useMemo } from 'react';
import { listedLearnGames, type LearnGameId, type ListedLearnGame } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import type { MessageKey } from '../i18n/en';
import { LAST_LETTER_CARD, offeredDialects, useLastLetterAvailability } from '../lastletter/learnCard';
import { useAvailabilityRead, useGameDialect } from './soloRounds';

/**
 * The learning games the website has pages for, from the shared registry, and what Learn's Games page (pages/Games.tsx)
 * says of each. Games with enough approved content in the learner's variety (GET /games/availability) are stamps; the
 * rest are listed as coming soon. Build a Sentence and Hear It, Find It are lesson practice exercises instead
 * (learn/practiceTools.tsx); what both lists share is in games/soloRounds.ts.
 */

interface WebGame {
  href: string;
  nameKey: MessageKey;
  /** one line about it: said with its stamp to a screen reader, which sees no cover */
  lineKey: MessageKey;
  /** The full description, shown under the featured stamp and where a game's ways in are offered. */
  bodyKey: MessageKey;
  /** how it is played: alone, with friends, or either on the one page */
  modes: ReadonlyArray<'solo' | 'online'>;
}

export const WEB_LEARN_GAMES: Partial<Record<LearnGameId, WebGame>> = {
  'memory-thief': { href: '/app/games/memory-thief', nameKey: 'games.memory.name', lineKey: 'games.card.memory', bodyKey: 'games.memory.body', modes: ['solo'] },
  detective: { href: '/app/games/detective', nameKey: 'games.detective.name', lineKey: 'games.card.detective', bodyKey: 'games.detective.body', modes: ['solo'] },
  'cloud-flight': { href: '/app/games/flight', nameKey: 'games.flight.name', lineKey: 'games.card.flight', bodyKey: 'games.flight.body', modes: ['solo'] },
  'last-letter': { href: LAST_LETTER_CARD.href, nameKey: LAST_LETTER_CARD.nameKey, lineKey: LAST_LETTER_CARD.blurbKey, bodyKey: LAST_LETTER_CARD.blurbKey, modes: ['solo', 'online'] },
  // Games with friends are listed where /games/availability finds enough approved cards in the learner's variety.
  impostor: { href: '/app/games/impostor', nameKey: 'games.impostor.name', lineKey: 'games.invite.blurb.impostor', bodyKey: 'games.invite.blurb.impostor', modes: ['online'] },
  // never played alone: on one phone passed round a room, or with friends online, and its own page asks which
  'who-am-i': { href: '/app/games/who-am-i', nameKey: 'games.whoAmI.name', lineKey: 'games.card.whoAmI', bodyKey: 'games.whoAmI.blurb', modes: ['online'] },
  quiz: { href: '/app/games/quiz', nameKey: 'games.quiz.name', lineKey: 'games.card.quiz', bodyKey: 'games.quiz.blurb', modes: ['online'] },
};

const PLAYABLE = Object.keys(WEB_LEARN_GAMES) as LearnGameId[];

/** Whether each learning game can be played, as Learn's Games page lists them (the answers merged, below). */
type Openings = Array<{ id: string; available: boolean }>;

/**
 * Where this browser keeps the last list it was given, per variety and per signed in or not, so Games opens on it at
 * once while the list is asked again. It holds only which games are open, the same for everybody.
 */
const KEPT = 'hevalo_games_listing_v1';

function readKept(key: string): Openings | null {
  try {
    const all = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Record<string, unknown> | null;
    const list = all && typeof all === 'object' ? all[key] : null;
    if (!Array.isArray(list)) return null;
    return list.filter((g): g is Openings[number] => !!g && typeof g.id === 'string' && typeof g.available === 'boolean');
  } catch {
    return null;
  }
}

function keep(key: string, games: Openings): void {
  try {
    const all = (JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Record<string, Openings> | null) ?? {};
    localStorage.setItem(KEPT, JSON.stringify({ ...all, [key]: games.map(({ id, available }) => ({ id, available })) }));
  } catch {
    // A browser that keeps nothing asks each visit, as before.
  }
}

/** The learning games for Learn's Games page, with whether the list is known yet and what to do when it could not be read. */
export interface LearnGamesListing {
  /** Each game with whether it can be played yet; empty until the list is known. */
  games: ListedLearnGame[];
  /** The list is known, from this visit's answer or the one kept from the last, or it is known not to be coming. */
  known: boolean;
  /** Nothing came back and nothing was kept, so the page says so and offers to ask again. */
  failed: boolean;
  reload: () => void;
}

/** The learning games to list for this learner now, each with whether it can be played yet. */
export function useLearnGamesListing(): LearnGamesListing {
  const dialect = useGameDialect();
  const { status } = useAuth();
  const { availability, failed, reload } = useAvailabilityRead(dialect);
  // The Last Letter is offered where its dictionary can check words, from its own multiplayer availability.
  const chain = useLastLetterAvailability();
  const offered = [...offeredDialects(chain, 'group'), ...offeredDialects(chain, 'solo')].includes(dialect);
  // Wait for both answers before listing, so its card does not start as coming soon and move; visitors skip that
  // request and see it as not open yet.
  const chainKnown = chain !== null || status === 'signedOut';
  const fresh: Openings | null =
    availability && chainKnown ? [...(availability.games ?? []).filter((g) => g.id !== 'last-letter'), { id: 'last-letter', available: offered }] : null;
  // A visitor's list differs from a member's by the Last Letter; a sign-in still being restored is most likely a member's.
  const key = `${dialect}:${status === 'signedOut' ? 'visitor' : 'member'}`;
  const kept = useMemo(() => readKept(key), [key]);
  const freshKey = fresh ? JSON.stringify(fresh.map(({ id, available }) => [id, available])) : null;
  useEffect(() => {
    if (fresh) keep(key, fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- kept again only when the answer itself changes
  }, [key, freshKey]);
  const shown = fresh ?? kept;
  return {
    games: listedLearnGames(shown ? { games: shown } : null, PLAYABLE),
    known: shown !== null || failed,
    failed: failed && !shown,
    reload,
  };
}
