import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { verifyAccessToken } from '../auth/tokens.js';
import type { AppConfig } from '../config/env.js';
import { AppError } from './errors.js';

export type AuthFailure = 'invalid_token' | 'account_disabled';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What every signed-in request reads about its account and session: one row, for the hook and the live connection alike. */
export interface SessionRow {
  id: string;
  roles: string[];
  token_version: number;
  deleted_at: Date | null;
  banned_at: Date | null;
  banned_until: Date | null;
  email_verified_at: Date | null;
  birth_month_known: boolean;
  guest: boolean;
  held: boolean;
  supervised: boolean;
  session_live: boolean;
  kind: string;
}

/**
 * The account and session behind a token, or null when there is no such account. Not filtered by deleted_at: a deleted
 * or banned account with a valid token must get 403, not 401.
 *
 * `session_live`: the token's session has not ended. Rotation always leaves one unrevoked refresh token in a family, so
 * a family with none was signed out, revoked, or caught reusing a stolen token, and its access tokens stop now.
 *
 * `birth_month_known`, `guest` and `held` ride along for `requireBirthMonth`, `requireAccount` and the hold
 * (moderation/restrictions.ts), saving each a second read; `supervised` lets the parental guards skip their read for
 * everyone without a live parent link (parental/supervision.ts); `kind` marks a child's profile, which the child gate
 * (family/child-gate.ts) holds to the parts of Hevalo a child may use.
 */
export async function readSession(db: Pick<pg.Pool, 'query'>, userId: string, familyId: string | null): Promise<SessionRow | null> {
  const result = await db.query<SessionRow>(
    `SELECT id, roles, token_version, deleted_at, banned_at, banned_until, email_verified_at, guest, kind,
            birth_year IS NOT NULL AS birth_month_known, held_at IS NOT NULL AS held,
            EXISTS (SELECT 1 FROM parental_links pl WHERE pl.teen_id = users.id AND pl.ended_at IS NULL) AS supervised,
            ($2::uuid IS NULL OR EXISTS (
              SELECT 1 FROM refresh_tokens rt
               WHERE rt.family_id = $2::uuid AND rt.user_id = users.id AND rt.revoked_at IS NULL)) AS session_live
       FROM users WHERE id = $1`,
    [userId, familyId],
  );
  return result.rows[0] ?? null;
}

/** A session id from a token or ticket, kept only when it is a uuid. */
export function sessionFamily(fam: string | null | undefined): string | null {
  return fam && UUID_RE.test(fam) ? fam : null;
}

/**
 * Why this session may not act, or null when it may. `tokenVersion` is the access token's; the live connection has none
 * to offer, and a password change or forced sign-out that bumps the version also ends the session it would stop.
 */
export function sessionRefusal(row: SessionRow | null, tokenVersion?: number): AuthFailure | null {
  // bumped token_version = forced logout; old tokens are just invalid
  if (!row || (tokenVersion !== undefined && row.token_version !== tokenVersion)) return 'invalid_token';
  // A temporary ban lapses by itself once banned_until passes.
  const banActive = row.banned_at && (row.banned_until === null || row.banned_until > new Date());
  if (row.deleted_at || banActive) return 'account_disabled';
  // After the ban check, so a banned account still hears 403: a ban revokes every session, and the client must learn why.
  if (!row.session_live) return 'invalid_token';
  return null;
}

/**
 * Authentication hook, run on every request: no Authorization header is anonymous; a valid bearer token sets
 * req.user = { id, roles }; a bad, expired or version-bumped token sets req.authFailure = 'invalid_token'; a valid
 * token for a banned or deleted account sets 'account_disabled'. Enforcement is in the requireAuth and requireRoles
 * guards, so each route states whether it is public. `read` is `readSession`, or a cache in front of it
 * (auth/session-cache.ts).
 */
export function setupAuth(
  app: FastifyInstance,
  config: AppConfig,
  read: (userId: string, familyId: string | null) => Promise<SessionRow | null> = (userId, familyId) => readSession(app.db, userId, familyId),
): void {
  app.addHook('onRequest', async (req) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return;

    const claims = await verifyAccessToken(config, header.slice('Bearer '.length));
    if (!claims) {
      req.authFailure = 'invalid_token';
      return;
    }

    const user = await read(claims.sub, sessionFamily(claims.fam));
    const refusal = sessionRefusal(user, claims.ver);
    if (refusal || !user) {
      req.authFailure = refusal ?? 'invalid_token';
      return;
    }
    req.user = {
      id: user.id,
      roles: user.roles,
      familyId: claims.fam,
      emailVerified: user.email_verified_at !== null,
      birthMonthKnown: user.birth_month_known,
      guest: user.guest,
      held: user.held,
      supervised: user.supervised,
      child: user.kind === 'child',
    };
  });
}

function reject(req: FastifyRequest, reply: FastifyReply): FastifyReply {
  if (req.authFailure === 'account_disabled') {
    return reply.code(403).send({
      code: 'ACCOUNT_DISABLED',
      message: 'this account is disabled',
      requestId: req.id,
    });
  }
  return reply.code(401).send({
    code: 'UNAUTHORIZED',
    message: 'authentication required',
    requestId: req.id,
  });
}

/** preHandler guard: route requires a logged-in, active user. */
export async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!req.user) {
    await reject(req, reply);
  }
}

/** The one refusal a guest hears from anything social or paid: the app offers to create the account. */
export function guestAccountError(): AppError {
  return new AppError('GUEST_ACCOUNT', 403, 'create your account to do this');
}

/**
 * preHandler guard: signed in, and not a guest. A guest (auth/guest.ts) can learn, practise, keep a streak and earn
 * badges like anyone, and nothing more. Everything social, public-facing or purchasable asks this first, so a guest is
 * told to create the account rather than, say, to answer the birth month question (`requireBirthMonth`, which comes
 * after it). A guard rather than a gate, because guests' learning writes must pass and which routes are social is
 * decided route by route.
 */
export async function requireAccount(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!req.user) {
    await reject(req, reply);
    return;
  }
  if (req.user.guest === true) throw guestAccountError();
}

/**
 * Marks a guard as gating staff-only surface. The admin 2FA gate reads it off the route, because a route that asks
 * for a role is staff surface wherever its URL lives; a URL prefix missed privileged routes outside /admin.
 */
export const PRIVILEGED_GUARD = Symbol.for('kurda.privilegedGuard');

type Guard = (req: FastifyRequest, reply: FastifyReply) => Promise<void>;

/** Stamp a guard as gating staff-only surface. */
export function markPrivileged<T extends Guard>(guard: T): T {
  Object.defineProperty(guard, PRIVILEGED_GUARD, { value: true });
  return guard;
}

/** True if any preHandler on this route was marked with `markPrivileged`. */
export function routeIsPrivileged(preHandler: unknown): boolean {
  const chain = Array.isArray(preHandler) ? preHandler : [preHandler];
  return chain.some(
    (h) => typeof h === 'function' && (h as Record<symbol, unknown>)[PRIVILEGED_GUARD] === true,
  );
}

/** preHandler guard factory: requireAuth + role membership. */
export function requireRoles(...roles: string[]) {
  return markPrivileged(async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.user) {
      await reject(req, reply);
      return;
    }
    if (!roles.some((r) => req.user?.roles.includes(r))) {
      await reply.code(403).send({
        code: 'FORBIDDEN',
        message: 'insufficient permissions',
        requestId: req.id,
      });
    }
  });
}
