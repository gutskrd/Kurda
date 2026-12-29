import { ROJ_HOURS, ROJ_VIDEO_MAX_BYTES, type PictureReviewTarget, type PictureSurface } from '@kurda/shared';
import type { MediaStorage } from '../media/storage.js';
import { POST_PICTURE_KIND, drawingWaitsSql, pictureStateSql, postsSpokenOnSql, voiceWaitsSql } from '../media/postMedia.js';
import { surfaceOfKind } from './image-scan.js';
import { pictureReviewNotice } from './notices.js';
import { evidenceObjectKey } from './pseudonym.js';
import { deliverNotice } from './sanctions-service.js';
import type { Executor } from './tx.js';
import { picturesDecided } from '../joint/pictures.js';
import { tellSharedAfter } from '../social/friend-news.js';
import { tellMentionedAfter } from '../social/mentions.js';

/**
 * The one way a picture becomes public after a person (or a second automatic look) cleared it, and the storage steps
 * around holding and releasing pictures. In the decision's transaction `releasePicture` clears it and publishes what
 * waited for it (a post held for it as one of its pictures, its drawing or a voice on it, a Roj, a waiting profile or group photo
 * swapped in, a held letter delivered); after the commit `runPicturePublishing` copies its bytes from private storage to the
 * public bucket, and the five-minute sweep retries what failed. A picture hidden by reports is moved the other way by
 * `runHoldMoves`.
 */

export interface ReleasedPicture {
  ownerId: string | null;
  surface: PictureSurface;
  /** the post, group or correspondence it belongs to, when there is one to open */
  target: PictureReviewTarget | null;
}

export interface ReleaseOptions {
  /** the same bytes under other keys that were taken down with it */
  copies?: string[];
  /** tell the owner it was checked and is fine; `asked`, for a refusal they asked about: they can share it now */
  notify?: 'held' | 'asked' | false;
}

/**
 * Clear a picture and publish what used it, in the caller's transaction. Idempotent: a picture already clear with
 * nothing waiting changes nothing but the notice. One whose post or Roj is gone meanwhile is cleared and never published:
 * its owner took it down, so it goes to the orphan sweep and they are told nothing.
 */
export async function releasePicture(db: Executor, key: string, opts: ReleaseOptions = {}): Promise<ReleasedPicture | null> {
  const asked = [...new Set([key, ...(opts.copies ?? [])])];
  // a video and its first picture are shown together
  const pairs = await db.query<{ key: string }>(
    `SELECT k.key FROM roj_items r, unnest(ARRAY[r.video_key, r.picture_key]) AS k(key)
      WHERE r.video_key IS NOT NULL AND (r.video_key = ANY($1::text[]) OR r.picture_key = ANY($1::text[])) AND k.key IS NOT NULL`,
    [asked],
  );
  const keys = [...new Set([...asked, ...pairs.rows.map((p) => p.key)])];
  const found = await db.query<{ key: string; kind: string | null; uploader_id: string | null }>(
    `SELECT key, kind, uploader_id FROM media_uploads WHERE key = ANY($1::text[]) ORDER BY key FOR UPDATE`,
    [keys],
  );
  const own = found.rows.find((r) => r.key === key);
  if (!own) return null;
  // Where the bytes are now: a private copy (held, refused, or quarantined) is published after the commit. A move to
  // quarantine still on its way may delete the public object after this, so its private copy is published too. Its small
  // copy went with the public object, so the sweep makes a new one.
  await db.query(
    `UPDATE media_uploads m SET scan_status = 'cleared', withdrawn_at = NULL,
            private_key = COALESCE(m.private_key, m.quarantine_key, CASE WHEN m.quarantine_state = 'pending' THEN t.target END),
            publish_state = CASE WHEN COALESCE(m.private_key, m.quarantine_key) IS NOT NULL OR m.quarantine_state = 'pending'
                                 THEN 'pending' END,
            quarantine_state = NULL, quarantine_key = NULL, quarantined_at = NULL, cdn_purged = NULL, small_bytes = NULL
       FROM unnest($1::text[], $2::text[]) AS t(key, target)
      WHERE m.key = t.key`,
    [keys, keys.map(evidenceObjectKey)],
  );

  // a post's upload that was used, which nothing uses any more
  const gone = await db.query<{ key: string }>(
    `UPDATE media_uploads m SET publish_state = NULL, confirmed_at = NULL
      WHERE m.key = ANY($1::text[]) AND (m.kind = $2 OR m.kind LIKE 'roj-video%') AND m.confirmed_at IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM image_posts i WHERE i.image_media_id = m.key)
        AND NOT EXISTS (SELECT 1 FROM library_post_media pm WHERE pm.media_key = m.key)
        AND NOT EXISTS (SELECT 1 FROM roj_items r WHERE r.picture_key = m.key OR r.face_key = m.key OR r.video_key = m.key)
        AND NOT EXISTS (SELECT 1 FROM roj_faces f WHERE f.picture_key = m.key)
        AND NOT EXISTS (SELECT 1 FROM own_stickers o WHERE o.picture_key = m.key)
        AND NOT EXISTS (SELECT 1 FROM chat_backgrounds b WHERE b.photo_key = m.key)
        AND NOT EXISTS (SELECT 1 FROM joint_things t WHERE t.media_key = m.key)
      RETURNING m.key`,
    [keys, POST_PICTURE_KIND],
  );

  let target: PictureReviewTarget | null = null;
  const at = (type: PictureReviewTarget['type'], id: string | null | undefined): PictureReviewTarget | null => (id ? { type, id } : null);
  const picturePosts = await db.query<{ id: string }>(
    `UPDATE image_posts SET status = 'published', updated_at = now()
      WHERE image_media_id = ANY($1::text[]) AND status = 'held' RETURNING id`,
    [keys],
  );
  tellMentionedAfter(db, 'image', picturePosts.rows.map((p) => p.id));
  tellSharedAfter(db, 'image', picturePosts.rows.map((p) => p.id));
  target ??= at('image_post', picturePosts.rows[0]?.id);
  // a written post waits until every one of its pictures, its drawing and the voices on it are cleared or taken down
  const written = await db.query<{ id: string }>(
    `UPDATE library_posts p SET status = 'published', published_at = COALESCE(p.published_at, now()), updated_at = now()
      WHERE p.status = 'held'
        AND (p.drawing_key = ANY($1::text[]) OR p.audio_media_id = ANY($1::text[]) OR p.id IN ${postsSpokenOnSql('$1')}
             OR EXISTS (SELECT 1 FROM library_post_media pm WHERE pm.post_id = p.id AND pm.media_key = ANY($1::text[])))
        AND NOT EXISTS (SELECT 1 FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
                         WHERE pm.post_id = p.id AND ${pictureStateSql('m')} = 'held')
        AND NOT ${drawingWaitsSql('p')}
        AND NOT ${voiceWaitsSql('p')}
      RETURNING p.id`,
    [keys],
  );
  tellMentionedAfter(db, 'post', written.rows.map((p) => p.id));
  tellSharedAfter(db, 'library', written.rows.map((p) => p.id));
  target ??= at('library_post', written.rows[0]?.id);
  // a Rûbirû waits for both of its pictures; a video's day begins the first time it goes up, since it takes a while to check one
  const rojs = await db.query<{ id: string }>(
    `UPDATE roj_items r SET status = 'published', updated_at = now(),
            expires_at = CASE WHEN r.kind = 'video' AND r.expires_at <= r.created_at + make_interval(hours => $2::int) THEN now() + make_interval(hours => $2::int) ELSE r.expires_at END
      WHERE r.status = 'held' AND (r.picture_key = ANY($1::text[]) OR r.face_key = ANY($1::text[]) OR r.video_key = ANY($1::text[]))
        AND NOT EXISTS (SELECT 1 FROM media_uploads m WHERE m.key IN (r.picture_key, r.face_key, r.video_key) AND ${pictureStateSql('m')} = 'held')
      RETURNING r.id`,
    [keys, ROJ_HOURS],
  );
  tellSharedAfter(db, 'roj', rojs.rows.map((r) => r.id));
  target ??= at('roj', rojs.rows[0]?.id);
  await picturesDecided(db, keys, 'clear');
  if (!target) {
    // still the post it belongs to, when it waits on another picture or is live already; a face never waits itself, only its picture
    const post = await db.query<{ id: string; type: 'image_post' | 'library_post' | 'roj' | 'roj_face' | 'own_sticker' | 'chat_background' }>(
      `SELECT id, 'image_post' AS type FROM image_posts WHERE image_media_id = $1 AND status <> 'removed'
       UNION ALL SELECT pm.post_id, 'library_post' FROM library_post_media pm JOIN library_posts p ON p.id = pm.post_id
                  WHERE pm.media_key = $1 AND p.status <> 'removed'
       UNION ALL SELECT id, 'library_post' FROM library_posts WHERE (drawing_key = $1 OR audio_media_id = $1 OR id IN ${postsSpokenOnSql('ARRAY[$1]')}) AND status <> 'removed'
       UNION ALL SELECT id, 'roj' FROM roj_items WHERE (picture_key = $1 OR face_key = $1 OR video_key = $1) AND status <> 'removed'
       UNION ALL SELECT id, 'roj_face' FROM roj_faces WHERE picture_key = $1 AND status <> 'removed'
       UNION ALL SELECT id, 'own_sticker' FROM own_stickers WHERE picture_key = $1 AND status <> 'removed'
       UNION ALL SELECT id, 'chat_background' FROM chat_backgrounds WHERE photo_key = $1
       LIMIT 1`,
      [key],
    );
    target = post.rows[0] ? at(post.rows[0].type, post.rows[0].id) : null;
  }

  // a profile photo that waited is swapped in, and the one it replaces goes to the orphan sweep unless still used
  const photos = await db.query<{ id: string; old: string | null }>(
    `UPDATE users u SET profile_photo_key = u.pending_profile_photo_key, pending_profile_photo_key = NULL
       FROM (SELECT id, profile_photo_key FROM users WHERE pending_profile_photo_key = ANY($1::text[]) FOR UPDATE) o
      WHERE u.id = o.id RETURNING u.id, o.profile_photo_key AS old`,
    [keys],
  );
  const groups = await db.query<{ id: string; old: string | null }>(
    `UPDATE groups g SET photo_key = g.pending_photo_key, photo_set_by = COALESCE(g.pending_photo_set_by, g.photo_set_by),
            pending_photo_key = NULL, pending_photo_set_by = NULL
       FROM (SELECT id, photo_key FROM groups WHERE pending_photo_key = ANY($1::text[]) AND archived_at IS NULL FOR UPDATE) o
      WHERE g.id = o.id RETURNING g.id, o.photo_key AS old`,
    [keys],
  );
  if (photos.rows.length > 0 || groups.rows.length > 0) {
    await db.query(`UPDATE media_uploads SET confirmed_at = COALESCE(confirmed_at, now()) WHERE key = ANY($1::text[])`, [keys]);
    const replaced = [...photos.rows, ...groups.rows].map((r) => r.old).filter((k): k is string => k !== null && !keys.includes(k));
    if (replaced.length > 0) {
      await db.query(
        `UPDATE media_uploads m SET confirmed_at = NULL, created_at = now()
          WHERE m.key = ANY($1::text[])
            AND NOT EXISTS (SELECT 1 FROM users u WHERE u.profile_photo_key = m.key OR u.pending_profile_photo_key = m.key)
            AND NOT EXISTS (SELECT 1 FROM groups g WHERE g.photo_key = m.key OR g.pending_photo_key = m.key)`,
        [replaced],
      );
    }
  }
  target ??= at('group', groups.rows[0]?.id);
  if (!target && surfaceOfKind(own.kind) === 'group_photo') {
    const g = await db.query<{ id: string }>(`SELECT id FROM groups WHERE photo_key = $1 LIMIT 1`, [key]);
    target = at('group', g.rows[0]?.id);
  }

  const threads = await deliverHeldLetters(db, keys);
  target ??= at('letter_thread', threads[0]);
  // a profile photo opens on its owner's own profile, which needs no target
  if (surfaceOfKind(own.kind) === 'profile_photo') target = null;

  const released: ReleasedPicture = { ownerId: own.uploader_id, surface: surfaceOfKind(own.kind), target };
  // a recording is on a post, a comment or a page still being made; one that went away with its place meanwhile is no news to its owner
  const unused =
    released.surface === 'voice' && !target
      ? (await db.query(`SELECT 1 FROM library_comments WHERE audio_media_id = $1 AND status = 'visible' UNION ALL SELECT 1 FROM joint_people WHERE voice_key = $1 LIMIT 1`, [key])).rowCount === 0
      : gone.rows.some((g) => g.key === key);
  if (opts.notify && released.ownerId && !unused) {
    const asked = opts.notify === 'asked';
    // an asked-about refusal was never on anything: approved, it may be shared again
    await deliverNotice(db, released.ownerId, pictureReviewNotice('approved', released.surface, asked ? null : released.target, asked));
  }
  return released;
}

/**
 * Letters whose drawing waited for a person: delivered now. Their readers are told after the commit by the letters'
 * own delivery path, as for any letter (letters/service.ts `announceReleased`), so `released_at` marks them until then.
 * Returns the correspondences they were in.
 */
async function deliverHeldLetters(db: Executor, keys: string[]): Promise<string[]> {
  const sent = await db.query<{ thread_id: string | null }>(
    `UPDATE letters SET status = 'delivered', delivered_at = now(), released_at = now()
      WHERE drawing_key = ANY($1::text[]) AND status = 'held' AND recipient_id IS NOT NULL
      RETURNING thread_id`,
    [keys],
  );
  const threads = sent.rows.map((l) => l.thread_id).filter((id): id is string => id !== null);
  if (threads.length > 0) await db.query(`UPDATE letter_threads SET last_letter_at = now() WHERE id = ANY($1::uuid[])`, [threads]);
  return threads;
}

interface Log {
  warn: (obj: unknown, msg: string) => void;
}

/**
 * A picture deleted, withdrawn or taken down in the moment it was being copied to the public bucket: whoever did that found
 * nothing public to take away yet, so this copy goes again. The lock waits for a deletion that is under way.
 */
async function takeBack(db: Executor, storage: MediaStorage, row: { key: string; content_type: string }): Promise<void> {
  const r = await db.query<{ scan_status: string; quarantine_state: string | null }>(`SELECT scan_status, quarantine_state FROM media_uploads WHERE key = $1 FOR SHARE`, [row.key]);
  const now = r.rows[0];
  // published by another instance, or on its way to quarantine, which takes the public copy along
  if (now?.scan_status === 'cleared' || now?.quarantine_state === 'pending') return;
  const target = evidenceObjectKey(row.key);
  if (now && !(await storage.evidenceExists(target))) await storage.copyToEvidence(row.key, target, row.content_type);
  await storage.delete(row.key);
  await storage.purgePublic([row.key]);
}

/**
 * Copy approved pictures from private storage to the public bucket; returns how many finished. Never throws: without
 * storage nothing moves, and a failure stays pending for the sweep. The private copy goes once the public one is in
 * place, unless something must keep it (a report's evidence, a child-safety hit).
 */
export async function runPicturePublishing(
  db: Executor,
  storage: MediaStorage | null | undefined,
  opts: { keys?: string[]; log?: Log; limit?: number } = {},
): Promise<number> {
  if (!storage) return 0;
  if (opts.keys && opts.keys.length === 0) return 0;
  const pending = await db.query<{ key: string; content_type: string; private_key: string | null }>(
    `SELECT key, content_type, private_key FROM media_uploads
      WHERE publish_state = 'pending' AND ($1::text[] IS NULL OR key = ANY($1::text[]))
      ORDER BY key LIMIT $2`,
    [opts.keys ?? null, opts.limit ?? 100],
  );
  let done = 0;
  for (const row of pending.rows) {
    try {
      if (row.private_key && (await storage.evidenceExists(row.private_key))) {
        await storage.publishFromEvidence(row.private_key, row.key, row.content_type);
      }
      const up = await db.query<{ private_key: string | null }>(
        `UPDATE media_uploads SET publish_state = NULL WHERE key = $1 AND publish_state = 'pending' RETURNING CASE WHEN NOT preserve_evidence THEN private_key END AS private_key`,
        [row.key],
      );
      if (!up.rows[0]) {
        await takeBack(db, storage, row);
        continue;
      }
      if (up.rows[0].private_key) {
        await storage.deleteEvidence(up.rows[0].private_key);
        await db.query(`UPDATE media_uploads SET private_key = NULL WHERE key = $1 AND scan_status = 'cleared' AND NOT preserve_evidence`, [row.key]);
      }
      done++;
    } catch (err) {
      opts.log?.warn({ err, key: row.key }, 'could not publish an approved picture yet; the sweep will retry');
    }
  }
  return done;
}

/**
 * Move pictures hidden by reports, or withdrawn with a removed post, off the public bucket: copied to private storage,
 * the public object deleted and the CDN asked to forget it. Never throws; what fails is retried by the sweep.
 */
export async function runHoldMoves(
  db: Executor,
  storage: MediaStorage | null | undefined,
  opts: { keys?: string[]; log?: Log; limit?: number } = {},
): Promise<number> {
  if (!storage) return 0;
  if (opts.keys && opts.keys.length === 0) return 0;
  const due = await db.query<{ key: string; content_type: string }>(
    `SELECT key, content_type FROM media_uploads
      WHERE scan_status IN ('held','withdrawn') AND private_key IS NULL AND ($1::text[] IS NULL OR key = ANY($1::text[]))
      ORDER BY key LIMIT $2`,
    [opts.keys ?? null, opts.limit ?? 100],
  );
  let done = 0;
  for (const row of due.rows) {
    try {
      const target = evidenceObjectKey(row.key);
      if (await storage.exists(row.key)) {
        await storage.copyToEvidence(row.key, target, row.content_type);
        await storage.delete(row.key);
        await storage.purgePublic([row.key]);
      }
      if (await storage.evidenceExists(target)) {
        await db.query(
          `UPDATE media_uploads SET private_key = $2 WHERE key = $1 AND scan_status IN ('held','withdrawn') AND private_key IS NULL`,
          [row.key, target],
        );
        done++;
      }
    } catch (err) {
      opts.log?.warn({ err, key: row.key }, 'could not move a hidden picture off the public bucket yet; the sweep will retry');
    }
  }
  return done;
}

/** What a picture's owner opens to see it while nobody else can: a short-lived private link, or its public address once clear. */
export async function ownerPictureUrl(db: Executor, storage: MediaStorage | null | undefined, key: string, ttlSeconds = 600): Promise<string | null> {
  return (await ownerPictureUrls(db, storage, [key], ttlSeconds)).get(key) ?? null;
}

/** The same for several pictures, in one read; a key with no upload or no copy left is absent. */
export async function ownerPictureUrls(
  db: Executor,
  storage: MediaStorage | null | undefined,
  keys: readonly string[],
  ttlSeconds = 600,
): Promise<Map<string, string>> {
  if (!storage || keys.length === 0) return new Map();
  const r = await db.query<{ key: string; scan_status: string; private_key: string | null; quarantine_key: string | null }>(
    `SELECT key, scan_status, private_key, quarantine_key FROM media_uploads WHERE key = ANY($1::text[])`,
    [keys],
  );
  const link = async (row: (typeof r.rows)[number]): Promise<string | null> => {
    if (row.scan_status === 'cleared' && !row.quarantine_key) return storage.publicUrl(row.key);
    const target = row.private_key ?? row.quarantine_key;
    if (target) return storage.createEvidenceDownloadUrl(target, ttlSeconds).catch(() => null);
    // still on the public bucket, on its way to private storage
    return storage.createDownloadUrl(row.key, ttlSeconds).catch(() => null);
  };
  const urls = await Promise.all(r.rows.map(async (row) => [row.key, await link(row)] as const));
  return new Map(urls.filter((u): u is [string, string] => u[1] !== null));
}

/** A picture's bytes as a moderator's console fetches them. */
export interface StoredPicture {
  bytes: Buffer;
  contentType: string;
}

/** The longest file a moderator's fetch reads: a video's, the largest there is. */
const MAX_READ_BYTES = ROJ_VIDEO_MAX_BYTES;

/** A file's bytes from wherever it is kept now: private storage (held, refused, quarantined) or the public bucket. */
export async function readStoredPicture(db: Executor, storage: MediaStorage | null | undefined, key: string): Promise<StoredPicture | null> {
  if (!storage) return null;
  const m = await db.query<{ content_type: string; private_key: string | null; quarantine_key: string | null }>(
    `SELECT content_type, private_key, quarantine_key FROM media_uploads WHERE key = $1`,
    [key],
  );
  const row = m.rows[0];
  const target = row?.private_key ?? row?.quarantine_key ?? null;
  const known = row && row.content_type !== 'application/octet-stream' ? row.content_type : null;
  if (target) {
    const bytes = await storage.readEvidence(target).catch(() => null);
    if (bytes) return { bytes, contentType: known ?? 'image/webp' };
  }
  const file = await storage.read(key).catch(() => null);
  if (!file) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of file.body) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    size += b.length;
    if (size > MAX_READ_BYTES) {
      file.body.destroy();
      return null;
    }
    chunks.push(b);
  }
  return { bytes: Buffer.concat(chunks), contentType: known ?? file.contentType ?? 'application/octet-stream' };
}
