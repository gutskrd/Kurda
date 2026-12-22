import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import type { EventService } from './service.js';
import { requirePermission } from '../admin/permissions.js';

/** The same JSON whatever order its keys were written in. */
function sameJson(a: unknown, b: unknown): boolean {
  const canon = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(canon)
      : v && typeof v === 'object'
        ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])]))
        : v;
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b));
}

const keyParam = z.object({ key: z.string().min(1).max(64) });

const upsertBody = z
  .object({
    key: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-z0-9][a-z0-9_-]*$/, 'key must be lower kebab/snake case'),
    name: z.string().min(1).max(120),
    type: z.string().min(1).max(40),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    priority: z.number().int().min(0).max(1000).optional(),
    theme: z.string().max(64).nullable().optional(),
    quests: z.array(z.unknown()).max(50).optional(),
    rewards: z.record(z.string(), z.unknown()).optional(),
    enabled: z.boolean().optional(),
  })
  .refine((b) => Date.parse(b.endsAt) > Date.parse(b.startsAt), {
    message: 'endsAt must be after startsAt',
    path: ['endsAt'],
  });

/** Config-driven events: the public active list and admin editing. */
export function registerEventRoutes(server: FastifyInstance, events: EventService): void {
  const app = zodRoutes(server);
  /**
   * Events live now, highest priority first, and `nextChangeAt`, when that can next change (or null), so a phone
   * can ask again then rather than on a timer. Cached until that boundary.
   */
  app.get('/events/active', { preHandler: requireAuth }, async () => events.active());

  /** Admin: every definition regardless of window/enabled. */
  app.get(
    '/admin/events',
    { config: { skipValidation: true }, preHandler: requirePermission('events.manage') },
    async () => ({ events: await events.list() }),
  );

  /**
   * Admin: create or replace a definition by key. Quests and rewards left out keep what is stored, because the
   * panel's form does not send them. Rewards never change here: granting currency needs a second admin's sign-off
   * (POST /admin/config/changes), and this route must not be a way around it.
   */
  app.post(
    '/admin/events',
    { schema: { body: upsertBody }, preHandler: requirePermission('events.manage') },
    async (req, reply) => {
      const body = req.body;
      const current = await events.byKey(body.key);
      const rewards = body.rewards ?? current?.rewards ?? {};
      if (!sameJson(rewards, current?.rewards ?? {})) {
        throw new AppError(
          'REWARDS_NEED_APPROVAL',
          409,
          'rewards change through Approvals, where a second admin signs off on anything that grants currency',
        );
      }
      const event = await events.upsert({ ...body, rewards, quests: body.quests ?? current?.quests ?? [] });
      return reply.code(201).send({ event });
    },
  );

  /** Admin kill switch: pull or restore an event without editing its window. */
  app.post(
    '/admin/events/:key/enabled',
    { schema: { params: keyParam, body: z.object({ enabled: z.boolean() }) }, preHandler: requirePermission('events.manage') },
    async (req, reply) => {
      const { key } = req.params;
      const found = await events.setEnabled(key, req.body.enabled);
      // the envelope every other route answers with, so the panel can read it
      if (!found) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such event', requestId: req.id });
      return { ok: true };
    },
  );
}
