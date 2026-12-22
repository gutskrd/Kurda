/**
 * The owner's Team page (team.ts): the staff list, one person, and the two changes made there. Only the owner holds
 * team.manage; each change also asks for a fresh proof of the second factor and a reason, and lands in the security
 * log, so a stolen session alone cannot hand out access.
 */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { permissionChangeProblem, PERMISSION_KEYS, PERMISSION_VOICES_MAX, TEAM_ROLES } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { VOICE_ID } from '../recording/script.js';
import { normalizeReason } from './moderation.js';
import { requirePermission } from './permissions.js';
import { requireStepUp } from './routes.js';
import type { TeamRefusal, TeamService } from './team.js';
import type { AdminTotpService } from './totp-service.js';

const idParam = z.object({ id: lowerUuid() });
const rolesBody = z.object({ roles: z.array(z.enum(TEAM_ROLES)).max(TEAM_ROLES.length), reason: z.string() });
const changesBody = z.object({
  changes: z
    .array(
      z.object({
        permission: z.string().max(60),
        effect: z.enum(['allow', 'deny', 'inherit']),
        voices: z.array(z.string().regex(VOICE_ID)).max(PERMISSION_VOICES_MAX).nullable().optional(),
        expiresAt: z.string().max(40).nullable().optional(),
      }),
    )
    .min(1)
    .max(PERMISSION_KEYS.length),
  reason: z.string(),
});

const REFUSALS: Record<TeamRefusal, [number, string]> = {
  NOT_FOUND: [404, 'no such user'],
  SELF: [409, 'your own access is changed by nobody, yourself included'],
  OWNER: [409, 'the owner’s access is fixed'],
  NOT_STAFF: [409, 'give this account a team role first'],
  USER_BANNED: [409, 'a banned account cannot be given a staff role'],
  EMAIL_UNVERIFIED: [409, 'the account has not confirmed its email address yet'],
};

function refuse(reply: FastifyReply, code: TeamRefusal) {
  const [status, message] = REFUSALS[code];
  return reply.code(status).send({ code, message });
}

export function registerTeamRoutes(server: FastifyInstance, team: TeamService, totp: AdminTotpService): void {
  const app = zodRoutes(server);
  const canSee = [requireAuth, requirePermission('team.manage')];
  const canChange = [...canSee, requireStepUp(totp)];

  app.get('/admin/team', { config: { skipValidation: true }, preHandler: canSee }, async () => ({ members: await team.list() }));

  app.get('/admin/team/:id', { schema: { params: idParam }, config: { skipValidation: true }, preHandler: canSee }, async (req, reply) => {
    const person = await team.person(req.params.id);
    return person ?? refuse(reply, 'NOT_FOUND');
  });

  app.put('/admin/team/:id/roles', { schema: { params: idParam, body: rolesBody }, preHandler: canChange }, async (req, reply) => {
    const reason = normalizeReason(req.body.reason);
    if (!reason) return reply.code(400).send({ code: 'REASON_REQUIRED', message: 'a reason is required' });
    const res = await team.setRoles(req.user!.id, req.params.id, req.body.roles, reason);
    if (!res.ok) return refuse(reply, res.code);
    for (const [kind, roles] of [['access.role_granted', res.added], ['access.role_revoked', res.removed]] as const) {
      if (roles.length > 0) await app.securityLog.record(kind, { userId: req.params.id, staff: true, details: { roles, by: 'the owner' } });
    }
    return { roles: res.roles, person: await team.person(req.params.id) };
  });

  app.put('/admin/team/:id/permissions', { schema: { params: idParam, body: changesBody }, preHandler: canChange }, async (req, reply) => {
    const reason = normalizeReason(req.body.reason);
    if (!reason) return reply.code(400).send({ code: 'REASON_REQUIRED', message: 'a reason is required' });
    const problem = permissionChangeProblem(req.body.changes);
    if (problem) return reply.code(400).send({ ...problem, message: 'that change cannot be made' });
    const res = await team.applyChanges(req.user!.id, req.params.id, req.body.changes, reason);
    if (!res.ok) return refuse(reply, res.code);
    await app.securityLog.record('access.permission_changed', {
      userId: req.params.id,
      staff: true,
      details: { gained: res.gained, lost: res.lost, changes: req.body.changes.map((c) => `${c.permission}:${c.effect}`) },
    });
    return { gained: res.gained, lost: res.lost, person: await team.person(req.params.id) };
  });
}
