/**
 * Who may open a game to anyone with its code, and what the setup then says. The server holds the same line (api
 * play/access.ts `mayHostOpen`): any account may open a game nobody types in, while a game whose players write to each
 * other opens only to the host's own age band, which `/story-games/options` answers as `canHostOpen`.
 */
import { playersWrite, type PlayGame } from '@kurda/shared';
import type { SessionUser } from '../auth/AuthContext';
import type { TranslationKey } from '../i18n/translations';

/** May open this game to anyone with its code; a guest, or a child's profile, keeps games to friends. */
export function mayOpenCodeGame(user: Pick<SessionUser, 'guest' | 'kind'> | null, game: PlayGame, canHostOpen: boolean): boolean {
  if (!user || user.guest === true || user.kind === 'child') return false;
  return !playersWrite(game) || canHostOpen;
}

/** Who can join an open game with its code: anyone for a game with no chat, else the host's own age band. */
export function openHint(game: PlayGame, user: Pick<SessionUser, 'minor'> | null): TranslationKey {
  if (!playersWrite(game)) return 'stories.access.openHintAll';
  return user?.minor ? 'stories.access.openHintTeen' : 'stories.access.openHint';
}
