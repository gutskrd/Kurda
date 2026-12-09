import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { VAULT_MONTHLY_ZER, VAULT_SALES_PAGE_MAX } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { WalletService } from '../wallet/service.js';
import { VaultService } from './service.js';

const sellBody = z.object({
  sku: z.string().min(1).max(80),
  /** each unit brings at least one Zêr, so a sale of more than a month's allowance in units could never fit */
  units: z.number().int().min(1).max(VAULT_MONTHLY_ZER),
  /** required so a retry or a second tap never pays twice */
  idempotencyKey: z.string().min(8).max(120),
});

const salesQuery = z.object({
  before: lowerUuid().optional(),
  limit: z.coerce.number().int().min(1).max(VAULT_SALES_PAGE_MAX).optional(),
});

/**
 * The gift vault (vault/service.ts): what it holds and whether it opens, a sale of one kind's oldest sellable units back to
 * Hevalo for Zêr, and the history of sales. Signed in with an account of one's own; a child's profile never reaches it.
 */
export function registerVaultRoutes(server: FastifyInstance): VaultService {
  const app = zodRoutes(server);
  const vault = new VaultService(app.db, new WalletService(app.db), (key) => (app.storage ? app.storage.publicUrl(key) : null));

  app.get('/me/vault', { preHandler: requireAccount }, async (req) => vault.view(req.user!.id));

  /** Answers with the Zêr paid, the balance after and the month's allowance after (shared `VaultSellResult`). */
  app.post(
    '/me/vault/sell',
    {
      schema: { body: sellBody },
      // it pays Zêr, so it is limited like every other route that moves money
      config: { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const body = req.body;
      return vault.sell({ userId: req.user!.id, sku: body.sku, units: body.units, idempotencyKey: body.idempotencyKey });
    },
  );

  app.get('/me/vault/sales', { schema: { querystring: salesQuery }, preHandler: requireAccount }, async (req) => {
    const q = req.query;
    return vault.sales(req.user!.id, { before: q.before, limit: q.limit });
  });

  return vault;
}
