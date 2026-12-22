/**
 * Staff permissions on the server (shared staff-permissions.ts): what a request's account may do, read once per
 * request, and the guard every staff route asks. Roles come from the session, re-read from the database on every
 * request; the owner's per-person changes come from `staff_permissions`, read only for staff and only when asked, so a
 * change or a lapse takes effect on the very next request.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import {
  isPermission,
  isPrivileged,
  OWNER_ROLE,
  scopeVoices,
  staffAccess,
  type Permission,
  type PermissionChange,
  type StaffAccess,
  type VoicePermission,
} from '@kurda/shared';
import { markPrivileged, reject } from '../plugins/auth.js';
import { voicesOf } from '../recording/links.js';

type Executor = Pick<pg.PoolClient, 'query'>;

interface ChangeRow {
  permission: string;
  effect: 'allow' | 'deny';
  voices: string[] | null;
  expires_at: Date | null;
}

/** One account's changes that still apply, permissions no longer in the catalogue left out. */
export async function permissionChanges(db: Executor, userId: string): Promise<PermissionChange[]> {
  const { rows } = await db.query<ChangeRow>(
    `SELECT permission, effect, voices, expires_at FROM staff_permissions
      WHERE user_id = $1 AND (expires_at IS NULL OR expires_at > now())`,
    [userId],
  );
  return rows.flatMap((r) =>
    isPermission(r.permission) ? [{ permission: r.permission, effect: r.effect, voices: r.voices, expiresAt: r.expires_at?.toISOString() ?? null }] : [],
  );
}

/** What an account with these roles may do; the owner and non-staff need no read. */
export async function accessOf(db: Executor, userId: string, roles: readonly string[]): Promise<StaffAccess> {
  if (roles.includes(OWNER_ROLE) || !isPrivileged(roles)) return staffAccess(roles, []);
  return staffAccess(roles, await permissionChanges(db, userId));
}

const NOBODY: StaffAccess = { owner: false, permissions: [], voices: {} };
const perRequest = new WeakMap<FastifyRequest, Promise<StaffAccess>>();

/** This request's access, read at most once however many guards and handlers ask. */
export function requestAccess(req: FastifyRequest): Promise<StaffAccess> {
  let access = perRequest.get(req);
  if (!access) {
    access = req.user ? accessOf(req.server.db, req.user.id, req.user.roles) : Promise.resolve(NOBODY);
    perRequest.set(req, access);
  }
  return access;
}

/** Whether this request's account holds `permission`. */
export async function holds(req: FastifyRequest, permission: Permission): Promise<boolean> {
  return (await requestAccess(req)).permissions.includes(permission);
}

/**
 * Guard: the signed-in account holds `permission`. Marked privileged, so the console's gate also asks for the second
 * factor on the route. A signed-out caller gets 401 and anyone else without it 403, never a hint of what was missing.
 */
export function requirePermission(permission: Permission) {
  return markPrivileged(async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.user) {
      await reject(req, reply);
      return;
    }
    if (!(await holds(req, permission))) {
      await reply.code(403).send({ code: 'FORBIDDEN', message: 'insufficient permissions', requestId: req.id });
    }
  });
}

/** Guard: the signed-in account holds at least one of `permissions`, for pages that serve several kinds of work. */
export function requireOneOf(...permissions: Permission[]) {
  return markPrivileged(async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.user) {
      await reject(req, reply);
      return;
    }
    const held = (await requestAccess(req)).permissions;
    if (!permissions.some((p) => held.includes(p))) {
      await reply.code(403).send({ code: 'FORBIDDEN', message: 'insufficient permissions', requestId: req.id });
    }
  });
}

/**
 * The voices this request may act on under a recording permission: null for every voice, else their ids (none when it
 * does not hold the permission). A scope of the person's own voices reads the voices linked to their account.
 */
export async function voicesFor(req: FastifyRequest, permission: VoicePermission): Promise<readonly string[] | null> {
  const scope = (await requestAccess(req)).voices[permission];
  if (scope !== 'own' || !req.user) return scopeVoices(scope, []);
  return scopeVoices(scope, await voicesOf(req.server.db, req.user.id));
}
