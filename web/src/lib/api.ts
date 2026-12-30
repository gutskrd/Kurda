import { BRIEF_OUTAGE_CODE, REGION_UNAVAILABLE, briefOutageWaitMs, isPlainPath } from '@kurda/shared';
import { API_URL } from './config';
import { markRegionClosed } from '../region/closed';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';

/**
 * The site's few questions to the API: who sent a game's invite, what an emailed link is about, a new password, a
 * copyright notice. Nobody signs in on the site, so no request carries a session.
 */

/** Every call answers with a result, so no caller wraps it in a try. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export interface ApiError {
  kind: 'network' | 'rate_limited' | 'client' | 'server';
  /** The server's code for the refusal, such as INVALID_TOKEN. */
  code?: string;
  message: string;
  retryAfterSec?: number;
  status?: number;
  /** The refusal's `details`; check the shape before trusting it. */
  details?: unknown;
}

/** A server that has rested can take this long to answer its first question. */
const TIMEOUT_MS = 30_000;

const UNREACHED = { ok: false, error: { kind: 'network', message: 'network request failed' } } as const satisfies ApiResult<never>;

async function toResult<T>(res: Response): Promise<ApiResult<T>> {
  if (res.ok) return { ok: true, data: res.status === 204 ? (undefined as T) : ((await res.json()) as T) };
  const said = (await res.json().catch(() => ({}))) as { code?: string; message?: string; details?: unknown };
  if (res.status === 451 && said.code === REGION_UNAVAILABLE) markRegionClosed();
  const wait = Number(res.headers.get('retry-after') ?? NaN);
  return {
    ok: false,
    error: {
      kind: res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'server' : 'client',
      code: said.code,
      message: said.message ?? `request failed (${res.status})`,
      status: res.status,
      ...(Number.isFinite(wait) && wait > 0 ? { retryAfterSec: wait } : {}),
      ...(said.details !== undefined ? { details: said.details } : {}),
    },
  };
}

async function send<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<ApiResult<T>> {
  // A path that would reach another endpoint than it names is never sent (shared `isPlainPath`).
  if (!isPlainPath(path)) return { ok: false, error: { kind: 'client', status: 404, code: 'NOT_FOUND', message: 'not found' } };
  const headers = method === 'POST' ? { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() } : undefined;
  try {
    const res = await fetch(`${API_URL}${path}`, { method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
    return await toResult<T>(res);
  } catch {
    return UNREACHED;
  }
}

/** Reads something; asked once more when the server's database was away for a moment. */
export async function read<T>(path: string): Promise<ApiResult<T>> {
  const first = await send<T>('GET', path);
  if (first.ok || first.error.code !== BRIEF_OUTAGE_CODE) return first;
  await new Promise((resolve) => setTimeout(resolve, briefOutageWaitMs()));
  return send<T>('GET', path);
}

export function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return send<T>('POST', path, body);
}

/** Refusals with a sentence of their own. */
const CODE_COPY: Record<string, MessageKey> = {
  INVALID_TOKEN: 'error.code.invalidLink',
  PASSWORD_BREACHED: 'error.code.passwordBreached',
  CAPTCHA_REQUIRED: 'auth.challenge.failed',
};

/** What a new password lacks, by `WEAK_PASSWORD`'s `details.reason` (api/src/auth/password-policy.ts); the numbers are the policy's. */
const PASSWORD_REASON: Record<string, [MessageKey, Record<string, number>?]> = {
  'too-short': ['error.code.passwordTooShort', { count: 8 }],
  'too-long': ['error.code.passwordTooLong', { count: 128 }],
  'needs-letter': ['error.code.passwordNeedsLetter'],
  'needs-number': ['error.code.passwordNeedsNumber'],
};

/** A refusal in the reader's words. */
export function describeError(error: ApiError, t: Translate): string {
  if (error.kind === 'rate_limited') {
    const wait = Math.ceil(error.retryAfterSec ?? 0);
    if (wait <= 0) return t('error.tooMany');
    return wait >= 90 ? t('error.tooManyRetryInMin', { minutes: Math.ceil(wait / 60) }) : t('error.tooManyRetryIn', { seconds: wait });
  }
  if (error.code === 'WEAK_PASSWORD') {
    const [key, vars] = PASSWORD_REASON[(error.details as { reason?: string } | undefined)?.reason ?? ''] ?? ['auth.passwordHint' as const];
    return t(key, vars);
  }
  const own = error.code ? CODE_COPY[error.code] : undefined;
  if (own) return t(own);
  if (error.kind === 'network') return t('error.offline');
  return t(error.kind === 'server' ? 'error.server' : 'error.generic');
}
