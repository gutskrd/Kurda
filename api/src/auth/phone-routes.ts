import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { requireAuth } from '../plugins/auth.js';
import type { PhoneVerificationService } from './phone-verification-service.js';

const sendBody = z.object({ phone: z.string().min(4).max(32) });
const verifyBody = z.object({ phone: z.string().min(4).max(32), code: z.string().min(4).max(10) });

/**
 * Optional phone (SMS) verification routes, all authenticated and rate-limited, since code sends are the
 * abuse-sensitive step. Never required for normal use.
 */
export function registerPhoneVerificationRoutes(
  server: FastifyInstance,
  phone: PhoneVerificationService,
): void {
  const app = zodRoutes(server);
  /** Current verification status (verified? + masked number). */
  app.get('/auth/phone', { config: { skipValidation: true }, preHandler: requireAuth }, async (req) =>
    phone.status(req.user!.id),
  );

  /** Send (or resend) a code to a number. */
  app.post(
    '/auth/phone/send',
    {
      schema: { body: sendBody },
      // a code is a paid text, so the limit keeps counting while Redis is down
      config: { rateLimit: { max: 5, windowMs: 60_000, per: 'user-or-ip' as const, onStoreDown: 'local' as const } },
      preHandler: requireAuth,
    },
    async (req, reply) => {
      const { phone: raw } = req.body;
      const res = await phone.send(req.user!.id, raw);
      if (res.ok) return { sent: true, masked: res.masked, resent: res.resent };
      switch (res.reason) {
        case 'invalid-number':
          return reply.code(422).send({ code: 'INVALID_NUMBER', message: 'enter a valid phone number' });
        case 'cooldown':
          return reply
            .code(429)
            .header('retry-after', String(Math.max(1, Math.ceil((res.retryAfterMs ?? 1_000) / 1_000))))
            .send({ code: 'RESEND_COOLDOWN', message: 'please wait before requesting another code', retryAfterMs: res.retryAfterMs });
        case 'max-sends':
          return reply.code(429).send({ code: 'MAX_SENDS', message: 'too many codes sent. Try again later' });
        // a number a suspended or banned account holds (auth/phone-verification-service.ts); no code is sent
        case 'unavailable':
          return reply.code(422).send({ code: 'NUMBER_UNAVAILABLE', message: 'this number can’t be used on Hevalo' });
      }
    },
  );

  /** Verify a submitted code. */
  app.post(
    '/auth/phone/verify',
    {
      schema: { body: verifyBody },
      config: { rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const, onStoreDown: 'local' as const } },
      preHandler: requireAuth,
    },
    async (req, reply) => {
      const { phone: raw, code } = req.body;
      const res = await phone.verify(req.user!.id, raw, code);
      if (res.ok) return { verified: true, masked: res.masked };
      if (res.reason === 'unavailable') return reply.code(422).send({ code: 'NUMBER_UNAVAILABLE', message: 'this number can’t be used on Hevalo' });
      const status = res.reason === 'too-many-attempts' ? 429 : res.reason === 'no-session' ? 404 : 422;
      return reply.code(status).send({ code: res.reason.toUpperCase().replace(/-/g, '_'), message: 'verification failed', remaining: res.remaining });
    },
  );

  /** Remove the verified phone from the account. */
  app.delete('/auth/phone', { config: { skipValidation: true }, preHandler: requireAuth }, async (req) => {
    await phone.remove(req.user!.id);
    return { removed: true };
  });
}
