import type pg from 'pg';
import { contactDetails, stripControlChars } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { assertUnrestricted } from '../moderation/restrictions.js';
import type { ModerationService } from '../moderation/service.js';
import { GAME_FLAG_CONTENT } from '../moderation/sources.js';
import { contactAges, flagHeldContact, type ContactFlags } from '../chat/contact.js';
import type { TrustService } from '../trust/service.js';
import type { AiModerationService } from '../moderation/ai-service.js';

type Executor = Pick<pg.Pool, 'query'>;

/** The parts of the chat pipeline the gate runs, narrow so tests can stand in for them. */
export interface FreeTextDeps {
  db: Executor;
  moderation: Pick<ModerationService, 'isChatMuted' | 'filter' | 'recordOffense'> & ContactFlags;
  trust?: Pick<TrustService, 'checkAction' | 'assessContent' | 'recordAction'>;
  aiMod?: Pick<AiModerationService, 'moderate'>;
}

export interface FreeTextOptions {
  /** the most characters (code points) one move's text may have */
  maxLength: number;
  /** what the text belongs to, for a moderation flag (`<game>:<lobbyId>`) */
  contentRef: string;
  /** selects the ids of everyone else at the table who would read it, `$1` being the writer and `params` from `$2` */
  readersSql: string;
  params: readonly unknown[];
}

/** 422 GAME_CONTACT: the text carried a phone number, email address, link or handle, and was not played. */
export function gameContactRefused(): AppError {
  return new AppError('GAME_CONTACT', 422, 'phone numbers, email addresses, links and handles can’t be used in games');
}

/**
 * The only path for free text a player types in a game (a clue, a guess, a definition) to reach other players. It runs
 * the direct-message checks in the same order (chat/routes.ts) before the game judges the move:
 * 1. Clean and cap: control characters out, spaces collapsed, at most `maxLength` characters (default 400).
 * 2. Chat mutes apply: admin, queue or spam-engine restrictions (`assertUnrestricted`, 403 MUTED) and the offense
 *    ladder (403 CHAT_MUTED).
 * 3. The trust level's message velocity cap (429 TRUST_VELOCITY), and the duplicate and burst spam check, which can
 *    restrict the account (403 AUTO_MODERATED).
 * 4. Contact details (shared `contactDetails`) are refused for everyone (422 GAME_CONTACT), so a refusal never tells
 *    anyone that a minor is at the table; where the writer or a reader is not known to be an adult, a moderator is
 *    shown that it was tried, as chat does (chat/contact.ts). Nothing went anywhere, so it is no offense.
 * 5. The wordlist filter refuses a flagged text outright (422 TEXT_NOT_ALLOWED) instead of masking it, since a
 *    starred-out clue is useless; it still counts as an offense.
 * 6. The classifier refuses a high-confidence hit (422 CONTENT_BLOCKED) and flags lower ones for moderators, as chat
 *    does.
 *
 * The returned text is what is stored with the move (reports judge it) and shown only to that game's players, never in
 * a link or elsewhere.
 */
export async function gateFreeText(deps: FreeTextDeps, userId: string, raw: string, opts: FreeTextOptions): Promise<string> {
  const clean = stripControlChars(String(raw ?? ''))
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
  if (!clean) throw new AppError('EMPTY_TEXT', 400, 'write something first');
  if ([...clean].length > opts.maxLength) {
    throw new AppError('TEXT_TOO_LONG', 400, `at most ${opts.maxLength} characters`, { max: opts.maxLength });
  }
  await assertUnrestricted(deps.db, userId, 'chat');
  if (await deps.moderation.isChatMuted(userId)) throw new AppError('CHAT_MUTED', 403, 'you are muted from chat');
  if (deps.trust) {
    const gate = await deps.trust.checkAction(userId, 'message');
    if (!gate.allowed) {
      throw new AppError('TRUST_VELOCITY', 429, 'you are writing too fast. Slow down while your account is new', { retryAfterSec: gate.retryAfterSec });
    }
    const spam = await deps.trust.assessContent(userId, clean);
    if (spam.enforced) throw new AppError('AUTO_MODERATED', 403, 'your account has been restricted for spam-like activity');
  }
  const kinds = contactDetails(clean);
  if (kinds.length > 0) {
    const { writer, reader } = await contactAges(deps.db, { writerId: userId, readersSql: opts.readersSql, params: opts.params });
    if (writer || reader) {
      await flagHeldContact(deps.moderation, userId, { targetType: 'game_text', kinds, minorTarget: reader, contentRef: opts.contentRef });
    }
    throw gameContactRefused();
  }
  const filtered = deps.moderation.filter(clean);
  if (filtered.flagged) {
    await deps.moderation.recordOffense(userId).catch(() => undefined);
    throw new AppError('TEXT_NOT_ALLOWED', 422, 'that cannot be said here');
  }
  if (deps.aiMod) {
    const verdict = await deps.aiMod.moderate({ surface: 'chat', text: clean, authorId: userId, contentType: GAME_FLAG_CONTENT, contentRef: opts.contentRef });
    if (verdict.blocked) throw new AppError('CONTENT_BLOCKED', 422, 'this was blocked by moderation');
  }
  await deps.trust?.recordAction(userId, 'message');
  return clean;
}
