import { writtenForSql } from '../users/age.js';
import { notBlockedSql } from '../friends/blocked.js';
import type { TargetType } from '../social/engagement-service.js';
import { notQuietedSql } from './quiet.js';

/**
 * The wall's two tables read as one: the columns every wall query selects and each table's half of the wall for one
 * request, shared by the plain orders (service.ts) and For you (forYou.ts). Each half takes `$1` (section), `$2`
 * (the kind as stored) and `$5` (the reader, NULL when signed out), so every query numbers those three alike.
 */

export interface FeedRow {
  source: TargetType;
  id: string;
  author_id: string;
  subtype: string;
  title: string | null;
  body: string | null;
  /** an old picture post's picture; a written post's are looked up per page */
  media: string | null;
  meme: boolean;
  at: Date;
  view_count: number;
  comment_count: number;
}

/** A row of a page of the wall, with its time to the microsecond as text, which a cursor carries back exactly. */
export interface PagedRow extends FeedRow {
  at_key: string;
}

/** Enough of a post to fill a card; the rest is on the post's own page. */
export const EXCERPT_CHARS = 240;
/**
 * How much of a body the wall reads, since a card shows only its excerpt: room for the excerpt after runs of spaces and
 * line breaks collapse, and one character more, which says the body goes on. Postgres reads just that slice of a long story.
 */
export const BODY_READ_CHARS = EXCERPT_CHARS * 4;

/** The columns every wall query selects, in its UNION's order. */
export const COLUMNS = 'source, id, author_id, subtype, title, body, media, meme, at, view_count, comment_count';
export const LIBRARY_COLUMNS = `'library' AS source, l.id, l.author_id, l.type AS subtype, l.title, left(l.body, ${BODY_READ_CHARS + 1}) AS body,
           NULL::text AS media, l.is_meme AS meme, COALESCE(l.published_at, l.created_at) AS at,
           l.view_count, l.comment_count`;
export const IMAGE_COLUMNS = `'image', i.id, i.author_id, i.category, NULL, left(i.caption, ${BODY_READ_CHARS + 1}),
           i.image_media_id, i.category = 'meme', i.created_at, i.view_count, i.comment_count`;

/** A written post's time on the wall: when it was published. The wall index holds it (migration `wall-in-time-order`). */
export const LIBRARY_AT = 'COALESCE(l.published_at, l.created_at)';
export const IMAGE_AT = 'i.created_at';

/** A time column as text to the microsecond in UTC, read back exactly with `::timestamptz`. */
export const atKey = (column: string): string => `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** A written post with at least one picture. */
const HAS_PICTURES = 'EXISTS (SELECT 1 FROM library_post_media pm WHERE pm.post_id = l.id)';
/**
 * A written post with something drawn or stuck on its paper, which is written even without words. A sticker on the paper
 * is one not on a picture (`on`).
 */
const HAS_DRAWING = `(COALESCE(jsonb_array_length(l.decor->'strokes') > 0, false)
  OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(l.decor->'stickers', '[]'::jsonb)) s WHERE NOT s ? 'on'))`;

/**
 * The written half of the wall: published, in the section and kind asked for, shown to this reader, not by someone they
 * muted or a post they marked not interested (quiet.ts), and `extra`.
 */
export const libraryHalf = (extra = ''): string => `SELECT ${LIBRARY_COLUMNS}
      FROM library_posts l
     WHERE l.status = 'published'
       AND ($1 = 'all'
            -- the written half: words that are not a meme's caption, or a drawing, of one type if asked
            OR ($1 = 'gotin' AND (l.body <> '' OR ${HAS_DRAWING}) AND NOT l.is_meme AND ($2::text IS NULL OR l.type = $2))
            -- the pictured half: photos, or memes, or both
            OR ($1 = 'dimen' AND ${HAS_PICTURES} AND ($2::text IS NULL OR l.is_meme = ($2 = 'meme'))))
       AND ${writtenForSql('l.author_id', '$5::uuid')}
       AND ${notBlockedSql('l.author_id', '$5::uuid')}
       AND ${notQuietedSql('l', 'library', '$5::uuid')}${extra}`;

/** The old picture posts' half of the wall, on the same terms. */
export const imageHalf = (extra = ''): string => `SELECT ${IMAGE_COLUMNS}
      FROM image_posts i
     WHERE i.status = 'published'
       AND ($1 = 'all' OR $1 = 'dimen')
       AND ($2::text IS NULL OR i.category = $2)
       AND ${writtenForSql('i.author_id', '$5::uuid')}
       AND ${notBlockedSql('i.author_id', '$5::uuid')}
       AND ${notQuietedSql('i', 'image', '$5::uuid')}${extra}`;
