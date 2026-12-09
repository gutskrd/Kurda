import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { safeEqual } from '../iap/webhook-auth.js';
import { emailAddress } from '../auth/email-address.js';
import type { EmailService } from './service.js';

const webhookBody = z.object({
  // a plain bounce or complaint, posted in this shape as it is; no sender's own payload is translated into it here
  type: z.enum(['bounce', 'complaint']),
  email: emailAddress,
});

/**
 * Email bounce and complaint webhook: a hard bounce or spam complaint suppresses the address. Guarded by a shared
 * secret compared in constant time, and fails closed (503 with no secret, 401 on mismatch) so nobody can suppress
 * arbitrary addresses.
 */
export function registerEmailWebhookRoutes(
  server: FastifyInstance,
  email: EmailService,
  secret: string | undefined,
): void {
  const app = zodRoutes(server);
  app.post(
    '/webhooks/email',
    { schema: { body: webhookBody }, config: { skipValidation: false } },
    async (req, reply) => {
      if (!secret) return reply.code(503).send({ error: { code: 'NOT_CONFIGURED', message: 'email webhook disabled' } });
      const provided = req.headers['x-email-secret'];
      if (typeof provided !== 'string' || !safeEqual(provided, secret)) {
        return reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'bad signature' } });
      }
      const { type, email: address } = req.body;
      await email.suppress(address, type);
      return { ok: true };
    },
  );
}
