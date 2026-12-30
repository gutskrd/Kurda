import { isShortWord, type PostTag } from '@kurda/shared';
import { readableSql } from '../library/readable.js';
import { postVoicesSql } from '../media/postMedia.js';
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
  /** who else made a post several people made together (joint/service.ts) */
  made_with: string[] | null;
  subtype: string;
  title: string | null;
  /** the opening of its words; for Home, that of each of its pages, with their breaks */
  body: string | null;
  /** how many pages its text is written over */
  pages: number;
  /** an old picture post's picture; a written post's are looked up per page */
  media: string | null;
  meme: boolean;
  /** what a written post is about (shared post-tags.ts) */
  tags: string[];
  at: Date;
  view_count: number;
  comment_count: number;
  /** the reader's friends who reposted it, the latest first; read for Home alone (homePlan.ts) */
  reposted_by?: string[];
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
export const COLUMNS = 'source, id, author_id, made_with, subtype, title, body, pages, media, meme, tags, at, view_count, comment_count';
/** As much of a written post's words as its card shows: the first page's. Home turns the pages, so it reads the opening of each. */
const openingSql = (read: number): string =>
  read === BODY_READ_CHARS
    ? `left(l.body, ${read + 1})`
    : `CASE WHEN l.pages = 1 THEN left(l.body, ${read + 1}) ELSE (
             SELECT string_agg(left(p.words, ${read + 1}), E'\\f' ORDER BY p.nth) FROM unnest(string_to_array(l.body, E'\\f')) WITH ORDINALITY AS p(words, nth)) END`;
const libraryColumns = (read: number): string => `'library' AS source, l.id, l.author_id, l.made_with, l.type AS subtype, l.title, ${openingSql(read)} AS body, l.pages,
           NULL::text AS media, l.is_meme AS meme, l.tags, COALESCE(l.published_at, l.created_at) AS at,
           l.view_count, l.comment_count`;
const imageColumns = (read: number): string => `'image' AS source, i.id, i.author_id, NULL::uuid[] AS made_with, i.category AS subtype, NULL::text AS title, left(i.caption, ${read + 1}) AS body, 1::smallint AS pages,
           i.image_media_id AS media, i.category = 'meme' AS meme, '{}'::text[] AS tags, i.created_at AS at, i.view_count, i.comment_count`;
export const LIBRARY_COLUMNS = libraryColumns(BODY_READ_CHARS);
export const IMAGE_COLUMNS = imageColumns(BODY_READ_CHARS);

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
 * The posts of `from` that are published and pass `rules`. Where the newest of a stretch of time are wanted, `among` names
 * the stretch, and the rules are asked of one post at a time: Postgres takes each rule to turn away half of what it
 * meets, so it would expect next to nothing to be left, and read and sort the whole stretch instead of stopping at enough.
 */
const ruled = (from: string, post: string, rules: string, among: string): string => `FROM ${from} ${post}${
  among
    ? ` CROSS JOIN LATERAL (SELECT 1 WHERE ${rules} OFFSET 0) passes
     WHERE ${post}.status = 'published'${among}`
    : `
     WHERE ${post}.status = 'published'
       AND ${rules}`
}`;

/**
 * The written half of the wall: published, in the section and kind asked for, shown to this reader, not by someone they
 * muted or a post they marked not interested (quiet.ts), and `extra`. `read` is how much of each body to read, `among`
 * the stretch of time whose newest are wanted (`ruled`).
 */
export const libraryHalf = (extra = '', read = BODY_READ_CHARS, among = ''): string => `SELECT ${libraryColumns(read)}
      ${ruled('library_posts', 'l', `($1 = 'all'
            -- the written half: words that are not a meme's caption, a drawing or a voice, of one type if asked
            OR ($1 = 'gotin' AND (l.body <> '' OR EXISTS (SELECT 1 FROM ${postVoicesSql('l')} s) OR ${HAS_DRAWING}) AND NOT l.is_meme AND ($2::text IS NULL OR l.type = $2))
            -- the pictured half: photos, or memes, or both
            OR ($1 = 'dimen' AND ${HAS_PICTURES} AND ($2::text IS NULL OR l.is_meme = ($2 = 'meme'))))
       AND ${readableSql('l', '$5::uuid')}
       AND ${notQuietedSql('l', 'library', '$5::uuid')}${extra}`, among)}`;

/** The old picture posts' half of the wall, on the same terms. */
export const imageHalf = (extra = '', read = BODY_READ_CHARS, among = ''): string => `SELECT ${imageColumns(read)}
      ${ruled('image_posts', 'i', `($1 = 'all' OR $1 = 'dimen')
       AND ($2::text IS NULL OR i.category = $2)
       AND ${writtenForSql('i.author_id', '$5::uuid')}
       AND ${notBlockedSql('i.author_id', '$5::uuid')}
       AND ${notQuietedSql('i', 'image', '$5::uuid')}${extra}`, among)}`;

const carries = (tag: PostTag): string => `l.tags @> ARRAY['${tag}'] AND l.tags <> '{}'`;

/** What the written post `l` is found under: its own tags, and Poems for one written as a poem. */
export const FOUND_UNDER = `CASE WHEN l.type = 'poem' AND NOT l.tags @> ARRAY['poem'] THEN l.tags || ARRAY['poem'] ELSE l.tags END`;

/**
 * For each half's `extra`: only posts with this tag, which old picture posts have none of. The tag is a literal of the
 * shared list, so Postgres can choose between the tag's own index and the wall's.
 */
export const taggedSql = (tag: PostTag | null | undefined): { library: string; image: string } =>
  tag ? { library: `\n       AND ${tag === 'poem' ? `(${carries(tag)} OR l.type = 'poem')` : carries(tag)}`, image: '\n       AND false' } : { library: '', image: '' };

/**
 * For each half's `extra`: only posts with every one of these words, which the query takes as its parameters from `$first`
 * on. A post keeps its title and opening words as they are compared (`words_key`, migration `search-in-posts`). A word of one
 * or two letters has to stand by itself. `search_key` leaves no sign LIKE would read as its own.
 */
export const foundSql = (words: readonly string[], first: number): { library: string; image: string } => {
  const all = (held: string): string =>
    words
      .map((word, i) => {
        const key = `search_key($${first + i}::text)`;
        return `\n       AND ${held} LIKE ${isShortWord(word) ? `'% ' || ${key} || ' %'` : `'%' || ${key} || '%'`}`;
      })
      .join('');
  return { library: all('l.words_key'), image: all('i.words_key') };
};

/** The ids of `reader`'s friends, from their own few friendships rather than a look at each author's. */
export const friendIdsSql = (reader: string): string => `SELECT CASE WHEN fr.user_lo = ${reader} THEN fr.user_hi ELSE fr.user_lo END FROM friendships fr
                       WHERE fr.status = 'accepted' AND (fr.user_lo = ${reader} OR fr.user_hi = ${reader})`;

/** Everybody the reader follows, their friends among them (friends/pair.ts), for `IN (…)`. */
export const followedIdsSql = (reader: string): string => `SELECT CASE WHEN fw.user_lo = ${reader} THEN fw.user_hi ELSE fw.user_lo END FROM friendships fw
                       WHERE (fw.user_lo = ${reader} OR fw.user_hi = ${reader}) AND (fw.status = 'accepted' OR fw.requested_by = ${reader})`;

/** For a half's `extra`: only what the reader and the people they follow wrote. */
export const byFollowedSql = (author: string): string => `
       AND ${author} IN (SELECT $5::uuid UNION ALL
                      ${followedIdsSql('$5::uuid')})`;

/**
 * For the written half's `extra`: what somebody the reader follows made with a person they do not. A half of its own beside
 * `byFollowedSql`, so that each is read by its own index.
 */
export const byFollowedMakersSql = `
       AND l.made_with && ARRAY(${followedIdsSql('$5::uuid')})
       AND l.author_id <> $5::uuid AND l.author_id NOT IN (${followedIdsSql('$5::uuid')})`;
