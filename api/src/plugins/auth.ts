import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { ruleCountry, ruleSubdivision, socialRuleFor, type SocialRuleState } from '@kurda/shared';
import { keyProblem, proofRefusal } from '../auth/session-key.js';
import { verifyAccessToken } from '../auth/tokens.js';
import type { AppConfig } from '../config/env.js';
import { askOften } from '../db/often.js';
import { edgeCountry, edgeRegion } from './client-ip.js';
import { AppError } from './errors.js';

export type AuthFailure = 'invalid_token' | 'account_disabled' | 'proof_required';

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
  birth_year: number | null;
  birth_month: number | null;
  /** the country the account was last used from (users.seen_country), which the country rules are read against */
  seen_country: string | null;
  /** the state within it, kept only where a country rule names one (users.seen_subdivision) */
  seen_subdivision: string | null;
  guest: boolean;
  held: boolean;
  supervised: boolean;
  session_live: boolean;
  /** the key this session's requests must be signed with (auth/session-key.ts); null for a session bound to none */
  session_key: string | null;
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
 * (family/child-gate.ts) holds to the parts of Hevalo a child may use; the birth month, `seen_country` and
 * `seen_subdivision` decide the country rule (shared/src/country-rules.ts).
 */
export async function readSession(db: Pick<pg.Pool, 'query'>, userId: string, familyId: string | null): Promise<SessionRow | null> {
  const result = await askOften<SessionRow>(
    db,
    `SELECT users.id, roles, token_version, deleted_at, banned_at, banned_until, email_verified_at, guest, kind,
            birth_year IS NOT NULL AS birth_month_known, birth_year, birth_month, seen_country, seen_subdivision,
            held_at IS NOT NULL AS held,
            EXISTS (SELECT 1 FROM parental_links pl WHERE pl.teen_id = users.id AND pl.ended_at IS NULL) AS supervised,
            ($2::uuid IS NULL OR session.id IS NOT NULL) AS session_live, session.key_thumbprint AS session_key
       FROM users
       LEFT JOIN LATERAL (
         SELECT rt.id, rt.key_thumbprint FROM refresh_tokens rt
          WHERE rt.family_id = $2::uuid AND rt.user_id = users.id AND rt.revoked_at IS NULL
          LIMIT 1) session ON true
      WHERE users.id = $1`,
    [userId, familyId],
  );
  return result.rows[0] ?? null;
}

/**
 * The country rule that holds for this account now, or null: none for a child's profile, which the child gate already
 * holds to learning, nor for a guest, who has nothing social to close.
 */
export function sessionRule(
  row: Pick<SessionRow, 'birth_year' | 'birth_month' | 'seen_country' | 'seen_subdivision' | 'supervised' | 'kind' | 'guest'>,
  now: Date = new Date(),
): SocialRuleState | null {
  if (row.kind === 'child' || row.guest) return null;
  const birth = row.birth_year !== null && row.birth_month !== null ? { year: row.birth_year, month: row.birth_month } : null;
  return socialRuleFor(row.seen_country, birth, row.supervised, now, row.seen_subdivision);
}

/**
 * Keeps `users.seen_country` the country this request came from, as the edge stamped it, when that has changed; the
 * write is rare, and done before the request goes on so every query in it reads the same country. A request with no
 * stamp (a developer's machine, a direct call) leaves the last one in place. The state goes with it: the one the edge
 * names where it names one, else the one kept for the same country (the apps report it, users/place.ts), else none.
 */
async function notePlace(db: Pick<pg.Pool, 'query'>, req: FastifyRequest, row: SessionRow): Promise<void> {
  const here = ruleCountry(edgeCountry(req));
  if (!here) return;
  const region = edgeRegion(req);
  const state = region !== null ? ruleSubdivision(here, region) : here === row.seen_country ? row.seen_subdivision : null;
  if (here === row.seen_country && state === row.seen_subdivision) return;
  await db.query(
    `UPDATE users SET seen_country = $2, seen_subdivision = $3
      WHERE id = $1 AND (seen_country IS DISTINCT FROM $2 OR seen_subdivision IS DISTINCT FROM $3)`,
    [row.id, here, state],
  );
  row.seen_country = here;
  row.seen_subdivision = state;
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
 * token for a banned or deleted account sets 'account_disabled'; a token of a session bound to a key, without a proof
 * that the key is there, sets 'proof_required'. Enforcement is in the requireAuth and requireRoles guards, so each route
 * states whether it is public. `read` is `readSession`, or a cache in front of it (auth/session-cache.ts).
 */
export function setupAuth(
  app: FastifyInstance,
  config: AppConfig,
  read: (userId: string, familyId: string | null) => Promise<SessionRow | null> = (userId, familyId) => readSession(app.db, userId, familyId),
): void {
  app.addHook('onRequest', async (req) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return;

    const token = header.slice('Bearer '.length);
    const claims = await verifyAccessToken(config, token);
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
    const problem = user.session_key === null ? null : await keyProblem(req, user.session_key, token, app.redis ?? null);
    if (problem) {
      req.authFailure = 'proof_required';
      // a wrong clock or a request the browser sent twice is no theft; a token without its key is
      if (problem === 'missing' || problem === 'invalid') {
        void app.securityLog?.record('session.without_key', { userId: user.id, details: { proof: problem } });
      }
      return;
    }
    await notePlace(app.db, req, user);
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
      country: user.seen_country,
      here: sessionRule(user),
    };
  });
}

/** The refusal for a request with no usable session: 401, or 403 for a disabled account. */
export function reject(req: FastifyRequest, reply: FastifyReply): FastifyReply {
  if (req.authFailure === 'account_disabled') {
    return reply.code(403).send({
      code: 'ACCOUNT_DISABLED',
      message: 'this account is disabled',
      requestId: req.id,
    });
  }
  if (req.authFailure === 'proof_required') return reply.code(401).send({ ...proofRefusal(), requestId: req.id });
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
