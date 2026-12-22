import { createHash } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { calculateJwkThumbprint, EmbeddedJWK, jwtVerify, type JWK } from 'jose';
import { AppError } from '../plugins/errors.js';

/**
 * Console sessions bound to a key (RFC 9449, DPoP). The console makes a key pair its own pages can sign with but not
 * read out, and proves it holds it at sign-in; from then on the session's tokens work only beside a fresh proof signed
 * by that key. A token copied out of the browser, from a log or over a network is then worth nothing elsewhere.
 *
 * A proof names one method and path, the access token it goes with and the moment it was made, and is taken once. The
 * host in it is not compared: the key belongs to the console's origin, so no other site can sign with it.
 */

/** How far a proof's moment may be from the server's clock, either way. */
export const PROOF_WINDOW_SECONDS = 60;

/** `stale` and `used` are answered with the server's time and a retry; the others mean the key is not there. */
export type ProofProblem = 'missing' | 'invalid' | 'stale' | 'used';

export type ProofResult = { ok: true; thumbprint: string; id: string } | { ok: false; problem: ProofProblem };

export interface ProofFor {
  method: string;
  /** the request's path, with or without its query */
  path: string;
  /** the access token the proof must name; a sign-in and a refresh have none */
  accessToken?: string;
  /** the server's time in seconds; null leaves the proof's moment unchecked, for a sign-in from a device whose clock is wrong */
  now?: number | null;
}

const bareId = (value: unknown): value is string => typeof value === 'string' && value.length >= 16 && value.length <= 100;

/** Checks a proof's signature and what it was made for, and names the key that signed it. */
export async function readProof(proof: unknown, expected: ProofFor): Promise<ProofResult> {
  if (proof === undefined || proof === '') return { ok: false, problem: 'missing' };
  const invalid = { ok: false, problem: 'invalid' } as const;
  if (typeof proof !== 'string' || proof.length > 2_000) return invalid;
  let jwk: JWK;
  let claims: Record<string, unknown>;
  try {
    const { payload, protectedHeader } = await jwtVerify(proof, EmbeddedJWK, { typ: 'dpop+jwt', algorithms: ['ES256'] });
    jwk = protectedHeader.jwk as JWK;
    claims = payload;
  } catch {
    return invalid;
  }
  if (!bareId(claims.jti) || claims.htm !== expected.method || typeof claims.htu !== 'string' || typeof claims.iat !== 'number') return invalid;
  if (!URL.canParse(claims.htu) || new URL(claims.htu).pathname !== expected.path.split('?')[0]) return invalid;
  if (expected.accessToken !== undefined && claims.ath !== createHash('sha256').update(expected.accessToken).digest('base64url')) return invalid;
  const now = expected.now === undefined ? Date.now() / 1000 : expected.now;
  if (now !== null && Math.abs(now - claims.iat) > PROOF_WINDOW_SECONDS) return { ok: false, problem: 'stale' };
  return { ok: true, thumbprint: await calculateJwkThumbprint(jwk, 'sha256'), id: claims.jti };
}

/** The part of Redis the once-only rule needs. */
export interface ProofStore {
  set(key: string, value: string, ex: 'EX', seconds: number, nx: 'NX'): Promise<unknown>;
}

/**
 * Why this request does not prove the session's key, or null when it does. Without Redis a proof could be sent twice
 * within its minute, for the same method, path and token, rather than every console request being refused.
 */
export async function keyProblem(
  req: Pick<FastifyRequest, 'method' | 'url' | 'headers' | 'log'>,
  thumbprint: string,
  accessToken: string,
  store: ProofStore | null,
): Promise<ProofProblem | null> {
  const proof = await readProof(req.headers.dpop, { method: req.method, path: req.url, accessToken });
  if (!proof.ok) return proof.problem;
  if (proof.thumbprint !== thumbprint) return 'invalid';
  if (!store) return null;
  const id = createHash('sha256').update(`${thumbprint}.${proof.id}`).digest('base64url');
  try {
    const first = await store.set(`session-proof:${id}`, '1', 'EX', PROOF_WINDOW_SECONDS * 2 + 5, 'NX');
    return first === null ? 'used' : null;
  } catch (err) {
    req.log.warn({ err }, 'could not note a session proof as used');
    return null;
  }
}

export const PROOF_REQUIRED_MESSAGE = 'this session answers only to the browser it was opened in';

/** What a refused proof is answered with: the server's time, so a browser whose clock is wrong can sign for it. */
export function proofRefusal(): { code: string; message: string; details: { now: number } } {
  return { code: 'SESSION_PROOF_REQUIRED', message: PROOF_REQUIRED_MESSAGE, details: { now: Math.floor(Date.now() / 1000) } };
}

/** The key that signed a refresh's proof, or null when it carried none; a proof that does not hold is refused. */
export async function refreshKey(req: Pick<FastifyRequest, 'method' | 'url' | 'headers'>): Promise<string | null> {
  const proof = await readProof(req.headers.dpop, { method: req.method, path: req.url });
  if (proof.ok) return proof.thumbprint;
  if (proof.problem === 'missing') return null;
  const { code, message, details } = proofRefusal();
  throw new AppError(code, 401, message, details);
}
