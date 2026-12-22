import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { packZer, PLUS_FROM, PLUS_VIEW_PLATFORMS, zerPackForProduct } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import type { AppConfig } from '../config/env.js';
import type { IapService } from './service.js';
import type { AppleStore } from './apple.js';
import type { GooglePlay } from './google.js';
import { StoreReceiptVerifier, type ReceiptVerifier, type StoreEvent } from './verifier.js';
import { safeEqual, SharedSecretWebhookVerifier } from './webhook-auth.js';
import { countPlusView } from '../plus/funnel.js';
import { requirePermission } from '../admin/permissions.js';

const platform = z.enum(['apple', 'google']);

const redeemBody = z.object({
  platform,
  productId: z.string().min(1).max(120),
  /** opaque store receipt/token, validated server-to-server */
  receipt: z.string().min(1).max(20_000),
  /** where the plan page was opened before this purchase, for the members' funnel */
  from: z.enum(PLUS_FROM).optional(),
});

const viewBody = z.object({ from: z.enum(PLUS_FROM).optional(), platform: z.enum(PLUS_VIEW_PLATFORMS) });

const packBody = z.object({
  platform,
  productId: z.string().min(1).max(120),
  zer: z.number().int().min(1).max(1_000_000),
  active: z.boolean().optional(),
});

const appleNotice = z.object({ signedPayload: z.string().min(1).max(200_000) });
const googleNotice = z.object({ message: z.looseObject({ data: z.string().max(200_000).optional() }), subscription: z.string().max(500).optional() });

/** In-app purchases: who may buy, redeem, membership, the stores' notifications, refund webhook, restore. */
export function registerIapRoutes(server: FastifyInstance, iap: IapService, config: AppConfig, verifier?: ReceiptVerifier): void {
  const app = zodRoutes(server);
  // Webhooks are authenticated with a constant-time shared secret; store signature verification would plug in here.
  const webhookVerifier = new SharedSecretWebhookVerifier(config.IAP_WEBHOOK_SECRET);

  /**
   * Admin: list a Zêr pack, or switch one off or on. A pack lands exactly the Zêr its store product names (shared
   * `ZER_PACKS`), since a pack paying more would let anyone with this route buy Zêr from themselves at the store's price.
   */
  app.post(
    '/iap/packs',
    { schema: { body: packBody }, preHandler: requirePermission('shop.manage') },
    async (req) => {
      const body = req.body;
      const listed = zerPackForProduct(body.productId);
      if (!listed || packZer(listed) !== body.zer) {
        throw new AppError('BAD_PACK', 400, 'a pack lands the Zêr its store product names, and only a listed product is a pack');
      }
      await iap.createPack(body);
      return { ok: true };
    },
  );

  /**
   * Whether the caller may start a purchase now, and the token the store purchase carries to tie it to this account.
   * The app opens no purchase sheet without it. The app names its store, which stays shut until its credentials are
   * set; a build from before it names none and is answered for the server as a whole.
   */
  app.get('/iap/checkout', { schema: { querystring: z.object({ platform: platform.optional() }) }, preHandler: requireAccount }, async (req) => {
    const { platform: p } = req.query;
    const reason = await iap.refusal(req.user!.id, p);
    return reason ? { open: false, reason } : { open: true, accountToken: await iap.accountToken(req.user!.id) };
  });

  /** Where the caller's Hevalo+ stands: until when, by what, and their own store subscription. */
  app.get('/me/plus', { preHandler: requireAccount }, async (req) => iap.membership(req.user!.id));

  /**
   * The plan page was opened: counted in the members' funnel when the caller could join, so a teen's or a parent-held
   * account's look is left out. Purchases still off on this server count, so the page can be measured before it sells.
   */
  app.post(
    '/me/plus/views',
    { schema: { body: viewBody }, config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } }, preHandler: requireAccount },
    async (req) => {
      const reason = await iap.refusal(req.user!.id);
      const counted =
        (reason === null || reason === 'off') &&
        (await countPlusView(server.db, server.hasDecorator('redis') ? server.redis : null, req.user!.id, req.body.from ?? 'page', req.body.platform));
      return { counted };
    },
  );

  /** Redeem a validated store receipt: a pack's Zêr (idempotent per transaction) or a plan's membership. */
  app.post(
    '/iap/redeem',
    {
      schema: { body: redeemBody },
      config: { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const { platform: p, productId, receipt, from } = req.body;
      return iap.redeem(req.user!.id, p, receipt, productId, from ?? 'page');
    },
  );

  /** The caller's purchase history: their Zêr packs and their own subscriptions to Hevalo+, newest first. */
  app.get('/me/iap/receipts', { preHandler: requireAccount }, async (req) => iap.history(req.user!.id));

  /**
   * The stores' own notifications: App Store Server Notifications (version 2) and Play's real-time developer
   * notifications pushed by Pub/Sub. Neither can send a header of ours, so the address carries IAP_NOTIFICATION_TOKEN;
   * every notice is checked with its store again before anything moves. A store retries whatever is not answered 2xx.
   */
  app.post(
    '/iap/notifications/:platform',
    {
      // each store's shape is read in the handler, so a notice of a kind not read here is still answered
      schema: { params: z.object({ platform }), querystring: z.object({ token: z.string().max(200).optional() }), body: z.looseObject({}) },
    },
    async (req, reply) => {
      const expected = config.IAP_NOTIFICATION_TOKEN;
      if (!expected) throw new AppError('WEBHOOK_DISABLED', 503, 'store notifications are not configured');
      const { token } = req.query;
      if (!token || !safeEqual(token, expected)) throw new AppError('UNAUTHORIZED', 401, 'notification authentication failed');
      const { platform: p } = req.params;
      const stores = verifier instanceof StoreReceiptVerifier ? verifier.stores : null;
      let events: StoreEvent[] = [];
      if (p === 'apple') {
        const body = appleNotice.safeParse(req.body);
        const store: AppleStore | null | undefined = stores?.apple;
        if (body.success && store) events = await store.notification(body.data.signedPayload);
      } else {
        const body = googleNotice.safeParse(req.body);
        const store: GooglePlay | null | undefined = stores?.google;
        if (body.success && body.data.message.data && store) events = await store.notification(body.data.message.data);
      }
      const applied = await iap.apply(events);
      reply.code(200);
      return { ok: true, applied };
    },
  );

  /**
   * Store refund webhook, which claws back Zêr. Guarded by a shared secret and refused with 503 when none is
   * configured, so a clawback is never unauthenticated.
   */
  app.post(
    '/iap/webhooks/:platform',
    {
      schema: {
        params: z.object({ platform }),
        body: z.object({ transactionId: z.string().min(1).max(200) }),
      },
    },
    async (req) => {
      if (!config.IAP_WEBHOOK_SECRET) {
        throw new AppError('WEBHOOK_DISABLED', 503, 'iap webhooks are not configured');
      }
      const { platform: p } = req.params;
      if (!webhookVerifier.verify(p, req.headers)) {
        throw new AppError('UNAUTHORIZED', 401, 'webhook authentication failed');
      }
      const { transactionId } = req.body;
      return iap.refund(p, transactionId);
    },
  );
}
