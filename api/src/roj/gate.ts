/**
 * What someone writes on a Roj, or names a memory, before it reaches their friends: the checks a move's text gets
 * (mp/free-text.ts), in the same order. Contact details are refused for everyone, so a refusal never says a friend is
 * under 18; where the writer or a friend is not known to be an adult, a moderator is shown that it was tried.
 */
import type pg from 'pg';
import { contactDetails } from '@kurda/shared';
import { contactAges, flagHeldContact, type ContactFlags } from '../chat/contact.js';
import type { AiModerationService } from '../moderation/ai-service.js';
import type { ModerationService } from '../moderation/service.js';
import { ROJ_FLAG_CONTENT, ROJ_MEMORY_FLAG_CONTENT } from '../moderation/sources.js';
import { AppError } from '../plugins/errors.js';
import type { TrustService } from '../trust/service.js';

export interface RojGateDeps {
  db: Pick<pg.Pool, 'query'>;
  moderation: Pick<ModerationService, 'isChatMuted' | 'filter' | 'recordOffense'> & ContactFlags;
  trust?: Pick<TrustService, 'checkAction' | 'assessContent' | 'recordAction'>;
  aiMod?: Pick<AiModerationService, 'moderate'>;
  log?: { warn(obj: unknown, msg: string): void };
}

/** The writer's friends, who are everyone that can read it. */
const FRIENDS_OF_WRITER = `SELECT CASE WHEN f.user_lo = $1 THEN f.user_hi ELSE f.user_lo END FROM friendships f
                             WHERE f.status = 'accepted' AND (f.user_lo = $1 OR f.user_hi = $1)`;

export class RojGate {
  constructor(private readonly deps: RojGateDeps) {}

  /** The trust level's pace for sharing (trust/levels.ts `roj`), words or not. */
  async pace(userId: string): Promise<void> {
    const pace = await this.deps.trust?.checkAction(userId, 'roj');
    if (pace && !pace.allowed) {
      throw new AppError('TRUST_VELOCITY', 429, 'you are sharing too fast. Slow down while your account is new', { retryAfterSec: pace.retryAfterSec });
    }
  }

  /** Counts one shared toward that pace. */
  async shared(userId: string): Promise<void> {
    await this.deps.trust?.recordAction(userId, 'roj');
  }

  /** Throws when `text`, already cleaned, may not go up; `ref` is the row it will be on, for a moderator's flag. */
  async words(userId: string, text: string, what: { type: 'roj' | 'roj_memory'; ref: string }): Promise<void> {
    if (!text) return;
    const { db, moderation, trust, aiMod, log } = this.deps;
    if (await moderation.isChatMuted(userId)) throw new AppError('CHAT_MUTED', 403, 'you are muted, so nothing you write can be shared');
    const spam = await trust?.assessContent(userId, text);
    if (spam?.enforced) throw new AppError('AUTO_MODERATED', 403, 'your account has been restricted for spam-like activity');
    const kinds = contactDetails(text);
    if (kinds.length > 0) {
      const { writer, reader } = await contactAges(db, { writerId: userId, readersSql: FRIENDS_OF_WRITER, params: [] });
      if (writer || reader) await flagHeldContact(moderation, userId, { targetType: what.type, kinds, minorTarget: reader, contentRef: what.ref }, log);
      throw new AppError('ROJ_CONTACT', 422, 'phone numbers, email addresses, links and handles can’t be shared here');
    }
    if (moderation.filter(text).flagged) {
      await moderation.recordOffense(userId).catch(() => undefined);
      throw new AppError('TEXT_NOT_ALLOWED', 422, 'that cannot be said here');
    }
    const contentType = what.type === 'roj' ? ROJ_FLAG_CONTENT : ROJ_MEMORY_FLAG_CONTENT;
    const verdict = await aiMod?.moderate({ surface: 'caption', text, authorId: userId, contentType, contentRef: what.ref });
    if (verdict?.blocked) throw new AppError('CONTENT_BLOCKED', 422, 'this was blocked by moderation');
  }
}
