/**
 * One round a day of each game for anyone who is not a Hevalo+ member, counted on the server per UTC day. A round alone
 * and a game hosted for friends use that game's round once they are played to the end, a game on one phone once it is
 * dealt. Joining somebody else's game never does, so only a host ever needs Hevalo+. A round left unfinished can be gone
 * back to or started again. Members play as often as they like.
 */
import type { PlayGame } from './play.js';

/** The Games page's games, by the names the page gives them (its emblems). */
export const DAILY_PLAY_GAMES = [
  'peyvok',
  'rhyme',
  'race',
  'colouring',
  'cloud-flight',
  'memory-thief',
  'detective',
  'last-letter',
  'impostor',
  'who-am-i',
  'quiz',
] as const;
export type DailyPlayGame = (typeof DAILY_PLAY_GAMES)[number];

/** The games someone can host for friends, where the day's round being played still leaves joining a friend's game. */
const HOSTED: ReadonlySet<DailyPlayGame> = new Set(['peyvok', 'rhyme', 'last-letter', 'impostor', 'who-am-i', 'quiz']);

export function isHostedGame(game: DailyPlayGame): boolean {
  return HOSTED.has(game);
}

/** Rounds a day of each game without Hevalo+. */
export const FREE_PLAYS_PER_DAY = 1;

/**
 * Starts a day of each game without Hevalo+: a round cut short by a lost connection or a closed app is started again, and
 * past this many the day's round is played even if none was finished.
 */
export const FREE_STARTS_PER_DAY = 3;

/** The refusal once the day's round of a game is played: 429, with `DailyPlayDetails`. */
export const DAILY_PLAY_USED = 'DAILY_PLAY_USED';

/** What the refusal carries: which game, and the seconds until the next UTC midnight, when it can be played again. */
export interface DailyPlayDetails {
  game: DailyPlayGame;
  retryAfterSec: number;
}

/**
 * `GET /me/daily-plays`: whether the account plays without a count (a member), which games' round today is played, and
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
export function dailyPlayOf(game: Exclude<PlayGame, 'stories'>): DailyPlayGame;
export function dailyPlayOf(game: PlayGame): DailyPlayGame | null;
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
