import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LOGO_MOODS, isYearDay } from '@kurda/shared';
import { requirePermission } from '../admin/permissions.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { logoDaysOf, type LogoDaysChange } from './service.js';

const mood = z.enum(LOGO_MOODS);
const yearDay = z.string().refine(isYearDay).nullable();

/** The console's page of Hevalo's logo on its own days (service.ts). Everyone else hears of the days in `GET /me`. */
export function registerLogoDaysRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  const days = logoDaysOf(server.db);
  const preHandler = requirePermission('logo.manage');
  const answer = (res: LogoDaysChange) => (res.ok ? { status: 200, body: res.state } : { status: 422, body: { code: 'INVALID_LOGO_DAYS', message: res.message } });

  app.get('/admin/logo-days', { config: { skipValidation: true }, preHandler }, async (req) => days.state(req.user!.id));

  app.put(
    '/admin/logo-days/:key',
    { schema: { params: z.object({ key: mood }), body: z.object({ starts: yearDay, ends: yearDay, active: z.boolean() }) }, preHandler },
    async (req, reply) => {
      const res = answer(await days.setDays(req.user!.id, req.params.key, req.body));
      return reply.code(res.status).send(res.body);
    },
  );

  app.put('/admin/logo-days/shown', { schema: { body: z.object({ mood: mood.nullable(), until: z.iso.date().nullable() }) }, preHandler }, async (req, reply) => {
    const res = answer(await days.show(req.user!.id, req.body.mood, req.body.until));
    return reply.code(res.status).send(res.body);
  });

  app.put('/admin/logo-days/tried', { schema: { body: z.object({ mood: mood.nullable() }) }, preHandler }, async (req, reply) => {
    const res = answer(await days.tryOut(req.user!.id, req.body.mood));
    return reply.code(res.status).send(res.body);
  });
}
