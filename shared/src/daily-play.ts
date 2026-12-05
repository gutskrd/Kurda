/**
 * One free play a day of each game for anyone who is not a Hevalo+ member, counted on the server per UTC day. Starting
 * a round, hosting a game with friends and offering a rematch each use the day's play of that game; going back to a
 * round already started, and joining someone else's game, never do. Members play as often as they like.
 */
import type { PlayGame } from './play.js';

/** The Games page's games, by the names the page gives them (its emblems). */
export const DAILY_PLAY_GAMES = ['peyvok', 'rhyme', 'race', 'memory-thief', 'detective', 'last-letter', 'impostor', 'who-am-i', 'quiz'] as const;
export type DailyPlayGame = (typeof DAILY_PLAY_GAMES)[number];

/** Plays a day of each game without Hevalo+. */
export const FREE_PLAYS_PER_DAY = 1;

/** The refusal once the day's play of a game is used: 429, with `DailyPlayDetails`. */
export const DAILY_PLAY_USED = 'DAILY_PLAY_USED';

/** What the refusal carries: which game, and the seconds until the next UTC midnight, when it can be played again. */
export interface DailyPlayDetails {
  game: DailyPlayGame;
  retryAfterSec: number;
}

/**
 * `GET /me/daily-plays`: whether the account plays without a count (a member), which games' play today is used, and
 * the seconds until the count starts again.
 */
export interface DailyPlays {
  unlimited: boolean;
  used: DailyPlayGame[];
  resetsInSec: number;
}

export function isDailyPlayGame(v: unknown): v is DailyPlayGame {
  return (DAILY_PLAY_GAMES as readonly unknown[]).includes(v);
}

/** The game a lobby of a friends' game counts against; null for one that is not a Games-page game (a story's questions). */
export function dailyPlayOf(game: PlayGame): DailyPlayGame | null {
  if (game === 'wordle-battle') return 'peyvok';
  if (game === 'rhyme-match') return 'rhyme';
  if (game === 'stories') return null;
  return game;
}

/** A refusal's details, when they are this refusal's; anything else is read as nothing. */
export function readDailyPlayDetails(details: unknown): DailyPlayDetails | null {
  if (!details || typeof details !== 'object') return null;
  const { game, retryAfterSec } = details as Record<string, unknown>;
  if (!isDailyPlayGame(game) || typeof retryAfterSec !== 'number' || !Number.isFinite(retryAfterSec)) return null;
  return { game, retryAfterSec: Math.max(0, Math.round(retryAfterSec)) };
}
