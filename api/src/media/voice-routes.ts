import type { FastifyInstance } from 'fastify';
import { requireAccount } from '../plugins/auth.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import { AppError } from '../plugins/errors.js';
import { uncheckedString } from '../plugins/unchecked.js';
import type { AppConfig } from '../config/env.js';
import { audioLimits } from './mediaLimits.js';
import { MediaUsageService } from './mediaUsage.js';
import { registerAudioParser, storeAudioMedia } from './audioMedia.js';
import { cleanVoiceBars } from '@kurda/shared';

const VOICE_KIND = 'voice-note';

/**
 * Through-server voice-note upload: raw audio bytes are sniffed, held to the size, storage, op and rate limits,
 * stored, and answered with a confirmed media id for a library post or comment. Its own parser and `bodyLimit` reject
 * oversized uploads (413) before buffering. `?bars=` is how loud it was along the way (shared post-voice.ts); left out, it
 * is drawn as a plain line.
 */
export function registerVoiceRoutes(app: FastifyInstance, config: AppConfig): void {
  const limits = audioLimits(config);
  const usage = new MediaUsageService(app.db, app.redis ?? null);

  registerAudioParser(app, limits.maxUploadBytes);

  app.post(
    '/media/voice',
    {
      config: {
        rawBody: true,
        rateLimit: { max: limits.uploadRateMax, windowMs: limits.uploadRateWindowMs, per: 'user-or-ip' as const },
        skipValidation: true,
      },
      // an account, not a guest: a guest cannot post or comment, so has nothing to attach a recording to
      preHandler: [requireAccount, requireUnrestricted('media')],
    },
    async (req, reply) => {
      if (!app.storage) throw new AppError('MEDIA_UNAVAILABLE', 503, 'media storage is not configured');
      const raw = Buffer.isBuffer(req.body) ? req.body : null;
      if (!raw) return reply.code(415).send({ code: 'INVALID_AUDIO', message: 'send raw audio bytes with an audio/* content-type' });

      const bars = cleanVoiceBars(uncheckedString(req.query, 'bars'));
      const res = await storeAudioMedia({ pool: app.db, storage: app.storage, usage, limits, log: app.log }, VOICE_KIND, raw, req.user!.id, bars);
      if (!res.ok) {
        req.log.warn({ userId: req.user!.id, reason: res.reason, bytes: raw.length }, 'voice note upload rejected');
        return reply.code(res.status).send({ code: res.code, message: res.message });
      }
      return reply.code(201).send({ audioMediaId: res.mediaId, url: res.url, contentType: res.contentType });
    },
  );
}
