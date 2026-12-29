import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { isStickerKind, type StickerKind } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import type { OwnStickers } from '../stickers/own.js';

/**
 * The stickers a person keeps at hand, which the phone's tray opens on, so they are there again on another phone: the
 * app's they chose, no more of them than the app has, and those they made themselves (stickers/own.ts).
 *
 *   GET    /me/stickers                    the favourites and their own, the newest first
 *   PUT    /me/stickers/favourites/:kind   keeps one; one already kept stays where it is
 *   DELETE /me/stickers/favourites/:kind   lets one go
 */
export function registerFavouriteStickerRoutes(server: FastifyInstance, pool: pg.Pool, made: Pick<OwnStickers, 'list'>): void {
  const app = zodRoutes(server);
  const params = z.object({ kind: z.string().min(1).max(40) });

  app.get('/me/stickers', { preHandler: requireAccount }, async (req) => {
    const [rows, own] = await Promise.all([
      pool.query<{ kind: string }>(`SELECT kind FROM favourite_stickers WHERE user_id = $1 ORDER BY created_at DESC, kind`, [req.user!.id]),
      made.list(req.user!.id, (key) => (app.storage ? app.storage.publicUrl(key) : null)),
    ]);
    // One the app no longer has is left out.
    return { favourites: rows.rows.map((r) => r.kind).filter((kind): kind is StickerKind => isStickerKind(kind)), own };
  });

  app.put(
    '/me/stickers/favourites/:kind',
    { schema: { params, body: z.object({}).nullish() }, config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } }, preHandler: requireAccount },
    async (req) => {
      const { kind } = req.params;
      if (!isStickerKind(kind)) throw new AppError('NO_STICKER', 404, 'no such sticker');
      await pool.query(`INSERT INTO favourite_stickers (user_id, kind) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [req.user!.id, kind]);
      return { on: true };
    },
  );

  app.delete('/me/stickers/favourites/:kind', { schema: { params }, preHandler: requireAccount }, async (req) => {
    await pool.query(`DELETE FROM favourite_stickers WHERE user_id = $1 AND kind = $2`, [req.user!.id, req.params.kind]);
    return { on: false };
  });
}
