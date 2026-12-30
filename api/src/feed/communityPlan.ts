import type pg from 'pg';
import type { PostTag } from '@kurda/shared';
import type { Cache } from '../cache/cache.js';
import { askOften } from '../db/often.js';
import { NEWCOMER_DAYS, keptShare, taste, type HomeCandidate, type Pulse } from './homeOrder.js';
import { ABOUT, ACT_COLUMNS, KIND, LIKED, PICTURED, TURNED, acts, rested, type HomePlanner } from './homePlan.js';
import { cutPool, layOutCommunity, type PoolPost, type ReaderPost } from './communityOrder.js';
import { seenIdsSql } from './homeSeen.js';
import { FOUND_UNDER, followedIdsSql, friendIdsSql, COLUMNS, IMAGE_AT, LIBRARY_AT, imageHalf, libraryHalf, type FeedRow } from './wallSql.js';
import { rollSql } from './quiet.js';

/**
 * Which posts a known grown-up's Community grid shows, in the order of communityOrder.ts. What everybody did with the
 * latest posts is counted once every few minutes for all readers (`pool`); each reader's own part, what they may see,
 * have seen and turned down, is one read by id. Every page is read by the wall's rules again, as Home's is.
 */

/** The grid one reader asked for. */
export interface CommunityAsked {
  /** the half and the kind as the database stores it (service.ts `resolveKind`) */
  section: string;
  dbType: string | null;
  /** only posts with this tag */
  tag: PostTag | null;
  readerId: string;
  now: Date;
}

/** How many of the latest posts are looked at: a month and more where few post, some days where thousands do. */
const LATEST = 2000;
const POOL_SECONDS = 600;
/** A kind or a tag is offered to narrow the grid to once the pool has this many posts of it. */
const KIND_MIN = 6;

const POOL_SQL = `
  WITH latest AS (
    SELECT * FROM (
      (SELECT 'library' AS source, l.id, l.author_id, l.type AS subtype, l.is_meme AS meme, ${FOUND_UNDER} AS tags, l.seen_by_adults AS seen, ${LIBRARY_AT} AS at FROM library_posts l
        WHERE l.status = 'published' AND ${LIBRARY_AT} <= $1::timestamptz ORDER BY ${LIBRARY_AT} DESC, l.id DESC LIMIT ${LATEST})
      UNION ALL
      (SELECT 'image', i.id, i.author_id, i.category, i.category = 'meme', '{}'::text[], i.seen_by_adults, ${IMAGE_AT} FROM image_posts i
        WHERE i.status = 'published' AND ${IMAGE_AT} <= $1::timestamptz ORDER BY ${IMAGE_AT} DESC, i.id DESC LIMIT ${LATEST})
    ) wall ORDER BY at DESC LIMIT ${LATEST}
  )
  SELECT c.id, c.author_id AS author, met.kind, CASE WHEN has.pictures THEN 'pictured' ELSE 'written' END AS "group",
         (EXTRACT(EPOCH FROM c.at) * 1000)::float8 AS at, c.seen, c.tags,
         au.created_at > $1::timestamptz - interval '${NEWCOMER_DAYS} days' AS newcomer, ${ACT_COLUMNS}
    FROM latest c JOIN users au ON au.id = c.author_id
    CROSS JOIN LATERAL (SELECT ${PICTURED('c')} AS pictures) has
    CROSS JOIN LATERAL (SELECT ${KIND('c.meme', 'has.pictures', 'c.subtype')} AS kind) met${acts('c')}`;

/** For a half's `extra`: one of the ids asked about, and not by a stranger the reader turned a post of down today. */
const asked = (post: 'l' | 'i'): string => `
       AND ${post}.id = ANY($3::uuid[])${rested(`${post}.author_id`)}`;

/** The reader's part, for the posts of the pool they may see. */
const READER_SQL = `
  WITH ${TURNED}, ${LIKED},
  mine AS (
    SELECT source, id, author_id, subtype, meme, tags FROM (${libraryHalf(asked('l'))}) written
    UNION ALL
    SELECT source, id, author_id, subtype, meme, tags FROM (${imageHalf(asked('i'))}) pictures
  )
  SELECT c.id, c.author_id = $5::uuid AS own, c.author_id IN (${friendIdsSql('$5::uuid')}) AS friend,
         c.author_id IN (${followedIdsSql('$5::uuid')}) AS followed,
         c.id IN (${seenIdsSql('$5::uuid', '$4::timestamptz')}) AS met,
         COALESCE(ta.n, 0) AS "turnedAuthor", COALESCE(tk.n, 0) AS "turnedKind", about.turned AS "turnedTag", about.liked AS "likedTag", ${rollSql('$5::uuid', 'c.id')}::float8 AS roll
    FROM mine c
    LEFT JOIN turned_authors ta ON ta.author_id = c.author_id
    LEFT JOIN turned_kinds tk ON tk.kind = ${KIND('c.meme', PICTURED('c'), 'c.subtype')}${ABOUT('c.tags')}`;

const LISTED_SQL = (read: number): string => `
  SELECT ${COLUMNS} FROM (${libraryHalf(asked('l'), read)} UNION ALL ${imageHalf(asked('i'), read)}) listed
   ORDER BY array_position($3::uuid[], id) LIMIT $6::int`;

type ReaderRow = Pick<HomeCandidate, 'id' | 'own' | 'friend' | 'followed' | 'turnedAuthor' | 'turnedKind' | 'turnedTag' | 'likedTag' | 'roll'> & { met: boolean };

export class CommunityPlanner {
  constructor(
    private readonly pool: Pick<pg.Pool, 'query'>,
    private readonly cache: Pick<Cache, 'withCache'>,
    private readonly home: Pick<HomePlanner, 'pulse'>,
    /** what the draw of each opening is made with */
    private readonly random: () => number,
  ) {}

  /** The ids of the grid's posts in order. */
  async plan(a: CommunityAsked): Promise<string[]> {
    const [pulse, all] = await Promise.all([this.home.pulse(a.now), this.posts(a.now)]);
    const posts = a.tag ? all.filter((p) => p.tags.includes(a.tag!)) : all;
    if (posts.length === 0) return [];
    const { rows } = await askOften<ReaderRow>(this.pool, READER_SQL, this.params(a, posts.map((p) => p.id)));
    const reader = new Map<string, ReaderPost>(
      rows.map((r) => [r.id, { id: r.id, near: r.own || r.followed, met: r.met, kept: keptShare(r), roll: r.roll, taste: taste(r) }]),
    );
    return layOutCommunity(posts, reader, pulse, a.now.getTime(), this.random);
  }

  /** The next `count` posts of a grid that this reader may still see, with `bodyChars` of each body. */
  async listed(a: CommunityAsked, ids: readonly string[], count: number, bodyChars: number): Promise<FeedRow[]> {
    if (ids.length === 0 || count === 0) return [];
    return (await askOften<FeedRow>(this.pool, LISTED_SQL(bodyChars), [...this.params(a, ids), count])).rows;
  }

  /** The kinds (homePlan.ts `KIND`) and the tags there is enough of to narrow the grid to, the commonest first. */
  async narrows(now: Date): Promise<{ kinds: string[]; tags: string[] }> {
    const posts = await this.posts(now);
    const enough = (of: string[]): string[] => {
      const counts = new Map<string, number>();
      for (const one of of) counts.set(one, (counts.get(one) ?? 0) + 1);
      return [...counts].filter(([, n]) => n >= KIND_MIN).sort((a, b) => b[1] - a[1]).map(([one]) => one);
    };
    return { kinds: enough(posts.map((p) => p.kind)), tags: enough(posts.flatMap((p) => p.tags)) };
  }

  private params(a: CommunityAsked, ids: readonly string[]): unknown[] {
    return [a.section, a.dbType, ids, a.now, a.readerId];
  }

  /** The posts every reader's grid is dealt from, the same for all and kept for ten minutes. */
  private async posts(now: Date): Promise<PoolPost[]> {
    return this.cache.withCache('home', 'community-tagged', POOL_SECONDS, async () => {
      const [pulse, all]: [Pulse, { rows: PoolPost[] }] = await Promise.all([this.home.pulse(now), this.pool.query<PoolPost>(POOL_SQL, [now])]);
      return cutPool(all.rows, pulse, now.getTime());
    });
  }
}
