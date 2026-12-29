import type pg from 'pg';
import type { Redis } from 'ioredis';

/** Current UTC month, `YYYY-MM`, the bucket for op counters. */
function currentPeriod(now: Date): string {
  return now.toISOString().slice(0, 7);
}

// keep two months of op counters so a month boundary never loses "this month"
const OP_TTL_SECONDS = 63 * 24 * 3600;

/** What is in the bucket: confirmed uploads, and uploads held for their owner's post. */
const STORED = 'WHERE confirmed_at IS NOT NULL OR uploader_id IS NOT NULL';

export interface MediaUsageSnapshot {
  /** Bytes we know we've stored (SUM of confirmed and held uploads); null if unknown. */
  storedBytes: number | null;
  storageLimitBytes: number;
  objectCount: number | null;
  period: string;
  classAOps: number | null;
  classALimit: number;
  classBOps: number | null;
  classBLimit: number;
  /** Class B (public reads) bypass our API — only Cloudflare knows the real total. */
  note: string;
}

/**
 * Media cost accounting. Storage is measured from `media_uploads` (null on failure, so callers fail closed). Storage
 * operations we start are counted in Redis per month as an approximate guard; the provider's billing is the truth,
 * and public reads cannot be seen here.
 */
export class MediaUsageService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly redis: Redis | null,
    private readonly now: () => Date = () => new Date(),
    /** how long `totalStoredBytes` may answer from its last count; 0 counts every time */
    private readonly countedForMs = 0,
  ) {}

  private counted: { at: number; bytes: number } | null = null;

  /**
   * Total stored bytes, or null if the query fails, so callers fail closed. Includes picture uploads held unconfirmed
   * for a post, which sit in the bucket for up to a day, so a burst of uploads cannot pass the ceiling.
   */
  async totalStoredBytes(): Promise<number | null> {
    const now = this.now().getTime();
    if (this.counted && now - this.counted.at < this.countedForMs) return this.counted.bytes;
    try {
      const r = await this.pool.query<{ sum: string | null }>(
        `SELECT COALESCE(SUM(content_length + COALESCE(small_bytes, 0)), 0)::bigint AS sum FROM media_uploads ${STORED}`,
      );
      this.counted = { at: now, bytes: Number(r.rows[0]?.sum ?? 0) };
      return this.counted.bytes;
    } catch {
      return null;
    }
  }

  /** Bytes one account's uploads hold, held and confirmed alike, or null if the query fails, so callers fail closed. */
  /** Videos are left out: they have limits of their own and go after thirty days, so they never keep somebody from sharing a picture. */
  async storedBytesFor(uploaderId: string): Promise<number | null> {
    try {
      const r = await this.pool.query<{ sum: string | null }>(
        `SELECT COALESCE(SUM(content_length + COALESCE(small_bytes, 0)), 0)::bigint AS sum FROM media_uploads
          WHERE uploader_id = $1 AND kind IS DISTINCT FROM 'roj-video'`,
        [uploaderId],
      );
      return Number(r.rows[0]?.sum ?? 0);
    } catch {
      return null;
    }
  }

  async objectCount(): Promise<number | null> {
    try {
      const r = await this.pool.query<{ count: string }>(
        `SELECT COUNT(*)::bigint AS count FROM media_uploads ${STORED}`,
      );
      return Number(r.rows[0]?.count ?? 0);
    } catch {
      return null;
    }
  }

  private opKey(cls: 'A' | 'B'): string {
    return `media:ops:class${cls}:${currentPeriod(this.now())}`;
  }

  /** This month's count of the given op class; `null` if Redis is unavailable. */
  async classCount(cls: 'A' | 'B'): Promise<number | null> {
    if (!this.redis) return null;
    try {
      const v = await this.redis.get(this.opKey(cls));
      return v ? Number(v) : 0;
    } catch {
      return null;
    }
  }

  /** Record R2 operations we performed (best-effort — never throws). */
  async recordOps(cls: 'A' | 'B', count = 1): Promise<void> {
    if (!this.redis || count <= 0) return;
    try {
      const k = this.opKey(cls);
      await this.redis.incrby(k, count);
      await this.redis.expire(k, OP_TTL_SECONDS);
    } catch {
      // op counting is a soft, best-effort guard; storage is the hard cap
    }
  }

  async snapshot(limits: {
    storageLimitBytes: number;
    classALimit: number;
    classBLimit: number;
  }): Promise<MediaUsageSnapshot> {
    return {
      storedBytes: await this.totalStoredBytes(),
      storageLimitBytes: limits.storageLimitBytes,
      objectCount: await this.objectCount(),
      period: currentPeriod(this.now()),
      classAOps: await this.classCount('A'),
      classALimit: limits.classALimit,
      classBOps: await this.classCount('B'),
      classBLimit: limits.classBLimit,
      note: 'Class B (public reads) bypass the API; see Cloudflare for real usage/billing.',
    };
  }
}

/** How full the bucket may get before admins are told, while there is still time to tidy up or raise the ceiling. */
export const STORAGE_WARN_SHARE = 0.8;

/**
 * Tells every admin once a (UTC) day, in their notifications, when stored media pass `STORAGE_WARN_SHARE` of the
 * ceiling: past the ceiling every new upload pauses for everyone. Staff words, in English like the console. Returns
 * whether the bucket is that full.
 */
export async function warnIfStorageNearlyFull(pool: pg.Pool, usage: Pick<MediaUsageService, 'totalStoredBytes'>, limitBytes: number): Promise<boolean> {
  const stored = await usage.totalStoredBytes();
  if (stored === null || stored < limitBytes * STORAGE_WARN_SHARE) return false;
  const percent = Math.min(100, Math.floor((stored / limitBytes) * 100));
  await pool.query(
    `INSERT INTO notifications (user_id, category, title, body, data)
     SELECT u.id, 'safety', $1, $2, '{"kind":"storage_nearly_full"}'::jsonb FROM users u
      WHERE u.deleted_at IS NULL AND u.roles && ARRAY['superadmin','admin']::text[]
        AND NOT EXISTS (SELECT 1 FROM notifications n
                         WHERE n.user_id = u.id AND n.data->>'kind' = 'storage_nearly_full'
                           AND n.created_at >= date_trunc('day', now(), 'UTC'))`,
    [
      'Picture storage is nearly full',
      `Stored pictures and recordings use ${percent}% of the storage limit. At the limit, new uploads pause for everyone; remove what is no longer needed or raise MEDIA_STORAGE_LIMIT_GB.`,
    ],
  );
  return true;
}
