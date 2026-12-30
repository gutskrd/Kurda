import type pg from 'pg';
import { KEPT_LIKES, KEPT_REPOSTS, MAX_SAVED_POSTS, type PostReactionsView, type RojMark, type RojReacted } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { notBlockedSql } from '../friends/blocked.js';
import type { CounterRedis } from '../limits/counters.js';
import { limitReached, lockPersonFor, takeDailyOrRefuse } from '../limits/limits.js';
import { inTransaction, type Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { linkedPostOpenSql } from '../library/readable.js';
import { writtenForSql } from '../users/age.js';
import { fewReacted, markSql, shownFacesSql } from './post-reactions.js';

/**
 * Liking, saving and reposting any kind of post. Stories, poems and pictures share one feed, so they share one heart,
 * bookmark and repost, keyed by (type, id) without knowing which table a post came from. A repost is a third kind
 * rather than its own table: one per person per post, counted on the post and listed newest first for its maker. A like
 * can say which reaction it is, with a face (post-reactions.ts); it is one like either way.
 *
 * Each person's rows stay bounded without refusing what people do every day: past KEPT_LIKES or KEPT_REPOSTS their
 * oldest goes, saves (kept on purpose) stop at MAX_SAVED_POSTS with a refusal, and new likes and reposts have a daily
 * ceiling so a script cannot flood authors.
 */

export const TARGET_TYPES = ['library', 'image'] as const;
export type TargetType = (typeof TARGET_TYPES)[number];

export const ENGAGEMENT_KINDS = ['like', 'bookmark', 'repost'] as const;
export type EngagementKind = (typeof ENGAGEMENT_KINDS)[number];

export function isTargetType(v: string): v is TargetType {
  return (TARGET_TYPES as readonly string[]).includes(v);
}
export function isEngagementKind(v: string): v is EngagementKind {
  return (ENGAGEMENT_KINDS as readonly string[]).includes(v);
}

/** What one post's buttons need to render: the totals, your own state, and a few of the reactions behind the likes. */
export interface Engagement extends PostReactionsView {
  likes: number;
  bookmarks: number;
  reposts: number;
  liked: boolean;
  bookmarked: boolean;
  reposted: boolean;
}

export const NO_ENGAGEMENT: Engagement = {
  likes: 0,
  bookmarks: 0,
  reposts: 0,
  liked: false,
  bookmarked: false,
  reposted: false,
  reaction: null,
  reactionFace: null,
  reacted: { count: 0, latest: [] },
};

/** A post someone liked or saved, as a pointer for the feed to hydrate. */
export interface EngagedRef {
  targetType: TargetType;
  targetId: string;
  at: Date;
}

/** What each kind keeps per person; a save has no trimming, since a full list of saves is refused instead. */
const KEPT: Readonly<Record<Exclude<EngagementKind, 'bookmark'>, number>> = { like: KEPT_LIKES, repost: KEPT_REPOSTS };

export interface EngagementDeps {
  /** where the daily ceilings are counted; without it only the route's rate limit applies */
  redis?: CounterRedis | null;
  log?: { warn: (obj: unknown, msg?: string) => void };
}

export class EngagementService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: EngagementDeps = {},
  ) {}

  /**
   * Adds or removes, and reports which. A toggle, because the client's idea of the state can be stale (two tabs, an old
   * poll), so the database decides from what is stored. Only a post the person can read can be engaged with
   * (`readable`); removing always works, so a post since out of reach can be let go. `mayAdd` is asked only when the
   * toggle would add, and refuses by throwing.
   */
  async toggle(
    userId: string,
    type: TargetType,
    id: string,
    kind: EngagementKind,
    mayAdd?: () => Promise<void>,
  ): Promise<{ on: boolean }> {
    const removed = await this.pool.query(
      `DELETE FROM post_engagements
        WHERE user_id = $1 AND target_type = $2 AND target_id = $3 AND kind = $4`,
      [userId, type, id, kind],
    );
    if (removed.rowCount && removed.rowCount > 0) return { on: false };
    await mayAdd?.();
    if (!(await this.readable(userId, type, id))) throw new AppError('NOT_FOUND', 404, 'no such post');
    await this.add(userId, type, id, kind);
    return { on: true };
  }

  /**
   * Puts the like, save or repost into the state asked for and reports it. A set rather than a toggle, so an app that
   * shows the change before the answer can repeat a request or have one arrive late without undoing the other. Only a
   * post the person can read can be engaged with; removing always works.
   */
  async set(userId: string, type: TargetType, id: string, kind: EngagementKind, on: boolean): Promise<{ on: boolean }> {
    if (!on) {
      await this.pool.query(
        `DELETE FROM post_engagements
          WHERE user_id = $1 AND target_type = $2 AND target_id = $3 AND kind = $4`,
        [userId, type, id, kind],
      );
      return { on: false };
    }
    if (!(await this.readable(userId, type, id))) throw new AppError('NOT_FOUND', 404, 'no such post');
    await this.add(userId, type, id, kind);
    return { on: true };
  }

  /**
   * Adds one like, save or repost under the person's lock for that kind, so a burst cannot pass a limit together. Only a
   * new row counts toward the day or the list, so a repeated request costs nothing.
   */
  private async add(userId: string, type: TargetType, id: string, kind: EngagementKind): Promise<void> {
    await inTransaction(this.pool, (client) => this.addWithin(client, userId, type, id, kind));
  }

  /** `add` inside a transaction of the caller's. */
  async addWithin(client: pg.PoolClient, userId: string, type: TargetType, id: string, kind: EngagementKind): Promise<void> {
    await lockPersonFor(client, `engagement:${kind}`, userId);
    const had = await client.query(
      `SELECT 1 FROM post_engagements WHERE user_id = $1 AND target_type = $2 AND target_id = $3 AND kind = $4`,
      [userId, type, id, kind],
    );
    if (!had.rowCount) {
      if (kind === 'bookmark') {
        const saved = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM post_engagements WHERE user_id = $1 AND kind = 'bookmark'`, [
          userId,
        ]);
        if (saved.rows[0]!.n >= MAX_SAVED_POSTS) throw limitReached('saved_posts', 'your saved posts are full; remove one to save another');
      } else {
        const daily = kind === 'like' ? 'likes_per_day' : 'reposts_per_day';
        await takeDailyOrRefuse(this.deps.redis, daily, userId, `too many ${kind}s today; try again tomorrow`, { log: this.deps.log });
      }
      await client.query(`INSERT INTO post_engagements (user_id, target_type, target_id, kind) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`, [
        userId,
        type,
        id,
        kind,
      ]);
      if (kind !== 'bookmark') {
        // Past what is kept, the person's oldest goes: a like from long ago, never anything they would miss today.
        await client.query(
          `DELETE FROM post_engagements WHERE ctid IN (
             SELECT ctid FROM post_engagements WHERE user_id = $1 AND kind = $2 ORDER BY created_at DESC, target_id DESC OFFSET $3)`,
          [userId, kind, KEPT[kind]],
        );
      }
    }
  }

  /**
   * Whether `userId` can read this post where it is shown: published, not a minor's they are not friends with, no
   * block either way, as the wall and post page decide (feed/service.ts). Otherwise drafts, removed posts, a child's
   * poem or a blocker's post could be liked by id and counted.
   */
  async readable(userId: string | null, type: TargetType, id: string, db: Executor = this.pool): Promise<boolean> {
    // the table is one of two literals, chosen by the type checked above it
    const table = type === 'library' ? 'library_posts' : 'image_posts';
    const res = await db.query(
      `SELECT 1 FROM ${table} p
        WHERE p.id = $1 AND p.status = 'published'
          AND ${writtenForSql('p.author_id', '$2::uuid')} AND ${notBlockedSql('p.author_id', '$2::uuid')}${type === 'library' ? ` AND ${linkedPostOpenSql('p', '$2::uuid')}` : ''}`,
      [id, userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  /**
   * Totals, the viewer's own state and the few reactions shown, for a page of posts in one query rather than one per card.
   * Faces come as public addresses, so only to those told whose they are (post-reactions.ts).
   */
  async forPosts(viewerId: string | null, type: TargetType, ids: readonly string[], publicUrl: PublicUrl = () => null): Promise<Map<string, Engagement>> {
    const unique = [...new Set(ids)];
    const out = new Map<string, Engagement>(unique.map((id) => [id, { ...NO_ENGAGEMENT }]));
    if (unique.length === 0) return out;
    const rows = await askOften<{ target_id: string; kind: EngagementKind | 'face'; mark: RojMark; n: number; mine: boolean; face_id: string | null; face_key: string | null }>(
      this.pool,
      // COALESCE because a signed-out viewer makes every `user_id = $3` NULL, and bool_or over only NULLs is NULL.
      `SELECT e.target_id, e.kind, ${markSql('e')} AS mark, count(*)::int AS n, COALESCE(bool_or(e.user_id = $3::uuid), false) AS mine, NULL::uuid AS face_id, NULL AS face_key
         FROM post_engagements e
        WHERE e.target_type = $1 AND e.target_id = ANY($2)
        GROUP BY 1, 2, 3
       UNION ALL
       SELECT s.target_id, 'face', s.mark, 0, s.mine, s.face_id, s.face_key FROM (${shownFacesSql('$1', '$2', '$3::uuid')}) s`,
      [type, unique, viewerId],
    );
    const others = new Map<string, Map<RojMark, number>>();
    const faces = new Map<string, RojReacted[]>();
    for (const r of rows.rows) {
      const e = out.get(r.target_id)!;
      // Each kind is named explicitly; an else branch would count any new kind as a bookmark.
      if (r.kind === 'like') {
        e.likes += r.n;
        if (r.mine) {
          e.liked = true;
          e.reaction = r.mark;
        }
        others.set(r.target_id, (others.get(r.target_id) ?? new Map<RojMark, number>()).set(r.mark, r.n - (r.mine ? 1 : 0)));
      } else if (r.kind === 'bookmark') {
        e.bookmarks = r.n;
        e.bookmarked = r.mine;
      } else if (r.kind === 'repost') {
        e.reposts = r.n;
        e.reposted = r.mine;
      } else if (r.kind === 'face') {
        const face = r.face_key === null ? null : publicUrl(r.face_key);
        if (r.mine) e.reactionFace = face;
        else faces.set(r.target_id, [...(faces.get(r.target_id) ?? []), { reaction: r.mark, face, faceId: r.face_id }]);
      }
    }
    for (const [id, marks] of others) {
      const e = out.get(id)!;
      e.reacted = { count: e.likes - (e.liked ? 1 : 0), latest: fewReacted(faces.get(id) ?? [], marks) };
    }
    return out;
  }

  /** What this person has liked or saved, newest first — pointers only. */
  async listFor(
    userId: string,
    kind: EngagementKind,
    limit: number,
    offset: number,
  ): Promise<EngagedRef[]> {
    const rows = await this.pool.query<{ target_type: TargetType; target_id: string; created_at: Date }>(
      `SELECT target_type, target_id, created_at
         FROM post_engagements
        WHERE user_id = $1 AND kind = $2
        ORDER BY created_at DESC
        LIMIT $3 OFFSET $4`,
      [userId, kind, limit, offset],
    );
    return rows.rows.map((r) => ({ targetType: r.target_type, targetId: r.target_id, at: r.created_at }));
  }

  /**
   * Drops everything pointing at a removed post. Reads start from live posts, so nothing depends on it, but leftover
   * rows would inflate someone's "liked" count.
   */
  async sweepOrphans(type: TargetType, id: string): Promise<void> {
    await this.pool.query(`DELETE FROM post_engagements WHERE target_type = $1 AND target_id = $2`, [type, id]);
  }
}
