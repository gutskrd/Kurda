/**
 * Who may open a game to anyone with its code, and what the code's hint then says. The server holds the same line
 * (api play/access.ts `mayHostOpen`): any account may open a game nobody types in, while a game whose players write to
 * each other opens only to the host's own age band, so only a known adult or a known teen may open one.
 */
import { playersWrite, type PlayGame } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import type { SessionUser } from '../lib/types';

/** May open this game to anyone with its code; a guest, or a child's profile, keeps games to friends. */
export function mayOpenCodeGames(user: Pick<SessionUser, 'knownAdult' | 'minor' | 'guest' | 'kind'> | null, game: PlayGame): boolean {
  if (!user || user.guest === true || user.kind === 'child') return false;
  return !playersWrite(game) || user.knownAdult === true || user.minor === true;
}

/** Who can join an open game with its code: anyone for a game with no chat, else the host's own age band. */
export function openCodeHint(game: PlayGame, user: Pick<SessionUser, 'minor'> | null): MessageKey {
  if (!playersWrite(game)) return 'play.code.hintOpenAll';
  return user?.minor ? 'play.code.hintOpenTeen' : 'play.code.hintOpen';
}
