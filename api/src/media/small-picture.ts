import type pg from 'pg';
import sharp from 'sharp';
import { IMAGE_TIMEOUT_SECONDS, MAX_INPUT_PIXELS } from './imageProcess.js';
import { SMALL_KIND, smallKey, type MediaStorage } from './storage.js';

/**
 * The small copy of a posted picture, which cards and tiles load instead of the whole of it. It is made when the picture
 * is stored, and the five-minute sweep makes it for any left without: one a person cleared later, one whose copy failed,
 * one from before there were copies. It stands under a key of its own beside the picture (storage.ts `smallKey`) and goes
 * wherever the picture's public object goes.
 */

/** Its shorter side fills a card half as wide as the largest phone; its longer side stops here for a very long picture. */
const SHORT_SIDE = 560;
const LONG_SIDE = 1000;
const QUALITY = 74;
/** A copy that saves less than this share of the picture's bytes is not worth keeping. */
const WORTH = 0.75;

/** The small copy's bytes, or null where the picture is small enough to be shown as it is. */
export async function smallCopy(picture: Buffer): Promise<Buffer | null> {
  const source = sharp(picture, { failOn: 'error', limitInputPixels: MAX_INPUT_PIXELS });
  const { width, height } = await source.metadata();
  const share = Math.min(SHORT_SIDE / Math.min(width, height), LONG_SIDE / Math.max(width, height));
  if (share >= 1) return null;
  const small = await source
    .resize({ width: Math.round(width * share), height: Math.round(height * share), fit: 'fill' })
    .webp({ quality: QUALITY, effort: 4, smartSubsample: true })
    .timeout({ seconds: IMAGE_TIMEOUT_SECONDS })
    .toBuffer();
  return small.length < picture.length * WORTH ? small : null;
}

/** Upload `m` is a posted picture everyone may see that has no small copy yet; written out, so the index on those is used. */
const DUE = `m.small_bytes IS NULL AND m.kind = '${SMALL_KIND}' AND m.key LIKE '%.webp' AND m.scan_status = 'cleared'
  AND m.quarantine_state IS NULL AND m.publish_state IS NULL`;
/** One that something uses: what is let go of is about to be deleted. */
const USED = 'm.confirmed_at IS NOT NULL';
/** A post uses it: a day's pictures and faces are uploads of the same kind, and are never shown small. */
const POSTED = `(EXISTS (SELECT 1 FROM library_post_media pm WHERE pm.media_key = m.key) OR EXISTS (SELECT 1 FROM image_posts i WHERE i.image_media_id = m.key))`;

/**
 * Makes and stores a picture's small copy from its bytes, and returns the copy's size: 0 where it needs none, null where
 * it is no longer due. No connection is held while it is stored, so a picture may be taken down meanwhile; the copy is then
 * deleted again, as nothing else would.
 */
export async function keepSmallCopy(pool: pg.Pool, storage: MediaStorage, key: string, picture: Buffer, opts: { used?: boolean } = {}): Promise<number | null> {
  const beside = smallKey(key);
  if (!beside) return null;
  // What cannot be read has none, rather than being tried again at every sweep.
  const small = await smallCopy(picture).catch(() => null);
  if (small) await storage.put(beside, small, 'image/webp');
  const kept = await pool.query(`UPDATE media_uploads m SET small_bytes = $2 WHERE m.key = $1 AND ${DUE}${opts.used ? ` AND ${USED}` : ''}`, [
    key,
    small?.length ?? 0,
  ]);
  if (kept.rowCount) return small?.length ?? 0;
  if (small) await storage.delete(beside);
  return null;
}

/** Makes the small copies still due, the newest pictures' first; returns how many were settled. One that fails is tried again at the next sweep. */
export async function makeSmallCopies(
  pool: pg.Pool,
  storage: MediaStorage | null | undefined,
  opts: { limit?: number; log?: { warn: (obj: unknown, msg: string) => void } } = {},
): Promise<number> {
  if (!storage) return 0;
  await pool.query(`UPDATE media_uploads m SET small_bytes = 0 WHERE ${DUE} AND ${USED} AND NOT ${POSTED}`);
  const due = await pool.query<{ key: string }>(`SELECT m.key FROM media_uploads m WHERE ${DUE} AND ${USED} ORDER BY m.created_at DESC LIMIT $1`, [
    opts.limit ?? 20,
  ]);
  let settled = 0;
  for (const { key } of due.rows) {
    try {
      const object = await storage.read(key);
      const parts: Buffer[] = [];
      if (object) for await (const part of object.body) parts.push(part as Buffer);
      if ((await keepSmallCopy(pool, storage, key, Buffer.concat(parts), { used: true })) !== null) settled++;
    } catch (err) {
      opts.log?.warn({ err, key }, 'could not make a picture’s small copy yet; the sweep will retry');
    }
  }
  return settled;
}
