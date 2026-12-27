import type pg from 'pg';

/**
 * Someone's place among others, for their data export: the comments they wrote (voice notes as links), the tags on
 * their profile with the sensitive ones, whom they follow and who follows them, who mentioned them and whom they did, whom they
 * blocked, the posts Home has shown them, and their poll votes. Others appear by handle and display name only. Who blocked them is left out, since a block is there to keep that person away.
 */

/** Comments an export holds of each kind, newest first; `complete` says whether that was all of them. */
export const EXPORT_COMMENTS_MAX = 10_000;

type Executor = Pick<pg.Pool, 'query'>;

export async function exportSocial(
  db: Executor,
  userId: string,
  publicUrl: (key: string) => string | null,
  max: number = EXPORT_COMMENTS_MAX,
): Promise<Record<string, unknown>> {
  const q = async (sql: string, params: unknown[] = [userId]) => (await db.query(sql, params)).rows;
  const library = await db.query<{ audio_media_id: string | null } & Record<string, unknown>>(
    `SELECT c.post_id, p.title AS post_title, c.parent_comment_id, c.body, c.sticker, c.audio_media_id, c.status, c.created_at, c.updated_at
       FROM library_comments c LEFT JOIN library_posts p ON p.id = c.post_id
      WHERE c.author_id = $1 ORDER BY c.created_at DESC LIMIT $2`,
    [userId, max + 1],
  );
  const pictures = await q(
    `SELECT post_id, parent_comment_id, body, sticker, status, created_at, updated_at
       FROM image_comments WHERE author_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [userId, max + 1],
  );
  return {
    comments: {
      complete: library.rows.length <= max && pictures.length <= max,
      onPosts: library.rows.slice(0, max).map(({ audio_media_id, ...c }) => ({ ...c, voiceNoteUrl: audio_media_id ? publicUrl(audio_media_id) : null })),
      onPictures: pictures.slice(0, max),
    },
    // Every tag, sensitive ones included, with whether it shows on the profile.
    tags: await q(
      `SELECT t.key, t.label, t.category, t.sensitive, ut.value, ut.displayed, ut.source, ut.granted_at
         FROM user_tags ut JOIN tags t ON t.id = ut.tag_id WHERE ut.user_id = $1 ORDER BY ut.granted_at`,
    ),
    // Two who follow each other are friends. Since when is told for each way, and one the app keeps from a minor is told here.
    following: await q(
      `SELECT o.username AS handle, o.display_name, f.status = 'accepted' AS friends,
              f.status = 'accepted' OR f.requested_by = $1 AS i_follow, f.status = 'accepted' OR f.requested_by <> $1 AS follows_me,
              f.created_at AS since, f.responded_at AS friends_since
         FROM friendships f JOIN users o ON o.id = CASE WHEN f.user_lo = $1 THEN f.user_hi ELSE f.user_lo END
        WHERE f.user_lo = $1 OR f.user_hi = $1 ORDER BY f.created_at`,
    ),
    // Whom they asked to follow, and who asked them. That one was declined is said only to whoever declined it.
    follow_requests: await q(
      `SELECT q.from_id = $1 AS from_me, o.username AS handle, o.display_name, q.created_at,
              CASE WHEN q.to_id = $1 THEN q.declined_at END AS declined_at, CASE WHEN q.from_id = $1 THEN q.withdrawn_at END AS withdrawn_at
         FROM follow_requests q JOIN users o ON o.id = CASE WHEN q.from_id = $1 THEN q.to_id ELSE q.from_id END
        WHERE q.from_id = $1 OR (q.to_id = $1 AND q.withdrawn_at IS NULL) ORDER BY q.created_at`,
    ),
    blocked: await q(
      `SELECT o.username AS handle, o.display_name, b.created_at
         FROM blocks b JOIN users o ON o.id = b.blocked_id WHERE b.blocker_id = $1 ORDER BY b.created_at`,
    ),
    // Where somebody called them by name, and whom they called; one they took their name out of says since when.
    mentions: await q(
      `SELECT m.by_id = $1 AS by_me, o.username AS handle, o.display_name, m.name AS written_as,
              CASE WHEN m.bio_of IS NOT NULL THEN 'bio' WHEN COALESCE(m.post_id, m.image_id) IS NOT NULL THEN 'post'
                   WHEN COALESCE(m.comment_id, m.image_comment_id) IS NOT NULL THEN 'comment' ELSE 'message' END AS place,
              m.created_at, m.gone_at AS taken_out_at
         FROM mentions m JOIN users o ON o.id = CASE WHEN m.by_id = $1 THEN m.user_id ELSE m.by_id END
        WHERE m.by_id = $1 OR m.user_id = $1 ORDER BY m.created_at DESC LIMIT $2`,
      [userId, max],
    ),
    muted: await q(
      `SELECT o.username AS handle, o.display_name, m.created_at
         FROM muted_users m JOIN users o ON o.id = m.muted_id WHERE m.user_id = $1 ORDER BY m.created_at`,
    ),
    lessFrom: await q(
      `SELECT o.username AS handle, o.display_name, m.created_at
         FROM less_from m JOIN users o ON o.id = m.author_id WHERE m.user_id = $1 ORDER BY m.created_at`,
    ),
    notInterested: await q(
      `SELECT target_type, target_id, created_at FROM posts_not_interested WHERE user_id = $1 ORDER BY created_at`,
    ),
    favouriteStickers: await q(`SELECT kind, created_at FROM favourite_stickers WHERE user_id = $1 ORDER BY created_at`),
    // The backgrounds they put on chats, a photo of their own with its address.
    chatBackgrounds: await q(
      `SELECT b.look, b.photo_key, COALESCE(g.name, u.username) AS chat, b.created_at
         FROM chat_backgrounds b LEFT JOIN users u ON b.group_id IS NULL AND u.id = CASE WHEN b.user_lo = $1 THEN b.user_hi ELSE b.user_lo END LEFT JOIN groups g ON g.id = b.group_id
        WHERE b.set_by = $1 ORDER BY b.created_at`,
    ),
    homeSeen: await q(`SELECT to_char(day, 'YYYY-MM-DD') AS day, posts FROM home_seen WHERE user_id = $1 ORDER BY day`),
    // Each vote with the words of the choice, since a choice's number means nothing outside its poll.
    pollVotes: await q(
      `SELECT v.post_id, p.choices[v.choice + 1] AS choice, v.created_at
         FROM post_poll_votes v JOIN post_polls p ON p.post_id = v.post_id WHERE v.user_id = $1 ORDER BY v.created_at`,
    ),
  };
}
