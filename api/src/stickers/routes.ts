import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { checkLetterDecor, DEFAULT_PAPER, DECOR_STROKES_MAX, readCut } from '@kurda/shared';
import type { AppConfig } from '../config/env.js';
import { lowerUuid } from '../http/ids.js';
import { takeDailyOrRefuse } from '../limits/limits.js';
import { storeImageMedia, type StoreImageOptions } from '../media/imageMedia.js';
import { stickerPictureLimits } from '../media/mediaLimits.js';
import { MediaUsageService } from '../media/mediaUsage.js';
import { POST_PICTURE_KIND } from '../media/postMedia.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import { requireParental } from '../parental/supervision.js';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { uncheckedString } from '../plugins/unchecked.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireBirthMonth } from '../users/age.js';
import { cutSticker, drawingPng, outlineDrawing } from './cut.js';
import type { OwnStickers } from './own.js';

/** How long an app or a cache on the way may keep the address of a sticker's picture, so one taken down is soon gone. */
const KEPT_SECONDS = 600;

/**
 * Stickers people make (own.ts). A photo comes as the part the phone cropped, with the cut in the address; a drawing as
 * its lines, as on any paper.
 *
 *   POST   /me/stickers/own?cut=…      makes one of a photo: raw image bytes
 *   POST   /me/stickers/own/drawing    makes one of a drawing: { strokes }
 *   DELETE /me/stickers/own/:id        deletes it, everywhere
 *   GET    /stickers/:id               its picture, for everybody
 */
export function registerOwnStickerRoutes(server: FastifyInstance, config: AppConfig, own: OwnStickers): void {
  const app = zodRoutes(server);
  const limits = stickerPictureLimits(config);
  const usage = new MediaUsageService(app.db, app.redis ?? null);
  const idParam = z.object({ id: lowerUuid() });
  const publicUrl = (key: string): string | null => (app.storage ? app.storage.publicUrl(key) : null);
  const rateLimit = { max: limits.uploadRateMax, windowMs: limits.uploadRateWindowMs, per: 'user-or-ip' as const, bucket: '/me/stickers/own' };
  // a sticker is a picture shared, so whoever may not share one makes none
  const preHandler = [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireUnrestricted('media'), requireParental('posts')];

  const make = async (req: FastifyRequest, reply: FastifyReply, raw: Buffer, made: NonNullable<StoreImageOptions['made']>): Promise<unknown> => {
    if (!app.storage) throw new AppError('MEDIA_UNAVAILABLE', 503, 'media storage is not configured');
    const userId = req.user!.id;
    await own.assertRoom(userId);
    await takeDailyOrRefuse(app.redis ?? undefined, 'own_stickers_per_day', userId, 'you have made as many stickers as fit in a day; try again tomorrow', { log: app.log });
    const res = await storeImageMedia({ pool: app.db, storage: app.storage, usage, pictures: app.pictures, limits, log: app.log }, POST_PICTURE_KIND, raw, { ownerId: userId, made });
    if (!res.ok) {
      req.log.warn({ userId, reason: res.reason, bytes: raw.length }, 'sticker refused');
      if (res.retryAfterSec) reply.header('retry-after', String(res.retryAfterSec));
      return reply.code(res.status).send({ code: res.code, message: res.message, ...(res.refusal ?? {}) });
    }
    return reply.code(201).send(await own.keep(userId, res.mediaId, publicUrl));
  };

  app.post('/me/stickers/own', { config: { rawBody: true, rateLimit, skipValidation: true }, preHandler }, async (req, reply) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : null;
    if (!raw) return reply.code(415).send({ code: 'INVALID_IMAGE', message: 'send raw image bytes with an image/* content-type' });
    const cut = readCut(uncheckedString(req.query, 'cut'));
    if (!cut) throw new AppError('BAD_CUT', 400, 'say how the photo is cut');
    return make(req, reply, raw, (photo) => cutSticker(photo, cut, limits));
  });

  app.post(
    '/me/stickers/own/drawing',
    { schema: { body: z.object({ strokes: z.array(z.unknown()).min(1).max(DECOR_STROKES_MAX) }) }, config: { rateLimit }, preHandler },
    async (req, reply) => {
      const drawn = checkLetterDecor({ paper: DEFAULT_PAPER, strokes: req.body.strokes }, { strokes: true });
      if (!drawn.ok) throw new AppError('BAD_DRAWING', 400, 'the drawing cannot be read');
      return make(req, reply, await drawingPng(drawn.value.strokes), (png) => outlineDrawing(png, limits));
    },
  );

  app.delete('/me/stickers/own/:id', { schema: { params: idParam }, preHandler: requireAccount }, async (req) => {
    await own.remove(req.user!.id, req.params.id);
    return { on: false };
  });

  app.get('/stickers/:id', { schema: { params: idParam }, config: { rateLimit: { max: 1200, windowMs: 60_000 } } }, async (req, reply) => {
    const key = await own.shown(req.params.id);
    const url = key && publicUrl(key);
    if (!url) return reply.code(404).header('cache-control', 'public, max-age=60').send({ code: 'NO_STICKER', message: 'no such sticker' });
    return reply.header('cache-control', `public, max-age=${KEPT_SECONDS}`).redirect(url, 302);
  });
}
