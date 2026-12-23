import type { FastifyInstance } from 'fastify';
import { requireAccount, requireAuth } from '../plugins/auth.js';
import { MembersBoxService } from './members-box.js';
import { WalletService } from '../wallet/service.js';
import { dailyPlayFor } from './daily-play.js';

/** A member's box: this month's, given on the first look of the month, and that it has been seen. */
export function registerMembersBoxRoutes(app: FastifyInstance): MembersBoxService {
  const boxes = new MembersBoxService(app.db, new WalletService(app.db), (key) => (app.storage ? app.storage.publicUrl(key) : null));

  app.get('/me/members-box', { preHandler: requireAccount }, async (req) => boxes.view(req.user!.id));

  app.post('/me/members-box/seen', { config: { skipValidation: true }, preHandler: requireAccount }, async (req) => {
    await boxes.markSeen(req.user!.id);
    return { ok: true };
  });

  /** Which games' round today is played, for the Games page to say so before anyone taps one (plus/daily-play.ts). */
  app.get('/me/daily-plays', { config: { rateLimit: { max: 60, windowMs: 60_000 } }, preHandler: requireAuth }, async (req) =>
    dailyPlayFor(app).view(req.user!.id),
  );

  return boxes;
}
