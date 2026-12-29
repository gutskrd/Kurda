/**
 * Roj over HTTP: a person's own day and their friends', one person's day opened from their face, sharing one, who it is for, who opened it and reacted, and the memories kept on a
 * profile (service.ts, faces.ts, memories.ts). Sharing carries the guards of posting, reading those of reading posts. Closed to guests, and
 * to children by their gate (family/child-gate.ts).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  ROJ_ANSWERS, ROJ_AUDIENCES, ROJ_CARDS, ROJ_KINDS, ROJ_MARKS, ROJ_MEMORY_ITEMS_MAX, ROJ_VIDEO_MAX_BYTES, ROJ_VIDEO_MAX_SECONDS, ROJ_VIDEO_TYPES,
  type RojVideoUpload,
} from '@kurda/shared';
import type { AppConfig } from '../config/env.js';
import { lowerUuid } from '../http/ids.js';
import { takeDailyOrRefuse } from '../limits/limits.js';
import { rojPictureLimits } from '../media/mediaLimits.js';
import { MediaUsageService } from '../media/mediaUsage.js';
import type { VideoTool } from '../media/video.js';
import type { AiModerationService } from '../moderation/ai-service.js';
import type { PictureReviewService } from '../moderation/pictures-service.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import type { ModerationService } from '../moderation/service.js';
import { requireParental, requireSwitchOn } from '../parental/supervision.js';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { tellReacted } from '../social/friend-news.js';
import type { TrustService } from '../trust/service.js';
import { requireBirthMonth } from '../users/age.js';
import type { GardenLook } from './cards.js';
import { RojFaces, rojSpot } from './faces.js';
import { RojGate } from './gate.js';
import { RojMemories } from './memories.js';
import { RojService } from './service.js';
import { RojVideos } from './videos.js';

const VIDEO_SWEEP_MS = 60_000;

declare module 'fastify' {
  interface FastifyInstance {
    rojVideos: RojVideos;
  }
}

const idParams = z.object({ id: lowerUuid() });
const mediaKeyBody = z.string().min(1).max(200);
const rojWho = z.object({ audience: z.enum(ROJ_AUDIENCES), answers: z.enum(ROJ_ANSWERS) });
/** The layers are read by the shared check, which says what is wrong with them. */
const newRoj = z.object({
  kind: z.enum(ROJ_KINDS),
  pictureKey: mediaKeyBody.optional(),
  faceKey: mediaKeyBody.optional(),
  ground: z.string().max(20).optional(),
  card: z.object({ of: z.enum(ROJ_CARDS), id: lowerUuid().optional() }).optional(),
  videoId: lowerUuid().optional(),
  layers: z.unknown().optional(),
  who: rojWho.optional(),
});
export const newReaction = z.object({ emoji: z.enum(ROJ_MARKS).nullable(), pictureKey: mediaKeyBody.optional(), plain: z.boolean().optional() });
const memoryTitleBody = z.string().max(200);
const memoryDays = z.array(lowerUuid()).max(ROJ_MEMORY_ITEMS_MAX);

export function registerRojRoutes(
  server: FastifyInstance,
  config: AppConfig,
  deps: { moderation: ModerationService; pictures: PictureReviewService; trust?: TrustService; aiMod?: AiModerationService; garden: GardenLook; videoTool?: VideoTool },
): { roj: RojService; memories: RojMemories; videos: RojVideos } {
  const app = zodRoutes(server);
  // looked up when needed, since a test gives the app its bucket after it is built
  const storage = () => (app.hasDecorator('storage') ? (app.storage ?? null) : null);
  const publicUrl = (key: string): string | null => storage()?.publicUrl(key) ?? null;
  const gate = new RojGate({ db: app.db, moderation: deps.moderation, trust: deps.trust, aiMod: deps.aiMod, log: app.log });
  const videos = new RojVideos(app.db, {
    pictures: deps.pictures,
    storage,
    usage: new MediaUsageService(app.db, app.redis ?? null, undefined, 60_000),
    limits: rojPictureLimits(config),
    redis: () => (app.hasDecorator('redis') ? app.redis : undefined),
    tool: deps.videoTool,
    log: app.log,
  });
  app.decorate('rojVideos', videos);
  // a video that stopped on its way, in a deploy or an outage, is taken up again
  if (config.NODE_ENV !== 'test') {
    const sweep = setInterval(() => void videos.sweep().catch((err) => app.log.warn({ err }, 'taking up unfinished videos failed')), VIDEO_SWEEP_MS);
    app.addHook('onClose', async () => clearInterval(sweep));
  }
  app.addHook('onClose', () => videos.settled());
  const roj = new RojService(app.db, { gate, garden: deps.garden, pictures: deps.pictures, videos, storage, log: app.log });
  const faces = new RojFaces(app.db, { pictures: deps.pictures, storage, log: app.log });
  const memories = new RojMemories(app.db, { gate, pictures: deps.pictures });

  const reads = [requireAccount, requireSwitchOn('posts')];
  const writes = [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')];
  const perMinute = (max: number) => ({ rateLimit: { max, windowMs: 60_000, per: 'user-or-ip' as const } });

  app.get('/roj', { config: perMinute(60), preHandler: reads }, async (req) => roj.tray(req.user!.id, publicUrl));

  app.get('/roj/of/:id', { schema: { params: idParams }, config: perMinute(120), preHandler: reads }, async (req) =>
    roj.dayOf(req.user!.id, req.params.id, publicUrl),
  );

  app.post('/roj', { schema: { body: newRoj }, config: perMinute(20), preHandler: writes }, async (req, reply) =>
    reply.code(201).send(await roj.create(req.user!.id, req.body, publicUrl)),
  );

  const uploads = [...writes, requireUnrestricted('media')];
  /** A place for a video the caller is about to send. */
  app.post(
    '/roj/videos',
    { schema: { body: z.object({ type: z.enum(ROJ_VIDEO_TYPES), bytes: z.number().int().min(1).max(ROJ_VIDEO_MAX_BYTES) }) }, config: perMinute(20), preHandler: uploads },
    async (req, reply): Promise<RojVideoUpload> => {
      const started = await videos.start(req.user!.id, req.body);
      reply.code(201);
      return started;
    },
  );

  if (!app.hasContentTypeParser(ROJ_VIDEO_TYPES[0])) {
    app.addContentTypeParser([...ROJ_VIDEO_TYPES], { parseAs: 'buffer', bodyLimit: ROJ_VIDEO_MAX_BYTES + 1024 }, (_req, body, done) => done(null, body));
  }
  /** The video itself, when putting it into storage directly did not work. */
  server.put<{ Params: { id: string } }>(
    '/roj/videos/:id',
    { config: { rawBody: true, skipValidation: true, ...perMinute(20) }, preHandler: uploads },
    async (req, reply) => {
      const id = lowerUuid().safeParse(req.params.id);
      if (!id.success) throw new AppError('VIDEO_NOT_FOUND', 404, 'no such video is waiting');
      if (!Buffer.isBuffer(req.body)) return reply.code(415).send({ code: 'INVALID_VIDEO', message: 'send raw video bytes with a video/* content-type' });
      await videos.receive(req.user!.id, id.data, req.body);
      return { ok: true };
    },
  );

  /** How far the reader got in a video, sent once as they leave it. */
  app.post(
    '/roj/:id/watched',
    {
      schema: { params: idParams, body: z.object({ ms: z.number().int().min(0).max((ROJ_VIDEO_MAX_SECONDS + 1) * 1000), ended: z.boolean() }) },
      config: perMinute(120),
      preHandler: reads,
    },
    async (req, reply) => {
      await roj.markWatched(req.user!.id, req.params.id, req.body.ms, req.body.ended);
      return reply.code(204).send();
    },
  );

  /** Letting fewer people in is allowed under any restriction; letting more in is asked about in the service, as sharing is. */
  app.patch('/roj/:id', { schema: { params: idParams, body: z.object({ who: rojWho }) }, config: perMinute(30), preHandler: requireAccount }, async (req) => ({
    who: await roj.setWho(req.user!.id, req.params.id, req.body.who),
  }));

  /** Allowed under any restriction, since it only takes something back. */
  app.delete('/roj/:id', { schema: { params: idParams }, config: perMinute(30), preHandler: requireAccount }, async (req, reply) => {
    await roj.remove(req.user!.id, req.params.id);
    return reply.code(204).send();
  });

  app.post(
    '/roj/seen',
    { schema: { body: z.object({ ids: z.array(lowerUuid()).min(1).max(50) }) }, config: perMinute(120), preHandler: reads },
    async (req, reply) => {
      await roj.markSeen(req.user!.id, req.body.ids);
      return reply.code(204).send();
    },
  );

  /** A reaction counts toward a day's ceiling as a like does, kept apart from likes. A new face with it is asked about as a shared picture is (faces.ts). */
  app.put(
    '/roj/:id/reaction',
    {
      schema: { params: idParams, body: newReaction },
      config: perMinute(60),
      preHandler: [requireAccount, requireBirthMonth, requireParental('posts')],
    },
    async (req) => {
      const spot = rojSpot(req.params.id);
      await faces.check(req.user!.id, spot, req.body);
      if (req.body.emoji) {
        const redis = app.hasDecorator('redis') ? app.redis : undefined;
        await takeDailyOrRefuse(redis, 'likes_per_day', req.user!.id, 'too many reactions today; try again tomorrow', { prefix: 'roj-reactions', log: app.log });
      }
      const put = await faces.react(req.user!.id, spot, req.body, publicUrl);
      if (req.body.emoji) await tellReacted('roj', req.params.id, req.user!.id);
      return put;
    },
  );

  app.get('/roj/faces', { config: perMinute(60), preHandler: reads }, async (req) => ({ faces: await faces.list(req.user!.id, publicUrl) }));

  /** This and the next are allowed under any restriction, since they only take something back. */
  app.delete('/roj/faces/:id', { schema: { params: idParams }, config: perMinute(30), preHandler: requireAccount }, async (req, reply) => {
    await faces.remove(req.user!.id, req.params.id);
    return reply.code(204).send();
  });

  app.delete(
    '/roj/:id/reactions/:userId',
    { schema: { params: z.object({ id: lowerUuid(), userId: lowerUuid() }) }, config: perMinute(60), preHandler: requireAccount },
    async (req, reply) => {
      await faces.takeOffRoj(req.user!.id, req.params.id, req.params.userId);
      return reply.code(204).send();
    },
  );

  app.get('/roj/:id/seen', { schema: { params: idParams }, config: perMinute(60), preHandler: reads }, async (req) => ({
    people: await roj.seenBy(req.user!.id, req.params.id, publicUrl),
  }));

  app.get(
    '/roj/kept',
    { schema: { querystring: z.object({ before: z.string().datetime().optional() }) }, config: perMinute(60), preHandler: reads },
    async (req) => roj.kept(req.user!.id, req.query.before, publicUrl),
  );

  app.get(
    '/users/:id/memories',
    { schema: { params: idParams, querystring: z.object({ holding: lowerUuid().optional() }) }, config: perMinute(60), preHandler: reads },
    async (req) => ({ memories: await memories.list(req.user!.id, req.params.id, publicUrl, req.query.holding) }),
  );

  app.get('/roj/memories/:id', { schema: { params: idParams }, config: perMinute(60), preHandler: reads }, async (req) =>
    memories.open(req.user!.id, req.params.id, publicUrl),
  );

  app.post(
    '/roj/memories',
    { schema: { body: z.object({ title: memoryTitleBody, items: memoryDays.min(1) }) }, config: perMinute(10), preHandler: writes },
    async (req, reply) => reply.code(201).send(await memories.create(req.user!.id, req.body, publicUrl)),
  );

  /** Answers 204 when the last of its days was taken out, which deletes it. */
  app.patch(
    '/roj/memories/:id',
    {
      schema: { params: idParams, body: z.object({ title: memoryTitleBody.optional(), items: memoryDays.optional() }) },
      config: perMinute(20),
      preHandler: writes,
    },
    async (req, reply) => {
      const memory = await memories.update(req.user!.id, req.params.id, req.body, publicUrl);
      return memory ? reply.send(memory) : reply.code(204).send();
    },
  );

  app.delete('/roj/memories/:id', { schema: { params: idParams }, config: perMinute(30), preHandler: requireAccount }, async (req, reply) => {
    await memories.remove(req.user!.id, req.params.id);
    return reply.code(204).send();
  });

  return { roj, memories, videos };
}
