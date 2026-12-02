import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount, requireRoles } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { requireParental } from '../parental/supervision.js';
import type { TournamentService } from './service.js';
import { MAX_CAPACITY, MIN_CAPACITY } from './service.js';

const createBody = z.object({
  name: z.string().min(1).max(80),
  capacity: z.number().int().min(MIN_CAPACITY).max(MAX_CAPACITY),
  startsAt: z.coerce.date(),
  rewardZer: z.number().int().min(0).max(1_000_000).optional(),
});

const idParam = z.object({ id: lowerUuid() });
const matchParam = z.object({ id: lowerUuid(), matchId: lowerUuid() });

/** Tournaments: admin scheduling, player registration and the bracket view. */
export function registerTournamentRoutes(app: FastifyInstance, tournaments: TournamentService): void {
  /** Admin: schedule a tournament. A Zêr prize mints Zêr, so only a superadmin sets one, as only one changes a balance. */
  app.post(
    '/tournaments',
    { schema: { body: createBody }, preHandler: requireRoles('admin') },
    async (req) => {
      const body = req.body as z.infer<typeof createBody>;
      if ((body.rewardZer ?? 0) > 0 && !req.user!.roles.includes('superadmin')) {
        throw new AppError('PRIZE_NEEDS_SUPERADMIN', 403, 'a tournament that pays Zêr is scheduled by a superadmin');
      }
      return tournaments.create(req.user!.id, body);
    },
  );

  /** Anyone signed in: browse tournaments (optionally by status). */
  app.get(
    '/tournaments',
    {
      schema: { querystring: z.object({ status: z.string().max(20).optional() }) },
      preHandler: requireAccount,
    },
    async (req) => ({ tournaments: await tournaments.list((req.query as { status?: string }).status) }),
  );

  /** Live bracket view, as the caller may see it (minors are named to their friends only). */
  app.get(
    '/tournaments/:id',
    { schema: { params: idParam }, preHandler: requireAccount },
    async (req) => tournaments.bracket((req.params as { id: string }).id, req.user!.id),
  );

  /** Register the caller. */
  app.post(
    '/tournaments/:id/register',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: [requireAccount, requireParental('games')] },
    async (req) => {
      await tournaments.register((req.params as { id: string }).id, req.user!.id);
      return { registered: true };
    },
  );

  /** Admin: seed + generate the bracket (fewer than two entrants → cancelled). */
  app.post(
    '/tournaments/:id/start',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireRoles('admin') },
    async (req) => {
      await tournaments.start((req.params as { id: string }).id);
      return tournaments.bracket((req.params as { id: string }).id);
    },
  );

  /** Confirm presence for a ready match (guards the no-show forfeit). */
  app.post(
    '/tournaments/:id/matches/:matchId/check-in',
    { schema: { params: matchParam }, config: { skipValidation: true }, preHandler: requireAccount },
    async (req) => {
      const { id, matchId } = req.params as { id: string; matchId: string };
      await tournaments.checkIn(id, matchId, req.user!.id);
      return { checkedIn: true };
    },
  );

  /** Admin/system: record a match result and advance the bracket. */
  app.post(
    '/tournaments/:id/matches/:matchId/result',
    {
      schema: { params: matchParam, body: z.object({ winnerId: lowerUuid() }) },
      preHandler: requireRoles('admin'),
    },
    async (req) => {
      const { id, matchId } = req.params as { id: string; matchId: string };
      const { winnerId } = req.body as { winnerId: string };
      return tournaments.reportResult(id, matchId, winnerId);
    },
  );
}
