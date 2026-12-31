import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type pg from 'pg';
import { MAX_SESSIONS } from '@kurda/shared';
import type { AppConfig } from '../config/env.js';
import { knownHash } from './known-devices.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
/**
 * How long somebody stays signed in after their last use. It has no other end: a guest has no way back in, a child needs
 * a parent for one, and nobody who learns every day should be asked for a password in the middle of it. What guards a
 * session instead is its device, the rotation (AuthService.refresh) and Settings → Devices, where it can be ended.
 */
export const REFRESH_TOKEN_TTL_DAYS = 180;
/** A rotated token is kept this long, so presenting it again is still caught as reuse, and not for its whole life. */
export const ROTATED_KEPT_DAYS = 30;
/**
 * Session lifetime after last use when "Remember me" was off: the browser forgets it when the window closes, so the
 * server need not keep it for longer.
 */
export const UNREMEMBERED_TTL_DAYS = 1;
/**
 * The admin console's sessions end this many hours after their sign-in however often they refresh, so a stolen console
 * session is worth one working day at most.
 */
export const CONSOLE_SESSION_MAX_HOURS = 12;
/** Tolerated clock skew when validating access tokens. */
export const CLOCK_SKEW_SECONDS = 60;

export interface AccessTokenClaims {
  sub: string;
  /** users.token_version — bumping it force-logs-out issued tokens. */
  ver: number;
  /** refresh_tokens.family_id this access token belongs to. */
  fam?: string;
}

function secretKey(config: AppConfig): Uint8Array {
  return new TextEncoder().encode(config.JWT_SECRET);
}

export async function issueAccessToken(
  config: AppConfig,
  claims: AccessTokenClaims,
): Promise<string> {
  return new SignJWT({ ver: claims.ver, ...(claims.fam ? { fam: claims.fam } : {}) })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setIssuer('kurda-api')
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secretKey(config));
}

export async function verifyAccessToken(
  config: AppConfig,
  token: string,
): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(config), {
      issuer: 'kurda-api',
      clockTolerance: CLOCK_SKEW_SECONDS,
      // Name the algorithm rather than trusting the token header. jose already refuses HMAC tokens against non-HMAC
      // keys, but letting the attacker pick the algorithm is how algorithm confusion starts.
      algorithms: ['HS256'],
    });
    if (!payload.sub || typeof payload.ver !== 'number') return null;
    return {
      sub: payload.sub,
      ver: payload.ver,
      ...(typeof payload.fam === 'string' ? { fam: payload.fam } : {}),
    };
  } catch {
    return null;
  }
}

export function hashRefreshToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  accessExpiresInSeconds: number;
  /** refresh_tokens.id of the newly issued token (rotation bookkeeping). */
  refreshTokenId: string;
  familyId: string;
  /** the key the session is bound to (session-key.ts), or null */
  keyThumbprint: string | null;
}

/** Where a session was opened, and how: what a sign-in says, and a rotation carries along. */
export interface SessionOptions {
  /** continue this rotation chain rather than start a new session */
  familyId?: string;
  /** what the devices list calls it ("Chrome on Windows") */
  deviceName?: string;
  /** the app's `X-Device-Id`, stored as the account's keyed hash of it */
  deviceId?: string | null;
  /** the hash itself, as a rotation carries it (wins over `deviceId`) */
  deviceHash?: string | null;
  /** the sign-in asked not to be remembered: UNREMEMBERED_TTL_DAYS, not REFRESH_TOKEN_TTL_DAYS */
  shortLived?: boolean;
  sessionStartedAt?: Date;
  /** a child's session on the parent's phone: the parent the family PIN gives it back to (family/sessions.ts), kept by every rotation */
  returnTo?: string | null;
  /** opened by the admin console's own sign-in; only such a session can use the console (admin/admin-gate.ts) */
  console?: boolean;
  /** the key every request of this session must be signed with (session-key.ts); a rotation carries it */
  keyThumbprint?: string | null;
}

/** When a session that began at `startedAt` ends at the latest, whatever its refreshes: only the console's have such an end. */
export function sessionEndsAt(startedAt: Date, console: boolean): number {
  return console ? startedAt.getTime() + CONSOLE_SESSION_MAX_HOURS * 3_600_000 : Infinity;
}

/**
 * Keep an account to its newest MAX_SESSIONS live sessions, ending older ones (by last use) as sign-out does. A new
 * sign-in is never refused for the limit, which would lock someone out from a new phone; the least recently used
 * session gives way.
 *
 * One statement, run after the new session is inserted, so it works on the pool or in a transaction. Concurrent
 * sign-ins each end only sessions older than the newest they see, so the result never exceeds the limit and always
 * keeps the newest. Rows are locked in id order first to avoid deadlocks between concurrent runs.
 */
export async function endOldestSessions(executor: Pick<pg.Pool, 'query'>, userId: string): Promise<number> {
  const ended = await executor.query(
    `WITH doomed AS MATERIALIZED (
       SELECT id FROM refresh_tokens
        WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC, id DESC OFFSET $2
     ), locked AS MATERIALIZED (
       SELECT id FROM refresh_tokens WHERE id IN (SELECT id FROM doomed) ORDER BY id FOR UPDATE
     )
     UPDATE refresh_tokens SET revoked_at = now() WHERE id IN (SELECT id FROM locked) AND revoked_at IS NULL`,
    [userId, MAX_SESSIONS],
  );
  return ended.rowCount ?? 0;
}

/**
 * End every session of an account: refresh tokens are revoked, and the bumped `token_version` refuses every access
 * token already issued on its next request. Two writes, so callers run it on a transaction's client.
 */
export async function endAllSessions(executor: Pick<pg.Pool, 'query'>, userId: string): Promise<number> {
  await executor.query(`UPDATE users SET token_version = token_version + 1 WHERE id = $1`, [userId]);
  const res = await executor.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [userId]);
  return res.rowCount ?? 0;
}

/** The device a session is listed under for one account (`knownHash`, as known_devices keeps it). */
export function sessionDeviceHash(config: AppConfig, userId: string, deviceId: string): string {
  return knownHash(config.JWT_SECRET, userId, 'device', deviceId);
}

/**
 * Creates a refresh token (returned raw once, stored hashed) and an
 * access token. familyId starts a new rotation chain unless continuing
 * an existing one.
 */
export async function issueTokenPair(
  config: AppConfig,
  executor: Pick<pg.Pool, 'query'>,
  user: { id: string; token_version?: number },
  opts: SessionOptions = {},
): Promise<IssuedTokens> {
  const raw = randomBytes(32).toString('base64url');
  const familyId = opts.familyId ?? randomUUID();
  // a rotation carries its session's start along; a sign-in starts one
  const startedAt = opts.sessionStartedAt ?? new Date();
  const day = 24 * 3_600_000;
  const shortLived = opts.shortLived === true;
  const lifetimeDays = shortLived ? UNREMEMBERED_TTL_DAYS : REFRESH_TOKEN_TTL_DAYS;
  const isConsole = opts.console === true;
  const expiresAt = new Date(Math.min(Date.now() + lifetimeDays * day, sessionEndsAt(startedAt, isConsole)));
  const keyThumbprint = opts.keyThumbprint ?? null;
  const deviceHash = opts.deviceHash ?? (opts.deviceId ? sessionDeviceHash(config, user.id, opts.deviceId) : null);
  const inserted = await executor.query<{ id: string }>(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, device_name, expires_at, session_started_at, device_hash, short_lived, return_to, console, key_thumbprint)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [user.id, hashRefreshToken(raw), familyId, opts.deviceName ?? null, expiresAt, startedAt, deviceHash, shortLived, opts.returnTo ?? null, isConsole, keyThumbprint],
  );
  // a sign-in (a new family; a rotation only carries one on) past MAX_SESSIONS ends the oldest
  if (!opts.familyId) await endOldestSessions(executor, user.id);
  const accessToken = await issueAccessToken(config, {
    sub: user.id,
    // MUST mirror users.token_version or the auth guard rejects the
    // fresh token right after any forced-logout bump (password reset)
    ver: user.token_version ?? 0,
    fam: familyId,
  });
  return {
    accessToken,
    refreshToken: raw,
    accessExpiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
    refreshTokenId: (inserted.rows[0] as { id: string }).id,
    familyId,
    keyThumbprint,
  };
}
