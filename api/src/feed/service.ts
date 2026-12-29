import type pg from 'pg';
import {
  FEED_PERIOD_DAYS,
  cleanPostTags,
  isPlainDecor,
  mixedPages,
  moveStickers,
  pagesWith,
  sortRanks,
  type FeedImage,
  type FeedPeriod,
  type FeedSort,
  splitPages,
  writtenPages,
  type LetterDecor,
  type Mention,
  type PostGifts,
  type PostTag,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { loadAuthors, unknownAuthor, type Author } from '../social/authors.js';
import { inPostSql, postOpenSql } from '../library/readable.js';
import { isNotKnownAdultUser, writtenForSql } from '../users/age.js';
import { notBlockedSql } from '../friends/blocked.js';
import { postGiftsFor } from '../gifts/posts.js';
import { readableCommentCounts } from '../social/comment-counts.js';
import { mentionsIn } from '../social/mentions.js';
import { pictureStateSql } from '../media/postMedia.js';
import { smallUrl } from '../media/storage.js';
import { othersFirstSql } from '../library/first-posts.js';
import { OPEN_ANSWERS, answerRuleColumnsSql, answersFrom, type AnswerRuleRow, type PostAnswers } from '../library/answers.js';
import { encodeCursor, type FeedCursor } from './cursor.js';
import { EDGE_SQL, LAST_ID, RANKED_SQL, WINDOW_DAYS, WINDOW_MAX, spreadAuthors } from './forYou.js';
import {
  BODY_READ_CHARS,
  COLUMNS,
  EXCERPT_CHARS,
  IMAGE_AT,
  IMAGE_COLUMNS,
  LIBRARY_AT,
  LIBRARY_COLUMNS,
  atKey,
  byFollowedMakersSql,
  byFollowedSql,
  imageHalf,
  libraryHalf,
  foundSql,
  taggedSql,
  type FeedRow,
  type PagedRow,
} from './wallSql.js';
import {
  EngagementService,
  NO_ENGAGEMENT,
  type Engagement,
  type EngagementKind,
  type TargetType,
} from '../social/engagement-service.js';

/**
 * One wall for stories, poems and pictures. Every query applies the library's rule that what a minor posts is shown
 * only to them and their friends (users/age.ts `writtenForSql`), since a byline on any card would be a way to find
 * a minor, and hides anything by someone with a block between them and the reader, in either direction
 * (friends/blocked.ts).
 */

/**
 * The wall's two halves and their kinds. Gotin is what people write and Dîmen what they photograph or make; pick a
 * half, then narrow it, with `all` meaning no narrowing at either level. The halves are about what a post has, not
 * its table: Gotin is posts with words or a drawing on their paper (a meme's words are its caption, so not memes), Dîmen
 * is posts with pictures, and a photo with a paragraph is in both. Photos (wene) are pictured posts not marked as memes;
 * Memes (mim) are.
 */
export const FEED_SECTIONS = ['all', 'gotin', 'dimen'] as const;
export type FeedSection = (typeof FEED_SECTIONS)[number];

/** The written kinds, and the picture kinds, as the database stores them. */
const GOTIN_KINDS = { gotin: 'gotin', cirok: 'story', helbest: 'poem' } as const;
const DIMEN_KINDS = { wene: 'image', mim: 'meme' } as const;

export const FEED_KINDS = ['all', ...Object.keys(GOTIN_KINDS), ...Object.keys(DIMEN_KINDS)] as const;
export type FeedKind = (typeof FEED_KINDS)[number];

export function isFeedSection(v: string): v is FeedSection {
  return (FEED_SECTIONS as readonly string[]).includes(v);
}
export function isFeedKind(v: string): v is FeedKind {
  return (FEED_KINDS as readonly string[]).includes(v);
}

/**
 * Which half a kind belongs to and its database name. A kind implies its half, so helbest inside Dîmen is reported
 * as a contradiction rather than an empty result.
 */
export function resolveKind(
  section: FeedSection,
  kind: FeedKind,
): { ok: true; section: FeedSection; dbType: string | null } | { ok: false } {
  if (kind === 'all') return { ok: true, section, dbType: null };

  const written = (GOTIN_KINDS as Record<string, string>)[kind];
  if (written) return section === 'dimen' ? { ok: false } : { ok: true, section: 'gotin', dbType: written };

  const pictured = (DIMEN_KINDS as Record<string, string>)[kind];
  if (pictured) return section === 'gotin' ? { ok: false } : { ok: true, section: 'dimen', dbType: pictured };

  return { ok: false };
}

/** The filter's name for a kind as homePlan.ts `KIND` gives it: a pictured one already, or a written post's type. */
export function kindOfPost(kind: string): string {
  return Object.entries(GOTIN_KINDS).find(([, type]) => type === kind)?.[0] ?? kind;
}

/** A wall card, with its poll, reply rule and quoted post as this reader may see them. */
export interface FeedItem extends PostAnswers {
  /** unique across both tables, since two ids could collide in principle */
  key: string;
  /** `library` for every new post, pictures or not — the installed apps open those already */
  targetType: TargetType;
  id: string;
  /** a written post's type, or an old picture post's category */
  kind: 'gotin' | 'story' | 'poem' | 'image' | 'meme';
  author: Author;
  /** who else made it, for a post several people made together, in the order they came */
  makers?: Author[];
  /** stories and poems have one; a picture's caption is its body */
  title: string | null;
  /** the text, trimmed for a card, its first page's when it has several — the full thing lives on the post's page */
  excerpt: string | null;
  /** how many pages it is written over, when more than one */
  pages?: number;
  /** whom the title and the excerpt may mention, as this reader may see them; absent when nobody */
  mentions?: Mention[];
  /** The first picture, for apps installed before posts could have several. */
  imageUrl: string | null;
  /** the first picture's alt text — what a screen reader says for `imageUrl` */
  imageAlt: string | null;
  /** every picture others may see, in order: the slideshow, with a picture taken down left out */
  images: FeedImage[];
  /** marked as a meme: an old meme, or a written post with pictures marked so */
  meme: boolean;
  /** what it is about, when its writer said */
  tags?: PostTag[];
  /** the paper, face, drawing and notes a written post is on; null on plain paper and for old picture posts */
  decor: LetterDecor | null;
  href: string;
  viewCount: number;
  commentCount: number;
  engagement: Engagement;
  /** the gifts given onto it, as a small row with a count */
  gifts: PostGifts;
  at: Date;
  /** somebody else's first post, not long ago: the apps ask readers to answer it */
  firstPost?: true;
  /** on Home: the reader's friends who reposted it, the latest first, REPOSTERS_SHOWN at most, and how many there are */
  repostedBy?: { people: Author[]; count: number };
}

/** How many friends' faces stand over a post they reposted. */
const REPOSTERS_SHOWN = 3;
const repostersOf = (r: FeedRow): string[] => r.reposted_by?.slice(0, REPOSTERS_SHOWN) ?? [];


/** Each plain order's sort. All end on the post's time and id, so ties keep the same order on every page. */
const ORDER: Record<Exclude<FeedSort, 'foryou'>, string> = {
  newest: 'at DESC, id DESC',
  oldest: 'at ASC, id ASC',
  popular: 'score DESC, at DESC, id DESC',
  discussed: 'comment_count DESC, at DESC, id DESC',
};

/** "Most popular": hearts and reposts, one per person, plus comments; computed only when the wall is ranked by it. */
const POPULARITY = `(SELECT count(*) FROM post_engagements e
                      WHERE e.target_type = wall.source AND e.target_id = wall.id
                        AND e.kind IN ('like', 'repost'))::int + wall.comment_count`;

/**
 * The two time orders per table, as the wall indexes hold them (migration `wall-in-time-order`). Ordered by these,
 * each half of the wall reads no further than the page's end instead of sorting every post.
 */
const HALF_ORDER: Partial<Record<FeedSort, { library: string; image: string }>> = {
  newest: { library: `${LIBRARY_AT} DESC, l.id DESC`, image: `${IMAGE_AT} DESC, i.id DESC` },
  oldest: { library: `${LIBRARY_AT} ASC, l.id ASC`, image: `${IMAGE_AT} ASC, i.id ASC` },
};

/** Where a time cursor goes on in each time order: past its post, `$7` its time and `$8` its id. */
const PAST: Partial<Record<FeedSort, { library: string; image: string }>> = {
  newest: { library: `(${LIBRARY_AT}, l.id) < ($7::timestamptz, $8::uuid)`, image: `(${IMAGE_AT}, i.id) < ($7::timestamptz, $8::uuid)` },
  oldest: { library: `(${LIBRARY_AT}, l.id) > ($7::timestamptz, $8::uuid)`, image: `(${IMAGE_AT}, i.id) > ($7::timestamptz, $8::uuid)` },
};
const past = (cond: string | undefined): string => (cond ? `\n       AND ($7::timestamptz IS NULL OR ${cond})` : '');

/** One half of the wall, cut at the page's end when the wall is in time order; a ranked wall needs every row. */
const half = (select: string, order: string | undefined): string =>
  order ? `(${select}\n     ORDER BY ${order} LIMIT ($3::int + $4::int))` : select;

/**
 * Both tables in one shape and one ordering. A UNION, because paging a merge done in code needs over-fetching both
 * sides to find the boundary. The order is one of four fixed strings, `$6` is how far back a ranked wall looks (null for
 * all time, and always for the time orders, whose halves are cut at the page's end), and a time order goes on past a
 * cursor's post (`$7`, `$8`) or an offset (`$4`), which builds from before cursors send. `followed` leaves only what the
 * reader and the people they follow wrote, `tag` only what has it, `words` only what holds them all (after the time orders'
 * own parameters), and `read` is how much of each body to read.
 */
const WORDS_FROM = 9;
const feedSql = (sort: Exclude<FeedSort, 'foryou'>, { followed = false, bodyChars: read = BODY_READ_CHARS, tag, words = [] }: Pick<WallAsked, 'followed' | 'bodyChars' | 'tag' | 'words'>): string => {
  const [tagged, found] = [taggedSql(tag), foundSql(words, WORDS_FROM)];
  return `
  SELECT ${COLUMNS}, ${atKey('at')} AS at_key FROM (
    SELECT wall.*, ${sort === 'popular' ? POPULARITY : '0'} AS score FROM (
    ${half(libraryHalf(past(PAST[sort]?.library) + (followed ? byFollowedSql('l.author_id') : '') + tagged.library + found.library, read), HALF_ORDER[sort]?.library)}
${followed ? `    UNION ALL\n    ${half(libraryHalf(past(PAST[sort]?.library) + byFollowedMakersSql + tagged.library + found.library, read), HALF_ORDER[sort]?.library)}\n` : ''}    UNION ALL
    ${half(imageHalf(past(PAST[sort]?.image) + (followed ? byFollowedSql('i.author_id') : '') + tagged.image + found.image, read), HALF_ORDER[sort]?.image)}
    ) AS wall
     WHERE ($6::timestamptz IS NULL OR wall.at >= $6::timestamptz)
  ) AS ranked
  ORDER BY ${Object.hasOwn(ORDER, sort) ? ORDER[sort] : ORDER.newest}
  LIMIT $3 OFFSET $4`;
};

/** The wall's shape for a known set of posts; the caller restores the order they were saved in. */
const BY_IDS_SQL = `
  SELECT ${COLUMNS} FROM (
    SELECT ${LIBRARY_COLUMNS}
      FROM library_posts l
     WHERE l.status = 'published' AND l.id = ANY($1) AND ${writtenForSql('l.author_id', '$3::uuid')}
       AND ${notBlockedSql('l.author_id', '$3::uuid')} AND ${postOpenSql('l', '$3::uuid')}
    UNION ALL
    SELECT ${IMAGE_COLUMNS}
      FROM image_posts i
     WHERE i.status = 'published' AND i.id = ANY($2) AND ${writtenForSql('i.author_id', '$3::uuid')}
       AND ${notBlockedSql('i.author_id', '$3::uuid')}
  ) AS chosen`;

/** Everything one person published, newest first, ordered and paged in SQL across both tables. */
/** The two halves of what somebody posted, as a profile parts them: what opens on a photo, and what opens on words. */
export const POST_HALVES = ['photos', 'notes'] as const;
export type PostHalf = (typeof POST_HALVES)[number];

/** Whether a written post opens on a photo: it has one, and its words are not the side in front (shared `postSides`). */
const OPENS_ON_PHOTO_SQL = `(EXISTS (SELECT 1 FROM library_post_media m WHERE m.post_id = l.id)
  AND NOT (l.decor->'sides'->>'front' IS NOT DISTINCT FROM 'words' AND COALESCE(NULLIF(btrim(l.title), ''), btrim(l.body), '') <> ''))`;

const BY_AUTHOR_SQL = `
  SELECT ${COLUMNS} FROM (
    SELECT ${LIBRARY_COLUMNS}
      FROM library_posts l
     WHERE l.status = 'published' AND ${inPostSql('l', '$1::uuid')} AND ${writtenForSql('l.author_id', '$4::uuid')}
       AND ${notBlockedSql('l.author_id', '$4::uuid')} AND ${postOpenSql('l', '$4::uuid')}
       AND ($5::text IS NULL OR ${OPENS_ON_PHOTO_SQL} = ($5 = 'photos'))
    UNION ALL
    SELECT ${IMAGE_COLUMNS}
      FROM image_posts i
     WHERE i.status = 'published' AND i.author_id = $1 AND ${writtenForSql('i.author_id', '$4::uuid')}
       AND ${notBlockedSql('i.author_id', '$4::uuid')} AND ($5::text IS NULL OR $5 = 'photos')
  ) AS mine
  ORDER BY at DESC, id DESC
  LIMIT $2 OFFSET $3`;

export interface FeedPageOptions {
  section?: FeedSection;
  kind?: FeedKind;
  /** newest first unless asked otherwise */
  sort?: FeedSort;
  /** how far back a ranked wall looks; the other orders read everything */
  period?: FeedPeriod;
  limit?: number;
  offset?: number;
  /** where the page before ended (cursor.ts), checked against the order by the route */
  cursor?: FeedCursor | null;
  publicUrl?: PublicUrl;
  /** for tests: the moment a range is counted back from, and For you scores as of */
  now?: Date;
  /**
   * The wall ends with For you's last days, newest first, where a country asks that of a younger teen's wall
   * (shared/src/country-rules.ts `feedEnds`); the route passes newest with it.
   */
  endsRecent?: boolean;
  /** only what the reader and the people they follow wrote, in every order but For you: Home's Following side (home.ts) */
  followed?: boolean;
  /** only posts with this tag, in every order but For you: the Community grid narrowed to one (home.ts) */
  tag?: PostTag | null;
  /** only posts with all of these words, newest first whatever order is asked for (shared post-search.ts) */
  words?: readonly string[];
  /** how much of each body to read, when a card's excerpt is not enough */
  bodyChars?: number;
}

export interface FeedPage {
  items: FeedItem[];
  next: string | null;
  olderFrom: number | null;
}

/** The posts of a page as they are read, before what makes them cards. */
export interface FeedRows {
  rows: PagedRow[];
  next: FeedCursor | null;
  olderFrom: number | null;
}

/** The wall one request reads: its half, its kind as stored, and who is reading. */
interface WallAsked {
  section: FeedSection;
  dbType: string | null;
  viewerId: string | null;
  followed?: boolean;
  tag?: PostTag | null;
  words?: readonly string[];
  bodyChars?: number;
}

/** A time cursor past a page's last post. */
const pastLast = (rows: readonly PagedRow[]): FeedCursor => {
  const last = rows[rows.length - 1]!;
  return { k: 't', at: last.at_key, id: last.id };
};

export class FeedService {
  private readonly engagement: EngagementService;

  constructor(private readonly pool: pg.Pool) {
    this.engagement = new EngagementService(pool);
  }

  /**
   * One page of the wall and where the next starts (`next`, null at the wall's end). `olderFrom` is where on this page
   * For you's last days end and the older posts begin, for the apps' "all caught up" line; null when that is not here.
   * A reader not known to be an adult, whose wall opens newest first, is given the same line there (`recentEnd`).
   * Builds from before cursors send an offset instead, which every order but For you still follows.
   */
  async page(viewerId: string | null, opts: FeedPageOptions = {}): Promise<FeedPage | null> {
    const read = await this.read(viewerId, opts);
    if (!read) return null;
    const newest = (opts.sort ?? 'newest') === 'newest' && !opts.endsRecent;
    const after = opts.cursor?.k === 't' ? opts.cursor : null;
    const olderFrom = newest && viewerId ? await this.recentEnd(read.rows, after, viewerId, opts.now ?? new Date()) : read.olderFrom;
    return { items: await this.cards(read.rows, viewerId, opts.publicUrl ?? (() => null)), next: read.next && encodeCursor(read.next), olderFrom };
  }

  /** The posts of one page, as `page` gives them but not yet cards; null for a kind that cannot be in its half. */
  async read(viewerId: string | null, opts: FeedPageOptions = {}): Promise<FeedRows | null> {
    const resolved = resolveKind(opts.section ?? 'all', opts.kind ?? 'all');
    // A kind that cannot be in the half asked for is a contradiction, not an empty wall.
    if (!resolved.ok) return null;

    const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
    const offset = Math.max(0, opts.offset ?? 0);
    const sort = opts.words?.length ? 'newest' : (opts.sort ?? 'newest');
    const cursor = opts.cursor ?? null;
    const wall: WallAsked = { section: resolved.section, dbType: resolved.dbType, viewerId, followed: opts.followed, tag: opts.tag, words: opts.words, bodyChars: opts.bodyChars };

    let rows: PagedRow[];
    let next: FeedCursor | null;
    let olderFrom: number | null = null;
    if (sort === 'foryou') {
      ({ rows, next, olderFrom } = await this.forYou(wall, limit, cursor, opts.now ?? new Date()));
    } else if (sortRanks(sort)) {
      const from = cursor?.k === 'n' ? cursor.n : offset;
      const period = opts.period ?? 'all';
      const since = period === 'all' ? null : new Date((opts.now ?? new Date()).getTime() - FEED_PERIOD_DAYS[period] * 86_400_000);
      rows = (await this.pool.query<PagedRow>(feedSql(sort, wall), [wall.section, wall.dbType, limit, from, viewerId, since])).rows;
      next = rows.length === limit ? { k: 'n', n: from + rows.length } : null;
    } else {
      const after = cursor?.k === 't' ? cursor : null;
      rows = await this.inTime(sort, wall, limit, after, cursor ? 0 : offset);
      next = rows.length === limit ? pastLast(rows) : null;
      if (opts.endsRecent) {
        const since = new Date((opts.now ?? new Date()).getTime() - WINDOW_DAYS * 86_400_000).toISOString().replace('Z', '000Z');
        const end = rows.findIndex((r) => r.at_key <= since);
        if (end >= 0) [rows, next] = [rows.slice(0, end), null];
      }
    }
    return { rows, next, olderFrom };
  }

  /**
   * Where on a page of the newest-first wall the posts of For you's last days end, for a reader not known to be an
   * adult, whom the apps ask to rest there; null for anyone else, and when the end is not on this page.
   */
  private async recentEnd(rows: readonly PagedRow[], after: { at: string } | null, viewerId: string, now: Date): Promise<number | null> {
    // A post's time key carries microseconds, so the window's start is written to the same length to compare as text.
    const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000).toISOString().replace('Z', '000Z');
    const at = rows.findIndex((r) => r.at_key <= since);
    // With nothing recent before it, on this page or the one before, there is nothing to be caught up on.
    if (at < 0 || (at === 0 && !(after && after.at > since))) return null;
    return (await isNotKnownAdultUser(this.pool, viewerId)) ? at : null;
  }

  /** The posts of one page, for callers that page by offset alone. */
  async list(viewerId: string | null, opts: FeedPageOptions = {}): Promise<FeedItem[] | null> {
    return (await this.page(viewerId, opts))?.items ?? null;
  }

  /**
   * For you (forYou.ts): the last days' posts best first, then from where they end everything older, newest first.
   * A first page scores as of now; every later page as of that same moment, which its cursor carries.
   */
  private async forYou(
    wall: WallAsked,
    limit: number,
    cursor: FeedCursor | null,
    now: Date,
  ): Promise<{ rows: PagedRow[]; next: FeedCursor | null; olderFrom: number | null }> {
    if (cursor?.k === 't') {
      const rows = await this.inTime('newest', wall, limit, cursor, 0);
      return { rows, next: rows.length === limit ? pastLast(rows) : null, olderFrom: null };
    }
    const ranks = cursor?.k === 'r' ? cursor : null;
    const as = ranks?.as ?? now.toISOString();
    const since = new Date(Date.parse(as) - WINDOW_DAYS * 86_400_000).toISOString();
    const ranked = (
      await this.pool.query<PagedRow & { score: number }>(RANKED_SQL, [
        wall.section, wall.dbType, limit, as, wall.viewerId, since, ranks?.s ?? null, ranks?.id ?? null,
      ])
    ).rows;
    if (ranked.length === limit) {
      const last = ranked[ranked.length - 1]!;
      return { rows: spreadAuthors(ranked), next: { k: 'r', as, s: last.score, id: last.id }, olderFrom: null };
    }

    // The last days have run out on this page. When the window was full it ended at its oldest post, not its start.
    const edge = (
      await this.pool.query<{ at_key: string; id: string; full: boolean }>(EDGE_SQL, [wall.section, wall.dbType, WINDOW_MAX, as, wall.viewerId, since])
    ).rows[0];
    const from = edge?.full ? { at: edge.at_key, id: edge.id } : { at: since, id: LAST_ID };
    const room = limit - ranked.length;
    const older = await this.inTime('newest', wall, room, from, 0);
    // A wall with nothing from the last days has nothing to be caught up on.
    const caughtUp = older.length > 0 && (ranked.length > 0 || ranks !== null);
    return { rows: [...spreadAuthors(ranked), ...older], next: older.length === room ? pastLast(older) : null, olderFrom: caughtUp ? ranked.length : null };
  }

  /** A page in time order, past `after` (a time cursor's post) or `offset` posts in. */
  private async inTime(
    sort: 'newest' | 'oldest',
    wall: WallAsked,
    limit: number,
    after: { at: string; id: string } | null,
    offset: number,
  ): Promise<PagedRow[]> {
    const params = [wall.section, wall.dbType, limit, offset, wall.viewerId, null, after?.at ?? null, after?.id ?? null, ...(wall.words ?? [])];
    return (await this.pool.query<PagedRow>(feedSql(sort, wall), params)).rows;
  }

  /** What you have saved, most recently saved first; posts since removed drop out. */
  async saved(
    userId: string,
    opts: { limit?: number; offset?: number; publicUrl?: PublicUrl } = {},
  ): Promise<FeedItem[]> {
    return this.engagedBy(userId, 'bookmark', { ...opts, viewerId: userId });
  }

  /**
   * The posts one person liked or saved, as whole posts. `viewerId` is who is looking, which differs from `userId` on
   * somebody else's profile tab: engagement is resolved for the viewer, so a heart shows whether you liked it.
   */
  async engagedBy(
    userId: string,
    kind: EngagementKind,
    opts: { limit?: number; offset?: number; publicUrl?: PublicUrl; viewerId?: string | null } = {},
  ): Promise<FeedItem[]> {
    const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
    const offset = Math.max(0, opts.offset ?? 0);
    const publicUrl = opts.publicUrl ?? (() => null);

    const refs = await this.engagement.listFor(userId, kind, limit, offset);
    if (refs.length === 0) return [];

    const rows = await this.pool.query<FeedRow>(BY_IDS_SQL, [
      refs.filter((r) => r.targetType === 'library').map((r) => r.targetId),
      refs.filter((r) => r.targetType === 'image').map((r) => r.targetId),
      opts.viewerId ?? null,
    ]);

    const items = await this.cards(rows.rows, opts.viewerId ?? null, publicUrl);
    // the database cannot order by when you saved something, so the pointers do
    const byKey = new Map(items.map((i) => [i.key, i]));
    return refs
      .map((r) => byKey.get(`${r.targetType}:${r.targetId}`))
      .filter((i): i is FeedItem => i !== undefined);
  }

  /** Everything one person has published, newest first — as whole posts. */
  async byAuthor(
    authorId: string,
    opts: { limit?: number; offset?: number; publicUrl?: PublicUrl; viewerId?: string | null; half?: PostHalf } = {},
  ): Promise<FeedItem[]> {
    const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
    const offset = Math.max(0, opts.offset ?? 0);
    const publicUrl = opts.publicUrl ?? (() => null);

    const rows = await this.pool.query<FeedRow>(BY_AUTHOR_SQL, [authorId, limit, offset, opts.viewerId ?? null, opts.half ?? null]);
    return this.cards(rows.rows, opts.viewerId ?? null, publicUrl);
  }

  /** A page of rows as cards: authors, engagement, pictures, papers, gifts and answers attached in a handful of lookups. */
  async cards(rows: FeedRow[], viewerId: string | null, publicUrl: PublicUrl): Promise<FeedItem[]> {
    return (await this.turned(rows, viewerId, publicUrl)).map(({ card }) => card);
  }

  /** The same, each with as much of its words as its row has, for whoever turns its pages: those this reader is shown. */
  async turned(rows: FeedRow[], viewerId: string | null, publicUrl: PublicUrl): Promise<Array<{ card: FeedItem; body: string | null; pages: number }>> {
    if (rows.length === 0) return [];
    const libraryIds = rows.filter((r) => r.source === 'library').map((r) => r.id);

    // a few lookups for the whole page, not a few per card
    const counted = (type: 'library' | 'image') =>
      readableCommentCounts(this.pool, type, rows.filter((r) => r.source === type).map((r) => ({ id: r.id, stored: r.comment_count })), viewerId);
    const named = (type: 'library' | 'image') =>
      mentionsIn(this.pool, type === 'library' ? 'post' : 'image', rows.filter((r) => r.source === type).map((r) => ({ id: r.id, text: [r.title, r.body] })), viewerId);
    const [
      authors, libraryEngagement, imageEngagement, pictures, { decors, answers, first }, gifts, libraryComments, imageComments, libraryNamed, imageNamed,
    ] = await Promise.all([
      loadAuthors(this.pool, rows.flatMap((r) => [r.author_id, ...(r.made_with ?? []), ...repostersOf(r)]), publicUrl, viewerId),
      this.engagement.forPosts(viewerId, 'library', libraryIds, publicUrl),
      this.engagement.forPosts(viewerId, 'image', rows.filter((r) => r.source === 'image').map((r) => r.id), publicUrl),
      this.pictures(libraryIds, publicUrl),
      this.written(libraryIds, viewerId, publicUrl),
      postGiftsFor(this.pool, rows.map((r) => ({ type: r.source, id: r.id })), viewerId, publicUrl),
      counted('library'),
      counted('image'),
      named('library'),
      named('image'),
    ]);

    return rows.map((r) => {
      const isImage = r.source === 'image';
      const engagement = (isImage ? imageEngagement : libraryEngagement).get(r.id) ?? { ...NO_ENGAGEMENT };
      // an old picture post has its one picture on the row, with no alt text or size
      const oldPicture = r.media ? publicUrl(r.media) : null;
      const shown = pictures.get(r.id);
      const mentions = (isImage ? imageNamed : libraryNamed).get(r.id);
      let images: FeedImage[] = shown?.images ?? [];
      if (isImage) images = oldPicture ? [{ url: oldPicture, alt: null, width: null, height: null }] : [];
      const { body, pages, decor } = isImage ? { body: r.body, pages: r.pages, decor: null } : shownPages(r, decors.get(r.id) ?? null, shown);
      const card: FeedItem = {
        key: `${r.source}:${r.id}`,
        targetType: r.source,
        id: r.id,
        kind: r.subtype as FeedItem['kind'],
        author: authors.get(r.author_id) ?? unknownAuthor(r.author_id),
        ...(r.made_with ? { makers: r.made_with.map((id) => authors.get(id) ?? unknownAuthor(id)) } : {}),
        title: r.title,
        excerpt: excerpt(splitPages(body)[0]!),
        ...(pages > 1 ? { pages } : {}),
        ...(mentions ? { mentions } : {}),
        imageUrl: images[0]?.url ?? null,
        imageAlt: images[0]?.alt ?? null,
        images,
        meme: r.meme,
        ...(r.tags.length > 0 ? { tags: cleanPostTags(r.tags) } : {}),
        decor,
        href: isImage ? `/app/dimen/${r.id}` : `/app/library/${r.id}`,
        viewCount: r.view_count,
        commentCount: (isImage ? imageComments : libraryComments).get(r.id) ?? r.comment_count,
        engagement,
        gifts: gifts.get(`${r.source}:${r.id}`) ?? { count: 0, items: [], senders: 0, from: null },
        at: r.at,
        ...(first.has(r.id) ? { firstPost: true as const } : {}),
        ...(r.reposted_by?.length ? { repostedBy: { people: repostersOf(r).map((id) => authors.get(id) ?? unknownAuthor(id)), count: r.reposted_by.length } } : {}),
        ...((isImage ? null : answers.get(r.id)) ?? OPEN_ANSWERS),
      };
      return { card, body, pages };
    });
  }

  /**
   * The papers these written posts are on, who may answer them and which are a newcomer's first, in one read for the
   * page alone, since a drawing can be large and a ranked wall reads every row before it pages.
   */
  private async written(
    postIds: string[],
    viewerId: string | null,
    publicUrl: PublicUrl,
  ): Promise<{ decors: Map<string, LetterDecor>; answers: Map<string, PostAnswers>; first: Set<string> }> {
    if (postIds.length === 0) return { decors: new Map(), answers: new Map(), first: new Set() };
    const res = await this.pool.query<AnswerRuleRow & { decor: LetterDecor | null; first: boolean }>(
      `SELECT ${answerRuleColumnsSql('$2::uuid')}, l.decor, ${othersFirstSql('l', '$2::uuid')} AS first FROM library_posts l WHERE l.id = ANY($1::uuid[])`,
      [postIds, viewerId],
    );
    const decors = new Map<string, LetterDecor>();
    for (const r of res.rows) if (r.decor) decors.set(r.id, r.decor);
    return { decors, answers: await answersFrom(this.pool, res.rows, viewerId, publicUrl), first: new Set(res.rows.filter((r) => r.first).map((r) => r.id)) };
  }

  /**
   * The pictures on these written posts others may see, in order, as cards show them; one taken down or still waiting
   * drops out. With them, every picture's key in the post's order and the shown ones', for the stickers on them.
   */
  private async pictures(postIds: string[], publicUrl: PublicUrl): Promise<Map<string, ShownPictures>> {
    const byPost = new Map<string, ShownPictures>();
    if (postIds.length === 0) return byPost;
    const res = await this.pool.query<{
      post_id: string; media_key: string; alt_text: string | null; width: number | null; height: number | null; clear: boolean; small: boolean;
    }>(
      `SELECT pm.post_id, pm.media_key, pm.alt_text, pm.width, pm.height, ${pictureStateSql('m')} = 'clear' AS clear,
              COALESCE(m.small_bytes, 0) > 0 AS small
         FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
        WHERE pm.post_id = ANY($1::uuid[])
        ORDER BY pm.post_id, pm.position`,
      [postIds],
    );
    for (const r of res.rows) {
      const post = byPost.get(r.post_id) ?? { images: [], all: [], shown: [] };
      byPost.set(r.post_id, post);
      post.all.push(r.media_key);
      const url = r.clear ? publicUrl(r.media_key) : null;
      if (!url) continue;
      const small = r.small ? smallUrl(r.media_key, publicUrl) : null;
      post.images.push({ url, ...(small ? { small } : {}), alt: r.alt_text, width: r.width, height: r.height });
      post.shown.push(r.media_key);
    }
    return byPost;
  }
}

/** A post's pictures on a card, with the keys of all of them and of those shown. */
interface ShownPictures {
  images: FeedImage[];
  all: string[];
  shown: string[];
}

/**
 * A post's words and decor on a card: its pictures and the stickers on them counted along the pictures the card shows, and
 * without a page of its own for one it does not (library `pagesFor`). The words are as much of them as the wall has read.
 */
function shownPages(row: Pick<FeedRow, 'body' | 'pages'>, decor: LetterDecor | null, pictures: ShownPictures | undefined): Pick<FeedRow, 'body' | 'pages'> & { decor: LetterDecor | null } {
  const [all, shown] = [pictures?.all ?? [], pictures?.shown ?? []];
  const kept = (d: LetterDecor): LetterDecor | null => (isPlainDecor(d) ? null : d);
  const mixed = mixedPages(row.body, decor);
  if (!mixed || !decor) return { body: row.body, pages: row.pages, decor: decor && kept(moveStickers(decor, all, shown)) };
  const left = pagesWith({ body: row.body ?? '', decor }, all, shown);
  return { body: left.body, pages: Math.max(1, row.pages - mixed.length + writtenPages(left.body, left.decor).length), decor: kept(left.decor) };
}

/** A card's excerpt from the start of a body, as the wall reads it (BODY_READ_CHARS). */
function excerpt(body: string | null): string | null {
  if (!body) return null;
  // Counted as Postgres counts characters, so a body with emoji in it is not taken for a longer one.
  const goesOn = [...body].length > BODY_READ_CHARS;
  const clean = body.replace(/\s+/g, ' ').trim();
  if (clean.length === 0) return null;
  return clean.length > EXCERPT_CHARS || goesOn ? `${clean.slice(0, EXCERPT_CHARS).trimEnd()}…` : clean;
}
