/**
 * The pictures of a Roj and the faces friends react with. Nothing else uses them, so once their row is gone they leave the
 * public bucket and the CDN, whether somebody deleted it or its days are over. What a moderator still needs is kept, but
 * privately.
 */
import type pg from 'pg';
import type { PictureClaimFailure } from '../media/postMedia.js';
import { MediaService } from '../media/service.js';
import type { MediaStorage } from '../media/storage.js';
import { runHoldMoves } from '../moderation/picture-release.js';
import type { Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';

export interface Files {
  picture_key: string | null;
  face_key: string | null;
  video_key: string | null;
}

/** A Roj's files by key, the view first: its pictures, and a video with its first picture. */
export const pictureKeys = (r: Files): string[] =>
  [r.picture_key, r.face_key, r.video_key].filter((k): k is string => k !== null);

const CLAIM_MESSAGES: Readonly<Record<PictureClaimFailure, string>> = {
  INVALID_MEDIA: 'upload the picture first',
  MEDIA_IN_USE: 'this picture has already been shared',
};

/** Why an upload cannot go on a Roj or be a face. */
export function pictureRefused(code: PictureClaimFailure): AppError {
  return new AppError(code, code === 'MEDIA_IN_USE' ? 409 : 422, CLAIM_MESSAGES[code]);
}

/** Locks uploads before the Roj that use them, the order every claim and decision takes, so none of them deadlock. */
export async function lockPictures(db: Executor, keys: readonly string[]): Promise<void> {
  if (keys.length > 0) await db.query(`SELECT 1 FROM media_uploads WHERE key = ANY($1::text[]) ORDER BY key FOR UPDATE`, [keys]);
}

/** What is to happen to pictures once the transaction that let go of them commits (`finishPictures`). */
export interface LetGo {
  /** nothing needs them: their files are deleted */
  freed: string[];
  /** still a moderator's: moved from the public bucket to private storage */
  withdrawn: string[];
}

/**
 * Lets go of the pictures of Roj and faces deleted in this transaction, or of a face taken again. They are marked past the
 * orphan sweep's window, so it takes any whose file is not deleted right after.
 *
 * A picture kept as evidence, or in a check nobody has decided, is marked withdrawn, which moves it to private storage
 * (moderation/picture-release.ts `runHoldMoves`). One held for a person is private already and stays for their decision;
 * approving it then publishes nothing (`releasePicture`). One taken down is moderation's. A video still being made ready is
 * nobody's yet, so it goes at once.
 */
export async function letGoOfPictures(db: Executor, keys: readonly string[]): Promise<LetGo> {
  if (keys.length === 0) return { freed: [], withdrawn: [] };
  const needed = `(m.preserve_evidence OR EXISTS (SELECT 1 FROM image_scans s WHERE s.media_key = m.key AND (s.status = 'pending' OR s.preserve_evidence)))`;
  // its private copy's name is written again by the move, which is what takes the public one away
  const withdrawn = await db.query<{ key: string }>(
    `UPDATE media_uploads m SET scan_status = 'withdrawn', withdrawn_at = now(), publish_state = NULL, private_key = NULL
      WHERE m.key = ANY($1::text[]) AND m.scan_status = 'cleared' AND m.quarantine_state IS NULL AND ${needed}
      RETURNING m.key`,
    [keys],
  );
  const freed = await db.query<{ key: string }>(
    `UPDATE media_uploads m SET confirmed_at = NULL, publish_state = NULL, created_at = LEAST(m.created_at, now() - interval '2 days')
      WHERE m.key = ANY($1::text[]) AND (m.scan_status = 'cleared' OR (m.scan_status = 'pending' AND m.kind LIKE 'roj-video%'))
        AND m.quarantine_state IS NULL AND NOT ${needed}
      RETURNING m.key`,
    [keys],
  );
  return { freed: freed.rows.map((r) => r.key), withdrawn: withdrawn.rows.map((r) => r.key) };
}

/** After that commit. What fails here is taken by the orphan sweep and the five-minute one, so it never fails a request. */
export async function finishPictures(
  pool: pg.Pool,
  storage: MediaStorage | null,
  { freed, withdrawn }: LetGo,
  log?: { warn(obj: unknown, msg: string): void },
): Promise<void> {
  if (!storage) return;
  try {
    await new MediaService(pool, storage).deleteReleased(freed);
    await runHoldMoves(pool, storage, { keys: withdrawn, log });
  } catch (err) {
    log?.warn({ err }, 'the pictures of a Roj or a face that is gone wait for the sweeps');
  }
}
