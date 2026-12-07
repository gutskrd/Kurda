/**
 * Phone builds from before the golden bird (shared `LETTER_BIRD_GOLD_SINCE`) stop drawing at a bird they do not know, so
 * what the letters routes send them carries a bird they do know in its place.
 */
import type { FastifyRequest } from 'fastify';
import { APP_VERSION_HEADER, LETTER_BIRD_GOLD, LETTER_BIRD_GOLD_SINCE, compareAppVersions, isLetterBird, letterBirdOf, parseAppVersionHeader } from '@kurda/shared';

// Builds from before the version header fetch with the phone's own networking, which names itself in the user agent.
const NATIVE_AGENT = /^okhttp\/|\bCFNetwork\//;

/** Whether the app asking can draw the golden bird: the web always can, a phone build from its version on. */
export function drawsGoldenBird(req: Pick<FastifyRequest, 'headers'>): boolean {
  const app = parseAppVersionHeader(req.headers[APP_VERSION_HEADER]);
  if (app) return compareAppVersions(app.version, LETTER_BIRD_GOLD_SINCE) >= 0;
  const agent = req.headers['user-agent'];
  return !(typeof agent === 'string' && NATIVE_AGENT.test(agent));
}

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/**
 * `value` with every golden bird swapped: a person's for the bird their id gives, and any other for `own`, the reader's
 * bird under the golden one. The sky has no ids, so a golden bird there is the grey.
 */
export function withoutGoldenBird(value: unknown, own: number): unknown {
  if (Array.isArray(value)) return value.map((v) => withoutGoldenBird(v, own));
  if (!isPlain(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) out[key] = withoutGoldenBird(v, own);
  if (out.bird === LETTER_BIRD_GOLD) out.bird = typeof out.id === 'string' ? letterBirdOf(out.id) : own;
  if (Array.isArray(out.sky)) out.sky = out.sky.map((b) => (b === LETTER_BIRD_GOLD ? 0 : b));
  return out;
}

/** What a letters route sends an app that cannot draw the golden bird; anything else goes as it is. */
export function forOlderApps(req: FastifyRequest, payload: unknown): unknown {
  if (!req.routeOptions.url?.startsWith('/letters') || drawsGoldenBird(req)) return payload;
  const before = isPlain(payload) ? payload.birdBefore : null;
  const own = isLetterBird(before) ? before : req.user ? letterBirdOf(req.user.id) : 0;
  return withoutGoldenBird(payload, own);
}
