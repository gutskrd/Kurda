import type pg from 'pg';
import type { PostPictureState } from '@kurda/shared';

/** The upload kind `POST /images/upload` stores pictures under. */
export const POST_PICTURE_KIND = 'image-post';

/**
 * SQL: where one picture of a post stands, from its upload row `m` (LEFT JOINed): 'clear' when others may see it,
 * 'removed' once moderation took it down (blocked by a decision, or quarantined), else 'held' while it waits for a
 * person. A picture with no upload row predates the checks and is clear. A slideshow shows only its clear pictures, and
 * a post waits while any is held (moderation/picture-release.ts).
 */
export function pictureStateSql(m: string): string {
  return `CASE WHEN ${m}.key IS NULL OR (${m}.scan_status = 'cleared' AND ${m}.quarantine_state IS NULL) THEN 'clear'
               WHEN ${m}.scan_status IN ('blocked','refused') OR ${m}.quarantine_state IS NOT NULL THEN 'removed'
               ELSE 'held' END`;
}

/**
 * SQL: the drawing on written post `p` waits for a person (its picture, `drawing_key`, is held), which makes the post
 * wait as a held picture does.
 */
export function drawingWaitsSql(p: string): string {
  return `EXISTS (SELECT 1 FROM media_uploads d WHERE d.key = ${p}.drawing_key AND ${pictureStateSql('d')} = 'held')`;
}

/** SQL: the recordings on written post `p`, a row (`key`) each: its writer's, or on one made together one of each who spoke. */
export function postVoicesSql(p: string): string {
  return `(SELECT ${p}.audio_media_id AS key WHERE ${p}.audio_media_id IS NOT NULL
           UNION ALL SELECT jp.voice_key FROM joint_boards jb JOIN joint_people jp ON jp.board_id = jb.id WHERE jb.post_id = ${p}.id AND jp.voice_key IS NOT NULL)`;
}

/** SQL: the ids of the posts made together that carry one of the recordings `keys` (a text[] placeholder). */
export const postsSpokenOnSql = (keys: string): string =>
  `(SELECT jb.post_id FROM joint_people jp JOIN joint_boards jb ON jb.id = jp.board_id WHERE jp.voice_key = ANY(${keys}::text[]) AND jb.post_id IS NOT NULL)`;

/** SQL: a voice on written post `p` waits for a person to listen to it, which makes the post wait as well. */
export function voiceWaitsSql(p: string): string {
  return `EXISTS (SELECT 1 FROM ${postVoicesSql(p)} s JOIN media_uploads v ON v.key = s.key WHERE ${pictureStateSql('v')} = 'held')`;
}

/** Why a picture cannot go on a post. */
export type PictureClaimFailure =
  /**
   * Not a picture its author uploaded for a post, or one the check refused or moderation took down. One answer for every
   * case, so it never reveals whose a key is.
   */
  | 'INVALID_MEDIA'
  /** already on a post, this one's or another's */
  | 'MEDIA_IN_USE';

export interface ClaimedPicture {
  key: string;
  width: number | null;
  height: number | null;
  /** a person checks it before anyone else sees it, so the post waits with it */
  held: boolean;
}

export type PictureClaim =
  | { ok: true; pictures: ClaimedPicture[] }
  | { ok: false; code: PictureClaimFailure; mediaKey: string };

/**
 * Claims uploads for a post inside the caller's transaction. A post may use a picture only if its author uploaded it
 * through `POST /images/upload`, the check cleared it or holds it for a person, and no post uses it yet; the upload
 * step leaves it unconfirmed and this confirms it, so one picture is one post's and unposted ones go to the orphan
 * sweep. A held picture makes the post wait for the same person (`held`). Rows are locked, so two posts racing for an
 * upload cannot both get it. Keys come back in the order asked, with their stored sizes.
 */
export async function claimPostPictures(
  executor: Pick<pg.PoolClient, 'query'>,
  authorId: string,
  keys: readonly string[],
): Promise<PictureClaim> {
  const checked = await inspect(executor, authorId, keys, true);
  if (checked.ok && keys.length > 0) {
    await executor.query(`UPDATE media_uploads SET confirmed_at = now() WHERE key = ANY($1::text[])`, [keys]);
  }
  return checked;
}

/**
 * What `claimPostPictures` would answer, without claiming, so a route can refuse a post before it counts toward
 * velocity or the spam check. The claim still decides.
 */
export async function checkPostPictures(
  executor: Pick<pg.Pool, 'query'>,
  authorId: string,
  keys: readonly string[],
): Promise<PictureClaim> {
  return inspect(executor, authorId, keys, false);
}

async function inspect(
  executor: Pick<pg.Pool, 'query'>,
  authorId: string,
  keys: readonly string[],
  lock: boolean,
): Promise<PictureClaim> {
  if (keys.length === 0) return { ok: true, pictures: [] };
  // the same picture twice in one post is not two pictures
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) return { ok: false, code: 'MEDIA_IN_USE', mediaKey: key };
    seen.add(key);
  }

  const rows = await executor.query<{
    key: string; uploader_id: string | null; kind: string | null; content_type: string;
    scan_status: string; quarantined: boolean; confirmed: boolean; width: number | null; height: number | null;
  }>(
    `SELECT key, uploader_id, kind, content_type, scan_status, quarantine_state IS NOT NULL AS quarantined,
            confirmed_at IS NOT NULL AS confirmed, width, height
       FROM media_uploads WHERE key = ANY($1::text[])
      -- always the same order, so two claims on overlapping pictures queue
      -- behind each other instead of deadlocking
      ORDER BY key${lock ? ' FOR UPDATE' : ''}`,
    [keys],
  );
  const byKey = new Map(rows.rows.map((r) => [r.key, r]));
  for (const key of keys) {
    const row = byKey.get(key);
    const usable =
      row &&
      row.uploader_id === authorId &&
      row.kind === POST_PICTURE_KIND &&
      row.content_type.startsWith('image/') &&
      (row.scan_status === 'cleared' || row.scan_status === 'held') &&
      // taken off the public bucket by moderation (moderation/quarantine.ts)
      !row.quarantined;
    if (!usable) return { ok: false, code: 'INVALID_MEDIA', mediaKey: key };
    if (row.confirmed) return { ok: false, code: 'MEDIA_IN_USE', mediaKey: key };
  }
  return {
    ok: true,
    pictures: keys.map((key) => {
      const row = byKey.get(key)!;
      return { key, width: row.width, height: row.height, held: row.scan_status === 'held' };
    }),
  };
}

/** Pictures claimed already, as a joint post's are when each is laid on it (joint/service.ts), as `claimPostPictures` answers for new ones. */
export async function claimedPictures(executor: Pick<pg.PoolClient, 'query'>, keys: readonly string[]): Promise<PictureClaim> {
  if (keys.length === 0) return { ok: true, pictures: [] };
  const rows = await executor.query<{ key: string; width: number | null; height: number | null; state: PostPictureState }>(
    `SELECT m.key, m.width, m.height, ${pictureStateSql('m')} AS state FROM media_uploads m WHERE m.key = ANY($1::text[]) AND m.confirmed_at IS NOT NULL ORDER BY m.key FOR SHARE`,
    [keys],
  );
  const byKey = new Map(rows.rows.map((r) => [r.key, r]));
  const lost = keys.find((key) => (byKey.get(key)?.state ?? 'removed') === 'removed');
  if (lost !== undefined) return { ok: false, code: 'INVALID_MEDIA', mediaKey: lost };
  return { ok: true, pictures: keys.map((key) => byKey.get(key)!).map((r) => ({ key: r.key, width: r.width, height: r.height, held: r.state === 'held' })) };
}

/**
 * Releases pictures an edit took off a post, inside the caller's transaction: unconfirmed again, so the orphan sweep
 * deletes them after a day unless reposted. Pictures a moderator still needs (flagged for review, or held as scan
 * evidence) stay confirmed; the caller keeps a reported post's pictures by not releasing them (`LibraryService.update`).
 * One still in a decided report's snapshot is released, and the sweep spares it until the evidence retention ends
 * (`media_uploads.preserve_evidence`).
 */
export async function releasePostPictures(executor: Pick<pg.PoolClient, 'query'>, keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  await executor.query(
    `UPDATE media_uploads m SET confirmed_at = NULL, created_at = now()
      WHERE m.key = ANY($1::text[])
        AND NOT EXISTS (SELECT 1 FROM image_scans s
                         WHERE s.media_key = m.key AND (s.status = 'pending' OR s.preserve_evidence))`,
    [keys],
  );
}
