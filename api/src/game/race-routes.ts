import { dailyPlayFor } from '../plus/daily-play.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { ACCENT_MODES, DEFAULT_ACCENT_MODE, TYPING_DIALECTS, type RaceLength } from '@kurda/shared';
import { requireAuth, requireRoles } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import { RaceService, RaceTextService } from './race-service.js';

/**
 * Typing race: a solo time trial over a text from the pool, built in from Hevalo's stories, lessons, proverbs and riddles
 * (race-texts-seed.ts) or written by an admin. Speed is server-authoritative: start records when the text was handed out
 * and finish measures against that, so clients cannot report their own time.
 *
 * Shapes: @kurda/shared `RaceGameView`, `RaceResultView`, `RaceBestView`.
 */

const raceLength = z.coerce.number().int().min(1).max(3);

const startBody = z.object({
  /** 1 short, 3 long; omitted means any */
  length: raceLength.optional(),
  /** the name this had before it was `length`, still sent by older apps */
  difficulty: raceLength.optional(),
  /** the variety of the text; Kurmancî for apps that do not say */
  dialect: z.enum(TYPING_DIALECTS).default('kurmanci'),
  /** what counts as typed right, stored with the race (personal bests are per mode) */
  accentMode: z.enum(ACCENT_MODES).default(DEFAULT_ACCENT_MODE),
});

const bestQuery = z.object({
  accentMode: z.enum(ACCENT_MODES).optional(),
  dialect: z.enum(TYPING_DIALECTS).optional(),
});

const finishBody = z.object({
  /** what the racer typed; capped well above the longest allowed text */
  typed: z.string().max(4000),
});

/**
 * A text as the admin sends it. Saved normalised (race-service `normalizeText`) and answered with `untypeable`, the
 * characters nobody could type. Length is checked again after normalising, which can shorten a text.
 */
const textBody = z.object({
  title: z.string().min(1).max(120),
  body: z.string().min(20).max(2000),
  language: z.enum(['kmr', 'ckb']).default('kmr'),
  difficulty: z.number().int().min(1).max(3),
  active: z.boolean().default(true),
});

export function registerRaceRoutes(
  app: FastifyInstance,
  deps: { milestones?: Pick<MilestoneRecorder, 'recordSoloGame'> } = {},
): void {
  const race = new RaceService(app.db, deps);
  const texts = new RaceTextService(app.db);
  const canEdit = [requireAuth, requireRoles('admin', 'superadmin', 'content_editor')];

  /** Start a race; 503 when the pool has no active text in that variety (and length). */
  // every start is a row kept for the racer's history and best times: a race
  // takes longer than two seconds to type, so thirty a minute is no racer's
  // pace, only a script's (it had only the API's default of a hundred)
  app.post('/race', { schema: { body: startBody }, config: { rateLimit: { max: 30, windowMs: 60_000 } }, preHandler: requireAuth }, async (req, reply) => {
    const { length, difficulty, dialect, accentMode } = req.body as z.infer<typeof startBody>;
    const userId = req.user!.id;
    const start = () => race.start(userId, { length: (length ?? difficulty) as RaceLength | undefined, dialect, accentMode });
    const game = await dailyPlayFor(app).around(userId, 'race', start, (made) => made !== null);
    if (!game) {
      return reply.code(503).send({ code: 'EMPTY_RACE_POOL', message: 'no race texts available yet' });
    }
    return game;
  });

  /** Finish a race and be scored. Rate limited: it writes. */
  app.post(
    '/race/:id/finish',
    {
      schema: { params: z.object({ id: lowerUuid() }), body: finishBody },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAuth,
    },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const { typed } = req.body as z.infer<typeof finishBody>;
      const res = await race.finish(req.user!.id, id, typed);
      if (res.ok) return res.result;
      return res.reason === 'not-found'
        ? reply.code(404).send({ code: 'NOT_FOUND', message: 'no such race' })
        : reply.code(409).send({ code: 'ALREADY_FINISHED', message: 'that race is already over' });
    },
  );

  /** Your best runs and your personal best, each accent mode on its own (optionally one mode or variety). */
  app.get('/race/best', { schema: { querystring: bestQuery }, preHandler: requireAuth }, async (req) =>
    race.best(req.user!.id, req.query as z.infer<typeof bestQuery>),
  );

  // ---- admin: the texts a race draws from --------------------------------

  app.get('/admin/race/texts', { config: { skipValidation: true }, preHandler: canEdit }, async () => ({
    texts: await texts.list(),
  }));

  app.post('/admin/race/texts', { schema: { body: textBody }, preHandler: canEdit }, async (req, reply) =>
    reply.code(201).send(await texts.create(req.body as z.infer<typeof textBody>)),
  );

  app.put(
    '/admin/race/texts/:id',
    { schema: { params: z.object({ id: lowerUuid() }), body: textBody }, preHandler: canEdit },
    async (req) => {
      const { id } = req.params as { id: string };
      const updated = await texts.update(id, req.body as z.infer<typeof textBody>);
      if (!updated) throw new AppError('NOT_FOUND', 404, 'no such text');
      return updated;
    },
  );

  /** Delete an admin's own text; a built-in one is switched off instead (409 `BUILT_IN_TEXT`). */
  app.delete(
    '/admin/race/texts/:id',
    { schema: { params: z.object({ id: lowerUuid() }) }, config: { skipValidation: true }, preHandler: canEdit },
    async (req) => {
      const { id } = req.params as { id: string };
      if (!(await texts.remove(id))) throw new AppError('NOT_FOUND', 404, 'no such text');
      return { ok: true };
    },
  );
}
