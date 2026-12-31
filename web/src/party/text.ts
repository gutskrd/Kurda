import type { GameDialect, TextSlip } from '@kurda/shared';
import { describeError } from '../lib/api';
import type { ApiError } from '../lib/types';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';
import { dialectName } from '../learn/map';

/**
 * Why a party game's clue or guess was not taken: the chat pipeline's refusals, then the game's own. Mutes and
 * restrictions go through `describeError` with their time, as on every other send path.
 */
export const SLIP_KEY: Record<TextSlip | 'repeat', MessageKey | null> = {
  empty: null,
  script: 'games.party.slip.script',
  'too-long': 'games.party.slip.tooLong',
  'too-many-words': 'games.party.slip.tooLong',
  repeat: 'games.party.slip.repeat',
};

/** A slip in the reader's words, one about letters naming the table's dialect; null for one that needs none. */
export function slipText(slip: string, t: Translate, dialect: GameDialect): string | null {
  const key = slip in SLIP_KEY ? SLIP_KEY[slip as keyof typeof SLIP_KEY] : null;
  return key ? t(key, { dialect: dialectName(t, dialect) }) : null;
}

export function partyTextError(error: ApiError, t: Translate, saysWordKey: MessageKey, dialect: GameDialect): string {
  switch (error.code) {
    case 'GAME_CONTACT':
      return t('games.party.contact');
    case 'TEXT_NOT_ALLOWED':
      return t('games.party.notAllowed');
    case 'CONTENT_BLOCKED':
      return t('chat.error.blocked');
    case 'TRUST_VELOCITY':
      return t('games.party.tooFast');
    case 'AUTO_MODERATED':
      return t('games.party.paused');
    case 'TEXT_TOO_LONG':
      return t('games.party.slip.tooLong');
    case 'NOT_YOUR_TURN':
      return t('games.party.notYourTurn');
    case 'MOVE_REFUSED': {
      const reason = (error.details as { reason?: unknown } | undefined)?.reason;
      if (reason === 'says-word') return t(saysWordKey);
      if (reason === 'not-ready') return t('games.party.notReady');
      return (typeof reason === 'string' ? slipText(reason, t, dialect) : null) ?? t('games.party.notNow');
    }
    default:
      return describeError(error, t);
  }
}
