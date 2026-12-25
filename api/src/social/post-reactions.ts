/**
 * Reactions on posts (shared/src/post-reactions.ts), kept on the row a like always was, so counts, the order of Home and an
 * app that knows only likes read on as before. The faces are the ones people keep for friends' days (roj/faces.ts).
 *
 * A post can be read by anybody, a face cannot: `namedReactorSql` is the one rule on who is told that somebody reacted, for
 * the few rounds on a post, for the list behind them and for a report about a face.
 */
import { LIKE_REACTION, POST_REACTED_SHOWN, POST_REACTORS_SHOWN, ROJ_NOW, type PostReactors, type RojMark, type RojReacted } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import type { Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { faceStateSql, reactedJoinSql } from '../roj/access.js';
import { FACE_SQL, type FaceRow, type FaceSpot } from '../roj/faces.js';
import { toPerson, toReacted, type PersonRow, type ReactedRow } from '../roj/items.js';
import { closedHereSql, notKnownAdultSql } from '../users/age.js';
import { unseenByOthersSql } from '../users/kind.js';
import type { EngagementService, TargetType } from './engagement-service.js';

/** SQL: the reaction on row `e`; a like without one stands for the first of the six. */
export const markSql = (e: string): string => `COALESCE(${e}.reaction, '${LIKE_REACTION}')`;

/** SQL: `viewer`'s friends, and the posts they wrote: each one read for the whole query, since a popular post has thousands of rows. */
const friendsSql = (viewer: string): string => `(SELECT CASE WHEN nf.user_lo = ${viewer} THEN nf.user_hi ELSE nf.user_lo END FROM friendships nf
                WHERE nf.status = 'accepted' AND (nf.user_lo = ${viewer} OR nf.user_hi = ${viewer}))`;
const wroteSql = (e: string, viewer: string): string => `((${e}.target_type, ${e}.target_id) IN (SELECT 'library', np.id FROM library_posts np WHERE np.author_id = ${viewer}
                UNION ALL SELECT 'image', ni.id FROM image_posts ni WHERE ni.author_id = ${viewer}))`;

/**
 * SQL: `viewer` is told that the person `u` reacted with row `e`: friends, and on the viewer's own post anybody, as long as
 * both are known adults. Never somebody blocked, suspended or gone, a child or a guest.
 */
export function namedReactorSql(e: string, u: string, viewer: string): string {
  return `(${u}.id <> ${viewer} AND ${u}.deleted_at IS NULL AND ${availableSql(u)} AND NOT ${unseenByOthersSql(u)}
       AND NOT ${closedHereSql(u, 'friends')} AND ${notBlockedSql(`${u}.id`, viewer)}
       AND (${u}.id IN ${friendsSql(viewer)}
            OR (NOT ${notKnownAdultSql(u)} AND ${wroteSql(e, viewer)} AND EXISTS (SELECT 1 FROM users nv WHERE nv.id = ${viewer} AND NOT ${notKnownAdultSql('nv')}))))`;
}

/** One row of `shownFacesSql`: a clear face on a post, the reader's own or one of the few others shown. */
export interface ShownFaceRow {
  target_id: string;
  mark: RojMark;
  mine: boolean;
  face_id: string;
  face_key: string;
}

/**
 * SQL: the clear faces on posts `ids` of `type` that `viewer` gets, as `ShownFaceRow`: their own, and the newest others. Who
 * is neither a friend nor on a post of the viewer's drops out first (OFFSET 0 keeps it first), before anything is asked per person.
 */
export const shownFacesSql = (type: string, ids: string, viewer: string): string => `
  SELECT t.target_id, t.mark, t.mine, t.face_id, t.face_key FROM (
    SELECT e.target_id, ${markSql('e')} AS mark, e.user_id = ${viewer} AS mine, f.id AS face_id, f.picture_key AS face_key,
           row_number() OVER (PARTITION BY e.target_id, e.user_id = ${viewer} ORDER BY e.created_at DESC, e.user_id) AS nth
      FROM (SELECT * FROM post_engagements p
             WHERE p.target_type = ${type} AND p.target_id = ANY(${ids}) AND p.kind = 'like' AND p.face_id IS NOT NULL
               AND (p.user_id = ${viewer} OR p.user_id IN ${friendsSql(viewer)} OR ${wroteSql('p', viewer)}) OFFSET 0) e
      JOIN roj_faces f ON f.id = e.face_id LEFT JOIN media_uploads m ON m.key = f.picture_key JOIN users u ON u.id = e.user_id
     WHERE ${faceStateSql('f', 'm')} = 'clear' AND (e.user_id = ${viewer} OR ${namedReactorSql('e', 'u', viewer)})) t
   WHERE t.nth <= ${POST_REACTED_SHOWN}`;

/**
 * The few rounds on a post: the faces first, then the emoji used most among the rest. One taken on the spot has no emoji to
 * stand for it, so without its face it is only counted.
 */
export function fewReacted(faces: readonly RojReacted[], others: ReadonlyMap<RojMark, number>): RojReacted[] {
  const shown = faces.slice(0, POST_REACTED_SHOWN);
  const left = [...others].map(([reaction, n]) => ({ reaction, n: n - shown.filter((f) => f.reaction === reaction).length }));
  const most = left.filter((m) => m.reaction !== ROJ_NOW && m.n > 0).sort((a, b) => b.n - a.n);
  return [...shown, ...most.slice(0, POST_REACTED_SHOWN - shown.length).map((m) => ({ reaction: m.reaction, face: null, faceId: null }))];
}

const noPost = (): AppError => new AppError('NOT_FOUND', 404, 'no such post');

/** A post somebody can read, as a place to react. Taking a reaction off is always theirs to do, so it asks nothing. */
export const postSpot = (engagement: EngagementService, type: TargetType, id: string): FaceSpot => ({
  nowFaces: async (db, userId) => {
    const res = await db.query<FaceRow>(
      `${FACE_SQL} JOIN post_engagements e ON e.face_id = f.id
        WHERE e.user_id = $1 AND e.target_type = $2 AND e.target_id = $3 AND e.kind = 'like' AND f.reaction = '${ROJ_NOW}'`,
      [userId, type, id],
    );
    return res.rows;
  },
  open: async (db, userId, emoji) => {
    if (emoji !== null && !(await engagement.readable(userId, type, id, db))) throw noPost();
  },
  put: async (db, userId, emoji, faceId) => {
    const at = [userId, type, id];
    if (emoji === null) {
      await db.query(`DELETE FROM post_engagements WHERE user_id = $1 AND target_type = $2 AND target_id = $3 AND kind = 'like'`, at);
      return;
    }
    await engagement.addWithin(db, userId, type, id, 'like');
    await db.query(`UPDATE post_engagements SET reaction = $4, face_id = $5 WHERE user_id = $1 AND target_type = $2 AND target_id = $3 AND kind = 'like'`, [
      ...at,
      emoji,
      faceId,
    ]);
  },
});

/** Who reacted, as far as the reader is told, the newest first, and how often each reaction was given; the reader is in neither. */
export async function reactorsOf(db: Executor, viewerId: string, type: TargetType, id: string, publicUrl: PublicUrl): Promise<PostReactors> {
  const people = await db.query<PersonRow & ReactedRow & { id: string; at: Date }>(
    `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, e.created_at AS at, shown.*
       FROM (SELECT user_id, target_type, target_id, created_at, face_id, ${markSql('p')} AS reaction
               FROM post_engagements p WHERE target_type = $2 AND target_id = $3 AND kind = 'like') e
       JOIN users u ON u.id = e.user_id ${reactedJoinSql('e', 'shown')}
      WHERE shown.reaction IS NOT NULL AND ${namedReactorSql('e', 'u', '$1::uuid')}
      ORDER BY e.created_at DESC, u.id LIMIT $4`,
    [viewerId, type, id, POST_REACTORS_SHOWN],
  );
  const marks = await db.query<{ reaction: RojMark; count: number }>(
    `SELECT ${markSql('e')} AS reaction, count(*)::int AS count FROM post_engagements e
      WHERE e.target_type = $2 AND e.target_id = $3 AND e.kind = 'like' AND e.user_id <> $1 GROUP BY 1 ORDER BY 2 DESC, 1`,
    [viewerId, type, id],
  );
  return {
    people: people.rows.map((p) => ({ user: toPerson(p.id, p, publicUrl), seenAt: p.at.toISOString(), reacted: toReacted(p, publicUrl) })),
    marks: marks.rows,
  };
}

/** Refuses anybody but the post's writer, as if there were no such post. */
export async function assertWrote(db: Executor, userId: string, type: TargetType, id: string): Promise<void> {
  const own = await db.query(`SELECT 1 FROM ${type === 'library' ? 'library_posts' : 'image_posts'} WHERE id = $1 AND author_id = $2`, [id, userId]);
  if (!own.rowCount) throw noPost();
}
