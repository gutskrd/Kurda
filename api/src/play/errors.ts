import type { z } from 'zod';
import { AppError } from '../plugins/errors.js';

/** The one answer for any game someone may not see (missing, called off, not theirs, removed), so none reveals anything. */
export function gameNotFound(): AppError {
  return new AppError('GAME_NOT_FOUND', 404, 'no such game');
}

/** Only an account with an age band may open a game to everyone in it with the code; the code stays for older apps. */
export function openGameNotAllowed(): AppError {
  return new AppError('OPEN_GAMES_ADULTS_ONLY', 403, 'this account cannot open a game to people who are not friends');
}

/** What the play layer's rematch and next-round calls answer when they cannot. */
export function nextGameError(reason: 'not-found' | 'not-finished' | 'not-pair' | 'forbidden' | 'empty-pool' | 'empty-lexicon'): AppError {
  switch (reason) {
    case 'not-found':
      return gameNotFound();
    case 'not-finished':
      return new AppError('NOT_FINISHED', 409, 'this game has not finished');
    case 'not-pair':
      return new AppError('NOT_A_PAIR', 409, 'a rematch is for two players');
    case 'forbidden':
      return new AppError('NOT_HOST', 403, 'only the host can open the next round');
    case 'empty-pool':
    case 'empty-lexicon':
      return new AppError('EMPTY_POOL', 503, 'no words available for play');
  }
}

/** A game's settings, checked against its own presets (400 like any bad request body). */
export function parseSettings<S extends z.ZodType>(schema: S, settings: unknown): z.infer<S> {
  const parsed = schema.safeParse(settings ?? {});
  if (!parsed.success) {
    throw new AppError(
      'BAD_SETTINGS',
      400,
      'these settings are not offered',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return parsed.data;
}
