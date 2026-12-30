import type pg from 'pg';
import type { Cache } from '../cache/cache.js';
import { askOften } from '../db/often.js';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import { notKnownAdultSql } from '../users/age.js';
import {
  GUARANTEE_ENDS_HOURS,
  GUARANTEE_READERS,
  HOME_CANDIDATES,
  HOME_PLAN,
  NEWCOMER_DAYS,
  OWN_POST_HOURS,
  actPoints,
  layOut,
  normalOf,
  type Acts,
  type HomeCandidate,
  type HomeGroup,
  type Pulse,
} from './homeOrder.js';
import { seenIdsSql } from './homeSeen.js';
import { rollSql } from './quiet.js';
import { COLUMNS, IMAGE_AT, IMAGE_COLUMNS, LIBRARY_AT, LIBRARY_COLUMNS, byFollowedMakersSql, byFollowedSql, followedIdsSql, friendIdsSql, imageHalf, libraryHalf, type FeedRow } from './wallSql.js';

/**
 * Which posts a reader's Home shows, in order: read from Postgres on the wall's own rules (wallSql.ts), less what Home has
 * shown them, and for a grown-up set in order by homeOrder.ts. `HomePlanner` gives ids alone, which the cursor carries
 * (homeCursor.ts); the posts themselves are read a page at a time, by the same rules again, so one taken down, blocked or
 * marked in the meantime is not shown.
 *
 * A friend's repost brings a post in as if it were posted then, on both of Home's sides and however old it is, for whoever
 * may see it anyway: a repost opens nothing its author keeps to their friends. Only the reposter's friends are told.
 */

/** The wall one reader's Home is made from. */
export interface HomeAsked {
  /** the half and the kind as the database stores it (service.ts `resolveKind`) */
  section: string;
  dbType: string | null;
  followed: boolean;
  /** in the order of homeOrder.ts, or the newest first */
  ranked: boolean;
  readerId: string;
  /** how far back it reaches */
  days: number;
  now: Date;
}

const DAY_MS = 86_400_000;

/** What Home has shown the reader (`$5`) as of `$4`, with `$3`, ids sent so lately that the phone may not have said so yet. */
const SEEN = `seen AS MATERIALIZED (
    ${seenIdsSql('$5::uuid', '$4::timestamptz')} UNION ALL SELECT unnest($3::uuid[]))`;

/** Marking a stranger's post keeps the rest of theirs away for a day too, for whoever's Home goes by such marks. */
export const rested = (author: string): string => `
       AND NOT EXISTS (SELECT 1 FROM posts_not_interested today WHERE today.user_id = $5::uuid AND today.author_id = ${author}
                          AND today.created_at > $4::timestamptz - interval '1 day' AND ${author} NOT IN (${friendIdsSql('$5::uuid')}))`;

/** The days Home reaches back (`$6`). */
const lately = (at: string): string => `
       AND ${at} <= $4::timestamptz AND ${at} > $6::timestamptz`;

/** For a half's `extra`: not seen, and of the reader's own only what they just posted. */
const unseen = (post: 'l' | 'i', at: string, ranked: boolean): string => `
       AND ${post}.id NOT IN (SELECT id FROM seen)
       AND (${post}.author_id <> $5::uuid OR ${at} > $4::timestamptz - interval '${OWN_POST_HOURS} hours')${ranked ? rested(`${post}.author_id`) : ''}`;

/** How many of one friend's reposts Home takes up, so that nobody fills it by passing on, and how many of all of them. */
const REPOSTS_EACH = 20;
const REPOSTS_MAX = 400;

/**
 * What the reader's friends reposted in the days Home reaches back, by whom and when, the newest first. Not by a friend
 * the reader muted or wants less from, nor by the post's own author, or somebody they have a block with.
 */
const REPOSTED = `reposted AS MATERIALIZED (
    SELECT newest.* FROM (
      SELECT e.target_type AS source, e.target_id AS id, who.id AS by, e.created_at AS at
        FROM users who CROSS JOIN LATERAL (
          SELECT target_type, target_id, created_at FROM post_engagements
           WHERE user_id = who.id AND kind = 'repost' AND created_at <= $4::timestamptz AND created_at > $6::timestamptz
           ORDER BY created_at DESC LIMIT ${REPOSTS_EACH}) e
       WHERE who.id IN (${friendIdsSql('$5::uuid')}) AND ${availableSql('who')}
         AND NOT EXISTS (SELECT 1 FROM muted_users mu WHERE mu.user_id = $5::uuid AND mu.muted_id = who.id)
         AND NOT EXISTS (SELECT 1 FROM less_from lf WHERE lf.user_id = $5::uuid AND lf.author_id = who.id)
       ORDER BY e.created_at DESC LIMIT ${REPOSTS_MAX}
    ) newest
    CROSS JOIN LATERAL (
      SELECT author_id FROM library_posts WHERE newest.source = 'library' AND id = newest.id
      UNION ALL SELECT author_id FROM image_posts WHERE newest.source = 'image' AND id = newest.id
    ) post
     WHERE post.author_id <> newest.by AND ${notBlockedSql('post.author_id', 'newest.by')}
  )`;

/**
 * Reposted by a friend, whenever it was posted; never the reader's own. Who may read them is asked when the list is
 * opened (`LISTED_SQL`), as of every post in it: a friend seldom passes on what the reader may not see.
 */
const passedOn = (post: 'l' | 'i', at: string, ranked: boolean): string => `SELECT ${post === 'l' ? LIBRARY_COLUMNS : IMAGE_COLUMNS}
      FROM ${post === 'l' ? 'library_posts' : 'image_posts'} ${post}
     WHERE ${post}.status = 'published' AND ${at} <= $4::timestamptz AND ${post}.id IN (SELECT id FROM reposted) AND ${post}.id NOT IN (SELECT id FROM seen)
       AND ${post}.author_id <> $5::uuid${ranked ? rested(`${post}.author_id`) : ''}`;

/**
 * The newest posts the reader has not seen, `max` at most, each `at` the time it was `posted` or last reposted by a friend
 * (`by`). Each half is cut first, so neither table is read further back.
 */
const candidates = (followed: boolean, max: number, ranked: boolean): string => {
  const from = (half: string): string => `SELECT source, id, author_id, subtype, meme, at FROM (${half}) half`;
  const newest = (post: 'l' | 'i', by: string): string => {
    const [half, at] = post === 'l' ? [libraryHalf, LIBRARY_AT] : [imageHalf, IMAGE_AT];
    return `(${from(half(unseen(post, at, ranked), undefined, `${lately(at)}${followed ? by : ''}`))} ORDER BY at DESC, id DESC LIMIT ${max})`;
  };
  return `candidates AS (
    SELECT wall.source, wall.id, wall.author_id, wall.subtype, wall.meme, wall.at AS posted, GREATEST(wall.at, r.at) AS at, r.by FROM (
      ${newest('l', byFollowedSql('l.author_id'))}
${followed ? `      UNION\n      ${newest('l', byFollowedMakersSql)}\n` : ''}      UNION
      ${newest('i', byFollowedSql('i.author_id'))}
      UNION ${from(passedOn('l', LIBRARY_AT, ranked))}
      UNION ${from(passedOn('i', IMAGE_AT, ranked))}
    ) wall
    LEFT JOIN (SELECT DISTINCT ON (id) id, by, at FROM reposted ORDER BY id, at DESC) r ON r.id = wall.id
    ORDER BY 7 DESC, wall.id DESC LIMIT ${max}
  )`;
};

const NEWEST_SQL = (followed: boolean): string => `
  WITH ${SEEN}, ${REPOSTED}, ${candidates(followed, HOME_PLAN, false)}
  SELECT id FROM candidates ORDER BY at DESC, id DESC`;

/** The post `c` (its source and id) has pictures. */
export const PICTURED = (c: string): string => `(${c}.source = 'image' OR EXISTS (SELECT 1 FROM library_post_media pm WHERE pm.post_id = ${c}.id))`;

/**
 * What known grown-ups did with the post `c` (its source, id and author), one count per act (homeOrder.ts `Acts`), its
 * author's own acts left out but for the answers they gave. A report a moderator found nothing in does not count.
 */
export const acts = (c: string): string => {
  const adult = (who: string): string => `JOIN users u ON u.id = ${who} AND NOT ${notKnownAdultSql('u')}`;
  const thread = (table: string, source: string): string => `
           SELECT m.author_id, q.author_id AS answering FROM ${table} m LEFT JOIN ${table} q ON q.id = m.parent_comment_id
            WHERE ${c}.source = '${source}' AND m.post_id = ${c}.id AND m.status = 'visible'`;
  return `
      LEFT JOIN LATERAL (
        SELECT count(*) FILTER (WHERE e.kind = 'like')::int AS likes, count(*) FILTER (WHERE e.kind = 'bookmark')::int AS saves,
               count(*) FILTER (WHERE e.kind = 'repost')::int AS reposts
          FROM post_engagements e ${adult('e.user_id')}
         WHERE e.target_type = ${c}.source AND e.target_id = ${c}.id AND e.user_id <> ${c}.author_id
      ) marks ON true
      LEFT JOIN LATERAL (
        SELECT count(DISTINCT t.author_id) FILTER (WHERE t.author_id <> ${c}.author_id)::int AS commenters,
               count(DISTINCT t.answering) FILTER (WHERE t.author_id = ${c}.author_id AND t.answering <> ${c}.author_id)::int AS answered
          FROM (${thread('library_comments', 'library')} UNION ALL ${thread('image_comments', 'image')}) t ${adult('t.author_id')}
      ) said ON true
      LEFT JOIN LATERAL (
        SELECT count(*)::int AS votes FROM post_poll_votes v ${adult('v.user_id')} WHERE v.post_id = ${c}.id AND v.user_id <> ${c}.author_id
      ) polled ON true
      LEFT JOIN LATERAL (
        SELECT count(*)::int AS refused FROM posts_not_interested ni ${adult('ni.user_id')} WHERE ni.target_type = ${c}.source AND ni.target_id = ${c}.id
      ) quieted ON true
      LEFT JOIN LATERAL (
        SELECT count(DISTINCT r.reporter_id)::int AS reports FROM reports r ${adult('r.reporter_id')}
         WHERE r.subject_user_id = ${c}.author_id AND r.target_type = ${c}.source || '_post' AND r.target_id = ${c}.id::text AND r.status <> 'no_violation'
      ) reported ON true`;
};

export const ACT_COLUMNS = 'likes, saves, reposts, commenters, answered, votes, refused, reports';

/** The reader and the author are in a learning circle together, both joined. */
const SAME_CIRCLE = `EXISTS (SELECT 1 FROM together_members mine JOIN together_members theirs ON theirs.circle_id = mine.circle_id
                WHERE mine.user_id = $5::uuid AND mine.joined_at IS NOT NULL AND theirs.user_id = c.author_id AND theirs.joined_at IS NOT NULL)`;

/**
 * How many posts the author of `c` shared before it, counted to three; null for a post with no guarantee of first views:
 * an older one, and one by an author not known to be a grown-up, whom only friends may see.
 */
const BEFORE = `CASE WHEN c.posted > $4::timestamptz - interval '${GUARANTEE_ENDS_HOURS} hours' AND NOT ${notKnownAdultSql('au')} THEN
             (SELECT count(*)::int FROM (
                SELECT 1 FROM library_posts e WHERE e.author_id = c.author_id AND e.status <> 'draft' AND COALESCE(e.published_at, e.created_at) < c.posted
                UNION ALL SELECT 1 FROM image_posts e WHERE e.author_id = c.author_id AND e.created_at < c.posted LIMIT 3) earlier) END`;

/** The kind a post is met as, from its row `c` and whether it has pictures. */
export const KIND = (meme: string, pictures: string, subtype: string): string => `CASE WHEN ${meme} THEN 'mim' WHEN ${pictures} THEN 'wene' ELSE ${subtype} END`;

/** What the reader marked "not interested" lately, per author, per kind and per tag, each mark worth half as much a month later. */
const TURNED_DAYS = 150;
export const TURNED = `turned AS MATERIALIZED (
    SELECT ni.author_id, ${KIND("COALESCE(l.is_meme, i.category = 'meme')", "(ni.target_type = 'image' OR EXISTS (SELECT 1 FROM library_post_media pm WHERE pm.post_id = l.id))", 'l.type')} AS kind,
           0.5 ^ (EXTRACT(EPOCH FROM ($4::timestamptz - ni.created_at)) / 86400 / 30)::float8 AS weight, COALESCE(l.tags, '{}') AS tags
      FROM posts_not_interested ni
      LEFT JOIN library_posts l ON ni.target_type = 'library' AND l.id = ni.target_id
      LEFT JOIN image_posts i ON ni.target_type = 'image' AND i.id = ni.target_id
     WHERE ni.user_id = $5::uuid AND ni.created_at <= $4::timestamptz AND ni.created_at > $4::timestamptz - interval '${TURNED_DAYS} days'
  ),
  turned_authors AS (SELECT author_id, sum(weight) AS n FROM turned GROUP BY author_id),
  turned_kinds AS (SELECT kind, sum(weight) AS n FROM turned GROUP BY kind),
  turned_tags AS (SELECT tag, sum(weight) AS n FROM turned, unnest(tags) AS tag GROUP BY tag)`;

/**
 * How much the reader took to each tag lately: what they openly did with others' posts that have it, each act worth what
 * it is on any post (homeOrder.ts `actPoints`) and half as much a month later. Never what they looked at.
 */
const LIKED_DAYS = 90;
const LIKED_ACTS = 300;
export const LIKED = `liked_tags AS MATERIALIZED (
    SELECT tag, sum(act.points * 0.5 ^ (EXTRACT(EPOCH FROM ($4::timestamptz - act.at)) / 86400 / 30))::float8 AS n FROM (
      (SELECT e.target_id AS id, e.created_at AS at, CASE WHEN e.kind = 'like' THEN 1 ELSE 2 END AS points FROM post_engagements e
        WHERE e.user_id = $5::uuid AND e.target_type = 'library' AND e.created_at <= $4::timestamptz AND e.created_at > $4::timestamptz - interval '${LIKED_DAYS} days'
        ORDER BY e.created_at DESC LIMIT ${LIKED_ACTS})
      UNION ALL
      (SELECT m.post_id, max(m.created_at), 2 FROM library_comments m
        WHERE m.author_id = $5::uuid AND m.status = 'visible' AND m.created_at <= $4::timestamptz AND m.created_at > $4::timestamptz - interval '${LIKED_DAYS} days'
        GROUP BY m.post_id ORDER BY 2 DESC LIMIT ${LIKED_ACTS})
    ) act JOIN library_posts l ON l.id = act.id AND l.author_id <> $5::uuid, unnest(l.tags) AS tag GROUP BY tag
  )`;

/** What the reader's own acts say of a post with these `tags`: of the one they turned down most, and of the one they like most. */
export const ABOUT = (tags: string): string => `
    CROSS JOIN LATERAL (
      SELECT COALESCE(max(tt.n), 0) AS turned, COALESCE(max(lt.n), 0) AS liked
        FROM unnest(${tags}) AS mine(tag) LEFT JOIN turned_tags tt ON tt.tag = mine.tag LEFT JOIN liked_tags lt ON lt.tag = mine.tag
    ) about`;

const CANDIDATES_SQL = (followed: boolean): string => `
  WITH ${SEEN}, ${REPOSTED}, ${candidates(followed, HOME_CANDIDATES, true)}, ${TURNED}, ${LIKED}
  SELECT c.id, c.author_id AS author, met.kind,
         CASE WHEN has.pictures THEN 'pictured' ELSE 'written' END AS "group",
         (EXTRACT(EPOCH FROM ($4::timestamptz - c.at)) / 3600)::float8 AS hours,
         COALESCE(lp.seen_by_adults, ip.seen_by_adults, 0) AS seen, c.author_id = $5::uuid AS own,
         (c.author_id IN (${friendIdsSql('$5::uuid')}) OR COALESCE(lp.made_with && ARRAY(${friendIdsSql('$5::uuid')}), false)) AS friend,
         (c.author_id IN (${followedIdsSql('$5::uuid')}) OR COALESCE(lp.made_with && ARRAY(${followedIdsSql('$5::uuid')}), false)) AS followed, c.by AS "repostedBy", ${SAME_CIRCLE} AS circle,
         COALESCE(ta.n, 0) AS "turnedAuthor", COALESCE(tk.n, 0) AS "turnedKind", about.turned AS "turnedTag", about.liked AS "likedTag", ${rollSql('$5::uuid', 'c.id')}::float8 AS roll,
         EXISTS (SELECT 1 FROM less_from lf WHERE lf.user_id = $5::uuid AND lf.author_id = c.author_id) AS less,
         au.created_at > $4::timestamptz - interval '${NEWCOMER_DAYS} days' AS newcomer, ${BEFORE} AS before,
         ${ACT_COLUMNS}
    FROM candidates c JOIN users au ON au.id = c.author_id
    CROSS JOIN LATERAL (SELECT ${PICTURED('c')} AS pictures) has
    CROSS JOIN LATERAL (SELECT ${KIND('c.meme', 'has.pictures', 'c.subtype')} AS kind) met
    LEFT JOIN turned_authors ta ON ta.author_id = c.author_id
    LEFT JOIN turned_kinds tk ON tk.kind = met.kind
    LEFT JOIN library_posts lp ON c.source = 'library' AND lp.id = c.id
    LEFT JOIN image_posts ip ON c.source = 'image' AND ip.id = c.id${ABOUT('lp.tags')}${acts('c')}`;

/**
 * The posts of a list, in its order, that this reader may still see and Home has not shown them meanwhile, with the
 * friends who reposted each, the latest first; `$7` the list, `$8` how many.
 */
const LISTED_SQL = (followed: boolean, ranked: boolean, read: number): string => {
  // the list is short by now, so both ways of being followed are asked of each post
  const mine = (post: 'l' | 'i'): string => {
    const byAuthor = byFollowedSql(`${post}.author_id`);
    return post === 'i' ? byAuthor : ` AND ((true${byAuthor}) OR (true${byFollowedMakersSql}))`;
  };
  const inList = (post: 'l' | 'i', at: string): string => `
       AND ${post}.id = ANY($7::uuid[]) AND ${post}.id NOT IN (SELECT id FROM seen)
       AND (${post}.id IN (SELECT id FROM reposted) OR (${at} > $6::timestamptz${followed ? mine(post) : ''}))${ranked ? rested(`${post}.author_id`) : ''}`;
  return `
  WITH ${SEEN}, ${REPOSTED}
  SELECT ${COLUMNS}, ARRAY(SELECT r.by FROM reposted r WHERE r.id = listed.id ORDER BY r.at DESC) AS reposted_by FROM (
    ${libraryHalf(inList('l', LIBRARY_AT), read)}
    UNION ALL
    ${imageHalf(inList('i', IMAGE_AT), read)}
  ) listed ORDER BY array_position($7::uuid[], id) LIMIT $8::int`;
};

/** How many of the last days' posts, at most, say what is normal. */
const NORMAL_POSTS = 1000;
const NORMAL_DAYS = 30;
const PACE_DAYS = 7;

/**
 * Per group, what grown-ups did with the last weeks' posts and how many saw them. A post more people acted on than were
 * counted seeing it is left out: it is from before the counting, or was met somewhere else than on Home.
 */
const NORMAL_SQL = `
  WITH recent AS (
    SELECT * FROM (
      (SELECT 'library' AS source, l.id, l.author_id, l.seen_by_adults AS seen, ${LIBRARY_AT} AS at FROM library_posts l
        WHERE l.status = 'published' AND ${LIBRARY_AT} <= $1::timestamptz AND ${LIBRARY_AT} > $1::timestamptz - interval '${NORMAL_DAYS} days'
        ORDER BY ${LIBRARY_AT} DESC, l.id DESC LIMIT ${NORMAL_POSTS})
      UNION ALL
      (SELECT 'image', i.id, i.author_id, i.seen_by_adults, ${IMAGE_AT} FROM image_posts i
        WHERE i.status = 'published' AND ${IMAGE_AT} <= $1::timestamptz AND ${IMAGE_AT} > $1::timestamptz - interval '${NORMAL_DAYS} days'
        ORDER BY ${IMAGE_AT} DESC, i.id DESC LIMIT ${NORMAL_POSTS})
    ) wall ORDER BY at DESC LIMIT ${NORMAL_POSTS}
  )
  SELECT ${PICTURED('c')} AS pictured, sum(c.seen)::int AS seen,
         ${ACT_COLUMNS.split(', ').map((a) => `sum(${a})::int AS ${a}`).join(', ')}
    FROM recent c${acts('c')}
   WHERE c.seen > 0 AND c.seen >= GREATEST(likes, saves, reposts, commenters, votes)
   GROUP BY 1`;

const PACE_SQL = `
  SELECT ((SELECT count(*) FROM library_posts l
            WHERE l.status = 'published' AND ${LIBRARY_AT} <= $1::timestamptz AND ${LIBRARY_AT} > $1::timestamptz - interval '${PACE_DAYS} days')
        + (SELECT count(*) FROM image_posts i
            WHERE i.status = 'published' AND ${IMAGE_AT} <= $1::timestamptz AND ${IMAGE_AT} > $1::timestamptz - interval '${PACE_DAYS} days'))::int AS posts,
         (SELECT count(*)::int FROM (SELECT 1 FROM user_activity_days a JOIN users u ON u.id = a.user_id AND NOT ${notKnownAdultSql('u')}
           WHERE a.day = ($1::timestamptz AT TIME ZONE 'UTC')::date - 1 LIMIT ${GUARANTEE_READERS}) yesterday) AS readers`;

const PULSE_SECONDS = 600;

export class HomePlanner {
  constructor(
    private readonly pool: Pick<pg.Pool, 'query'>,
    private readonly cache: Pick<Cache, 'withCache'>,
  ) {}

  /** The ids of the posts to show a known grown-up, best first; `sent` are ids they were sent a moment ago. */
  async ranked(asked: HomeAsked, sent: readonly string[]): Promise<string[]> {
    const [pulse, found] = await Promise.all([this.pulse(asked.now), this.candidates(asked, sent)]);
    return layOut(found, pulse).map((c) => c.id);
  }

  /** What a grown-up could be shown, with what their order is worked out from. */
  async candidates(asked: HomeAsked, sent: readonly string[]): Promise<HomeCandidate[]> {
    return (await askOften<HomeCandidate>(this.pool, CANDIDATES_SQL(asked.followed), this.params(asked, sent))).rows;
  }

  /** The ids of the posts to show anyone else, newest first. */
  async newest(asked: HomeAsked, sent: readonly string[]): Promise<string[]> {
    return (await askOften<{ id: string }>(this.pool, NEWEST_SQL(asked.followed), this.params(asked, sent))).rows.map((r) => r.id);
  }

  /** The next `count` posts of a list, read for their pages with `bodyChars` of each body. */
  async listed(asked: HomeAsked, ids: readonly string[], count: number, bodyChars: number): Promise<FeedRow[]> {
    if (ids.length === 0 || count === 0) return [];
    return (await askOften<FeedRow>(this.pool, LISTED_SQL(asked.followed, asked.ranked, bodyChars), [...this.params(asked, []), ids, count])).rows;
  }

  private params(a: HomeAsked, sent: readonly string[]): unknown[] {
    return [a.section, a.dbType, sent, a.now, a.readerId, new Date(a.now.getTime() - a.days * DAY_MS)];
  }

  /** What every reader's order is measured against, kept for ten minutes. */
  async pulse(now: Date): Promise<Pulse> {
    return this.cache.withCache('home', 'pulse', PULSE_SECONDS, async () => {
      const [groups, pace] = await Promise.all([
        this.pool.query<Acts & { pictured: boolean; seen: number }>(NORMAL_SQL, [now]),
        this.pool.query<{ posts: number; readers: number }>(PACE_SQL, [now]),
      ]);
      const normal = (group: HomeGroup): number => {
        const r = groups.rows.find((g) => g.pictured === (group === 'pictured'));
        return r ? normalOf(actPoints(r), r.seen) : normalOf(0, 0);
      };
      const { posts = 0, readers = 0 } = pace.rows[0] ?? {};
      return { normal: { written: normal('written'), pictured: normal('pictured') }, postsPerDay: posts / PACE_DAYS, dailyReaders: readers };
    });
  }
}
