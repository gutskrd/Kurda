/**
 * Words why a join code failed. Reading a code from typed or pasted text is shared with the phone (`typedJoinCode`), and
 * the server normalises the same way (`normalizeJoinCode`), so nothing here judges a code.
 */
import { isMissingRoute } from '@kurda/shared';
import { describeError } from '../lib/api';
import type { ApiError } from '../lib/types';
import type { Translate } from '../i18n/I18nProvider';

/**
 * Why a code failed, as the person can act on it: unknown (or not theirs to join; the server never says which), full,
 * started, too many tries, or a general request failure. A server without the route is said plainly.
 */
export function joinCodeError(error: ApiError, t: Translate): string {
  if (isMissingRoute(error)) return t('play.error.notOnServer');
  if (error.kind === 'rate_limited' || error.status === 429) return t('play.join.tooMany');
  switch (error.code) {
    case 'GAME_FULL':
    case 'BATTLE_FULL':
    case 'MATCH_FULL':
      return t('stories.error.full');
    case 'GAME_STARTED':
    case 'NOT_OPEN':
      return t('stories.error.started');
    case 'GAME_NOT_FOUND':
    case 'NOT_FOUND':
      return t('play.join.notFound');
  }
  if (error.status === 404) return t('play.join.notFound');
  return describeError(error, t);
}
