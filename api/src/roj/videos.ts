/**
 * Videos on somebody's day (shared/src/roj-video.ts). The phone puts its file straight into private storage with a link signed
 * for exactly that file, so its bytes never pass through the server on their way in. Sharing the day reads them back once,
 * makes the clean copy (media/video.ts) and answers; its pictures are taken out and checked right after, which takes seconds,
 * and only then may anybody else see it. Whoever shared it watches their own meanwhile.
 *
 * What still has to be prepared is in the database (an upload that is `pending` on a held day), so a restart in between loses
 * nothing: `sweep` takes up again what stopped.
 */
import { createHash, randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  LIMIT_REACHED,
  ROJ_VIDEOS_PER_DAY,
  ROJ_VIDEO_FRAMES,
  ROJ_VIDEO_MAX_BYTES,
  ROJ_VIDEO_MAX_SECONDS,
  ROJ_VIDEO_POSTERS,
  rojVideoDoor,
  type RojVideoPosters,
  type RojVideoType,
  type RojVideoUpload,
} from '@kurda/shared';
import { premiumUntilSql } from '../cosmetics/access.js';
import { secondsToUtcMidnight, takeDaily, type CounterRedis } from '../limits/counters.js';
import { dailyLimitReached } from '../limits/limits.js';
import { opLimitReached, wouldExceedStorage, type MediaLimits } from '../media/mediaLimits.js';
import type { MediaUsageService } from '../media/mediaUsage.js';
import type { MediaStorage } from '../media/storage.js';
import { videoTool, type VideoProblem, type VideoTool } from '../media/video.js';
import type { PictureCheck } from '../moderation/image-moderation-service.js';
import type { PictureReviewService } from '../moderation/pictures-service.js';
import { evidenceObjectKey } from '../moderation/pseudonym.js';
import type { Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { notKnownAdultSql } from '../users/age.js';

export const ROJ_VIDEO_KIND = 'roj-video';
export const ROJ_VIDEO_POSTER_KIND = 'roj-video-poster';

const UPLOAD_LINK_SECONDS = 300;
/** Uploads started in a day: room to choose another than the first, not to fill the storage with what is never shared. */
const UPLOADS_PER_DAY = ROJ_VIDEOS_PER_DAY * 4;
/** The setting is read again after this long, so a change in the console reaches every instance within it. */
const SETTING_MS = 10_000;
/** A video not ready after this long is taken up again, and after the second one a person looks at it without a check. */
const STALLED_MINUTES = 3;
const GIVE_UP_MINUTES = 20;

/** A video ready to go on a day. */
export interface ReadyVideo {
  key: string;
  ms: number;
}

export interface RojVideosDeps {
  pictures: Pick<PictureReviewService, 'checkFrames' | 'judgeVideo'>;
  /** looked up when needed; null where no bucket is configured */
  storage: () => MediaStorage | null;
  usage: Pick<MediaUsageService, 'totalStoredBytes' | 'classCount' | 'recordOps'>;
  limits: MediaLimits;
  redis?: () => CounterRedis | null | undefined;
  tool?: VideoTool;
  log?: { warn(obj: unknown, msg?: string): void };
}

const videoKey = (id: string): string => `${ROJ_VIDEO_KIND}/${id}.mp4`;
const posterKey = (key: string): string => key.replace(/\.mp4$/, '.jpg');

const PROBLEMS: Readonly<Record<VideoProblem, () => AppError>> = {
  'too-long': () => new AppError('VIDEO_TOO_LONG', 422, `a video can be up to ${ROJ_VIDEO_MAX_SECONDS} seconds long`),
  'too-large': () => new AppError('INVALID_VIDEO', 422, 'the picture is too large'),
  unreadable: () => new AppError('INVALID_VIDEO', 422, 'the video could not be read'),
};

export class RojVideos {
  private setting: { at: number; posters: RojVideoPosters } | null = null;
  private readonly working = new Set<Promise<void>>();

  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: RojVideosDeps,
  ) {}

  private get storage(): MediaStorage {
    const storage = this.deps.storage();
    if (!storage) throw new AppError('MEDIA_UNAVAILABLE', 503, 'media storage is not configured');
    return storage;
  }

  private get tool(): VideoTool {
    return this.deps.tool ?? videoTool;
  }

  /** Who may share a video now. */
  async posters(): Promise<RojVideoPosters> {
    if (this.setting && Date.now() - this.setting.at < SETTING_MS) return this.setting.posters;
    const r = await this.pool.query<{ posted_by: RojVideoPosters }>(`SELECT posted_by FROM video_settings`);
    const posters = r.rows[0]?.posted_by ?? ROJ_VIDEO_POSTERS[0];
    this.setting = { at: Date.now(), posters };
    return posters;
  }

  async setPosters(db: Executor, adminId: string, posters: RojVideoPosters): Promise<void> {
    await db.query(`UPDATE video_settings SET posted_by = $1, updated_by = $2, updated_at = now()`, [posters, adminId]);
    this.setting = null;
  }

  /** Throws where this person may not share a video. */
  private async assertMay(userId: string): Promise<void> {
    const r = await this.pool.query<{ adult: boolean; member: boolean }>(
      `SELECT NOT u.guest AND u.kind <> 'child' AND NOT ${notKnownAdultSql('u')} AS adult, COALESCE(${premiumUntilSql('u')} > now(), false) AS member
         FROM users u WHERE u.id = $1`,
      [userId],
    );
    const door = rojVideoDoor(await this.posters(), r.rows[0] ?? { adult: false, member: false });
    if (door === 'plus') throw new AppError('VIDEOS_FOR_MEMBERS', 403, 'members of Hevalo+ share videos');
    if (door === 'closed') throw new AppError('VIDEOS_CLOSED', 403, 'videos cannot be shared from this account');
  }

  /** Makes room for a video about to be sent, and says where its bytes go. */
  async start(userId: string, file: { type: RojVideoType; bytes: number }): Promise<RojVideoUpload> {
    const { usage, limits, log } = this.deps;
    const storage = this.storage;
    await this.assertMay(userId);
    if (opLimitReached(await usage.classCount('A'), limits.classALimit)) {
      throw new AppError('MEDIA_OP_LIMIT_REACHED', 503, 'media operation limit reached; try later');
    }
    if (wouldExceedStorage(await usage.totalStoredBytes(), file.bytes, limits.storageLimitBytes)) {
      throw new AppError('MEDIA_STORAGE_LIMIT_REACHED', 507, 'storage limit reached; new uploads are paused');
    }
    if (!(await takeDaily(this.deps.redis?.(), ROJ_VIDEO_KIND, userId, UPLOADS_PER_DAY, log))) {
      throw new AppError(LIMIT_REACHED, 429, 'too many videos today; try again tomorrow', {
        limit: 'videos_per_day', max: ROJ_VIDEOS_PER_DAY, retryAfterSec: secondsToUtcMidnight(),
      });
    }
    const id = randomUUID();
    const key = videoKey(id);
    await this.pool.query(
      `INSERT INTO media_uploads (key, private_key, content_type, content_length, kind, uploader_id) VALUES ($1, $2, $3, $4, $5, $6)`,
      [key, evidenceObjectKey(key), file.type, file.bytes, ROJ_VIDEO_KIND, userId],
    );
    await usage.recordOps('A');
    return { id, upload: await storage.createPrivateUploadUrl(evidenceObjectKey(key), { contentType: file.type, bytes: file.bytes, expiresInSeconds: UPLOAD_LINK_SECONDS }) };
  }

  /** The video's bytes by way of the server, for a phone whose network does not reach storage itself. */
  async receive(userId: string, id: string, bytes: Buffer): Promise<void> {
    const waiting = await this.pool.query<{ content_type: string }>(
      `SELECT content_type FROM media_uploads WHERE key = $1 AND uploader_id = $2 AND kind = $3 AND confirmed_at IS NULL AND sound_ms IS NULL`,
      [videoKey(id), userId, ROJ_VIDEO_KIND],
    );
    if (!waiting.rows[0]) throw new AppError('VIDEO_NOT_FOUND', 404, 'no such video is waiting');
    if (bytes.length === 0 || bytes.length > ROJ_VIDEO_MAX_BYTES) throw new AppError('UPLOAD_TOO_LARGE', 413, `a video can be up to ${ROJ_VIDEO_MAX_BYTES} bytes`);
    await this.storage.putEvidence(evidenceObjectKey(videoKey(id)), bytes, waiting.rows[0].content_type);
  }

  /** One of the person's own uploads made ready for their day: read back, and its clean copy put in its place. */
  async take(userId: string, id: string): Promise<ReadyVideo> {
    await this.assertMay(userId);
    const key = videoKey(id);
    const found = await this.pool.query<{ confirmed: boolean; sound_ms: number | null }>(
      `SELECT confirmed_at IS NOT NULL AS confirmed, sound_ms FROM media_uploads WHERE key = $1 AND uploader_id = $2 AND kind = $3`,
      [key, userId, ROJ_VIDEO_KIND],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('VIDEO_NOT_FOUND', 404, 'no such video is waiting');
    if (row.confirmed) throw new AppError('VIDEO_SHARED', 409, 'this video was already shared');
    if (row.sound_ms !== null) return { key, ms: row.sound_ms };

    const raw = await this.storage.readEvidence(evidenceObjectKey(key));
    if (!raw) throw new AppError('VIDEO_NOT_ARRIVED', 409, 'the video has not arrived yet; send it again');
    if (raw.length > ROJ_VIDEO_MAX_BYTES) throw new AppError('UPLOAD_TOO_LARGE', 413, `a video can be up to ${ROJ_VIDEO_MAX_BYTES} bytes`);
    const clean = await this.tool.clean(raw, ROJ_VIDEO_MAX_SECONDS);
    if (!clean.ok) {
      this.deps.log?.warn({ userId, problem: clean.problem, found: clean.found, bytes: raw.length }, 'video rejected');
      throw PROBLEMS[clean.problem]();
    }
    const hash = createHash('sha256').update(clean.bytes).digest('hex');
    const takenDown = await this.pool.query(
      `SELECT 1 FROM media_uploads WHERE content_sha256 = $1 AND (scan_status IN ('blocked', 'refused') OR quarantine_state IS NOT NULL) LIMIT 1`,
      [hash],
    );
    if (takenDown.rowCount) throw new AppError('MEDIA_REJECTED', 422, 'this file was removed by moderation');
    await this.storage.putEvidence(evidenceObjectKey(key), clean.bytes, 'video/mp4');
    await this.deps.usage.recordOps('A');
    await this.pool.query(
      `UPDATE media_uploads SET sound_ms = $2, width = $3, height = $4, content_type = 'video/mp4', content_length = $5, content_sha256 = $6 WHERE key = $1`,
      [key, clean.ms, clean.width, clean.height, clean.bytes.length, hash],
    );
    return { key, ms: clean.ms };
  }

  /** Takes the video for a day in the transaction that adds it, and counts it toward the day's. */
  async claim(db: Executor, userId: string, video: ReadyVideo): Promise<void> {
    const claimed = await db.query(`UPDATE media_uploads SET confirmed_at = now() WHERE key = $1 AND uploader_id = $2 AND confirmed_at IS NULL`, [video.key, userId]);
    if (!claimed.rowCount) throw new AppError('VIDEO_SHARED', 409, 'this video was already shared');
    if (!(await takeDaily(this.deps.redis?.(), `${ROJ_VIDEO_KIND}-shared`, userId, ROJ_VIDEOS_PER_DAY, this.deps.log))) {
      throw dailyLimitReached('videos_per_day', `at most ${ROJ_VIDEOS_PER_DAY} videos a day`);
    }
  }

  /** Starts on a day's video without waiting for it. */
  prepareSoon(rojId: string): void {
    const work = this.prepare(rojId).catch((err: unknown) => this.deps.log?.warn({ err, rojId }, 'a video could not be made ready yet; the sweep will retry'));
    this.working.add(work);
    void work.finally(() => this.working.delete(work));
  }

  /** Once nothing is being made ready here. */
  async settled(): Promise<void> {
    while (this.working.size > 0) await Promise.all(this.working);
  }

  /** Takes the pictures out of a day's video and has them checked, which decides whether it goes up now or waits for a person. */
  async prepare(rojId: string): Promise<void> {
    const found = await this.pool.query<{ author_id: string; key: string; ms: number; old: boolean }>(
      `SELECT r.author_id, r.video_key AS key, m.sound_ms AS ms, r.created_at < now() - make_interval(mins => $2) AS old
         FROM roj_items r JOIN media_uploads m ON m.key = r.video_key
        WHERE r.id = $1 AND r.status = 'held' AND m.scan_status = 'pending'`,
      [rojId, GIVE_UP_MINUTES],
    );
    const video = found.rows[0];
    if (!video) return;
    let poster: string | null = null;
    let check: PictureCheck | null = null;
    try {
      const bytes = await this.storage.readEvidence(evidenceObjectKey(video.key));
      if (!bytes) throw new Error('the video is not in storage');
      const { first, checked } = await this.tool.frames(bytes, video.ms, ROJ_VIDEO_FRAMES);
      poster = posterKey(video.key);
      await this.pool.query(
        `INSERT INTO media_uploads (key, private_key, content_type, content_length, kind, uploader_id) VALUES ($1, $2, 'image/jpeg', $3, $4, $5)
         ON CONFLICT (key) DO NOTHING`,
        [poster, evidenceObjectKey(poster), first.length, ROJ_VIDEO_POSTER_KIND, video.author_id],
      );
      await this.storage.putEvidence(evidenceObjectKey(poster), first, 'image/jpeg');
      await this.deps.usage.recordOps('A');
      check = await this.deps.pictures.checkFrames(checked);
    } catch (err) {
      if (!video.old) throw err;
      this.deps.log?.warn({ err, rojId }, 'a video could not be checked; a person looks at it');
    }
    await this.deps.pictures.judgeVideo({ rojId, key: video.key, poster, uploaderId: video.author_id, check });
  }

  /** Takes up again the videos that stopped on their way, one instance each. */
  async sweep(): Promise<number> {
    const due = await this.pool.query<{ id: string }>(
      `UPDATE roj_items r SET updated_at = now()
        WHERE r.id IN (SELECT w.id FROM roj_items w JOIN media_uploads m ON m.key = w.video_key
                        WHERE w.kind = 'video' AND w.picture_key IS NULL AND w.status = 'held' AND m.scan_status = 'pending'
                          AND w.updated_at < now() - make_interval(mins => $1)
                        ORDER BY w.updated_at LIMIT 20 FOR UPDATE OF w SKIP LOCKED)
        RETURNING r.id`,
      [STALLED_MINUTES],
    );
    for (const { id } of due.rows) this.prepareSoon(id);
    return due.rows.length;
  }
}
