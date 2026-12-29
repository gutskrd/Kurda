/**
 * The stickers people make themselves (shared/src/own-stickers.ts). Each has an upload of its own as its picture, checked
 * as every picture is before anyone sees it; one held for a person can be seen by its maker and used nowhere until then.
 * Only its maker sticks or sends it. Wherever one is shown the apps ask `GET /stickers/:id` for its picture, which stops
 * answering once its maker deletes it or moderation takes it down, so it is gone from everywhere it was stuck at once.
 */
import type pg from 'pg';
import { OWN_STICKERS_MAX, ownSticker, type MadeSticker } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { limitReached, lockPersonFor } from '../limits/limits.js';
import { claimPostPictures } from '../media/postMedia.js';
import type { MediaStorage } from '../media/storage.js';
import { attachPostContext, type PictureReviewService } from '../moderation/pictures-service.js';
import { inTransaction, type Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { finishPictures, letGoOfPictures, lockPictures, pictureRefused } from '../roj/pictures.js';
import { ownFaceUrl } from '../roj/items.js';
import { OWN_SQL, type OwnRow } from './access.js';

const LOCK = 'own_stickers';

export interface OwnStickerDeps {
  pictures: Pick<PictureReviewService, 'ownerLinks'>;
  /** looked up when needed; null where no bucket is configured */
  storage: () => MediaStorage | null;
  log?: { warn(obj: unknown, msg: string): void };
}

export class OwnStickers {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: OwnStickerDeps,
  ) {}

  /** The reader's own, the newest first; one moderation took down is not theirs to use. */
  async list(userId: string, publicUrl: PublicUrl): Promise<MadeSticker[]> {
    const rows = await this.pool.query<OwnRow>(`${OWN_SQL} WHERE o.user_id = $1 ORDER BY o.created_at DESC, o.id`, [userId]);
    return this.toMade(rows.rows.filter((r) => r.state !== 'removed'), publicUrl);
  }

  /** Refuses a new one when the person keeps as many as they may, before its picture costs a check. */
  async assertRoom(userId: string, db: Executor = this.pool): Promise<void> {
    const kept = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${OWN_SQL} WHERE o.user_id = $1) own WHERE own.state <> 'removed'`, [userId]);
    if (kept.rows[0]!.n >= OWN_STICKERS_MAX) throw limitReached('own_stickers', `you have ${OWN_STICKERS_MAX} stickers of your own; delete one first`);
  }

  /** Keeps a stored picture of theirs as a sticker. */
  async keep(userId: string, pictureKey: string, publicUrl: PublicUrl): Promise<MadeSticker> {
    const row = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, LOCK, userId);
      await this.assertRoom(userId, client);
      const claim = await claimPostPictures(client, userId, [pictureKey]);
      if (!claim.ok) throw pictureRefused(claim.code);
      const made = await client.query<{ id: string }>(`INSERT INTO own_stickers (user_id, picture_key) VALUES ($1, $2) RETURNING id`, [userId, pictureKey]);
      const id = made.rows[0]!.id;
      await attachPostContext(client, claim.pictures.filter((p) => p.held).map((p) => p.key), null, id);
      return (await client.query<OwnRow>(`${OWN_SQL} WHERE o.id = $1`, [id])).rows[0]!;
    });
    return (await this.toMade([row], publicUrl))[0]!;
  }

  /** Deletes one; nobody sees it any more wherever it was stuck or sent. */
  async remove(userId: string, id: string): Promise<void> {
    const letGo = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, LOCK, userId);
      const row = (await client.query<OwnRow>(`${OWN_SQL} WHERE o.id = $1 AND o.user_id = $2`, [id, userId])).rows[0];
      if (!row || row.state === 'removed') throw new AppError('NO_STICKER', 404, 'no such sticker');
      await lockPictures(client, [row.picture_key]);
      await client.query(`DELETE FROM own_stickers WHERE id = $1`, [id]);
      return letGoOfPictures(client, [row.picture_key]);
    });
    await finishPictures(this.pool, this.deps.storage(), letGo, this.deps.log);
  }

  /** The upload behind one everybody may see, or null. */
  async shown(id: string): Promise<string | null> {
    const row = (await this.pool.query<OwnRow>(`${OWN_SQL} WHERE o.id = $1`, [id])).rows[0];
    return row?.state === 'clear' ? row.picture_key : null;
  }

  private async toMade(rows: readonly OwnRow[], publicUrl: PublicUrl): Promise<MadeSticker[]> {
    const held = rows.filter((r) => r.state === 'held').map((r) => r.picture_key);
    const privately = held.length > 0 ? await this.deps.pictures.ownerLinks(held) : new Map<string, string>();
    return rows.map((r) => ({ sticker: ownSticker(r.id), url: ownFaceUrl(r.picture_key, r.state, publicUrl, privately), checking: r.state === 'held' }));
  }
}

/** The person's copy of their data: each sticker and where its picture is. */
export async function exportOwnStickers(db: Executor, userId: string, publicUrl: PublicUrl): Promise<Array<{ pictureUrl: string | null; status: string; createdAt: Date }>> {
  const rows = await db.query<{ picture_key: string; status: string; created_at: Date }>(
    `SELECT picture_key, status, created_at FROM own_stickers WHERE user_id = $1 ORDER BY created_at`,
    [userId],
  );
  return rows.rows.map((r) => ({ pictureUrl: publicUrl(r.picture_key), status: r.status, createdAt: r.created_at }));
}
