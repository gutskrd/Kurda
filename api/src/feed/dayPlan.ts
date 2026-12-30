import type pg from 'pg';
import type { Cache } from '../cache/cache.js';
import { askOften } from '../db/often.js';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import { shownSql } from '../roj/access.js';
import { notKnownAdultSql, writtenForSql } from '../users/age.js';
import { LEFT_SOON_MS, dayNormals, daysWorthKeeping, layOutDays, type DayCandidate, type DayNormals, type PublicDay } from './dayOrder.js';
import { NEWCOMER_DAYS } from './homeOrder.js';
import { rollSql } from './quiet.js';
import { followedIdsSql } from './wallSql.js';

/**
 * Reads what dayOrder.ts chooses from. How a day was met is the same for every reader, so it is counted once a minute for all
 * of them and kept; what is each reader's own is asked of those days alone. Only ids come out of here: a day is read by the
 * rules of who may open it (roj/access.ts) when its page is.
 */

/** The newest days counted: all there are, until more than this many are shared with everyone in 24 hours. */
const DAYS_READ = 600;
const KEPT_SECONDS = 60;

const adult = (who: string): string => `JOIN users u ON u.id = ${who} AND NOT ${notKnownAdultSql('u')}`;

/** The days there are at `$1`, newest first, each with what grown-ups did with it. */
const DAYS_SQL = `
  WITH day AS MATERIALIZED (
    SELECT r.id, r.author_id, r.kind, r.video_key, r.expires_at FROM roj_items r
     WHERE r.audience = 'everyone' AND r.expires_at > $1::timestamptz AND r.expires_at <= $1::timestamptz + interval '24 hours' AND ${shownSql('r')}
     ORDER BY r.expires_at DESC LIMIT ${DAYS_READ}
  )
  SELECT d.id, d.author_id AS author, d.kind, vm.sound_ms AS ms, au.road_dialect AS dialect,
         (24 - EXTRACT(EPOCH FROM (d.expires_at - $1::timestamptz)) / 3600)::float8 AS hours, au.created_at > $1::timestamptz - interval '${NEWCOMER_DAYS} days' AS newcomer,
         met.*, sent.shares, told.reports
    FROM day d JOIN users au ON au.id = d.author_id AND au.deleted_at IS NULL AND au.held_at IS NULL AND ${availableSql('au')} AND NOT ${notKnownAdultSql('au')}
    LEFT JOIN media_uploads vm ON vm.key = d.video_key
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS seen, count(s.reaction)::int AS reactions, count(*) FILTER (WHERE s.reaction = '😍')::int AS loves,
             count(*) FILTER (WHERE s.ended)::int AS ended, count(*) FILTER (WHERE NOT s.ended AND s.watched_ms < ${LEFT_SOON_MS})::int AS "left"
        FROM roj_seen s ${adult('s.viewer_id')} WHERE s.roj_id = d.id
    ) met
    CROSS JOIN LATERAL (SELECT count(*)::int AS shares FROM roj_shares s ${adult('s.user_id')} WHERE s.roj_id = d.id AND s.user_id <> d.author_id) sent
    CROSS JOIN LATERAL (
      SELECT count(DISTINCT p.reporter_id)::int AS reports FROM reports p ${adult('p.reporter_id')}
       WHERE p.subject_user_id = d.author_id AND p.target_type = 'roj' AND p.target_id = d.id::text AND p.status <> 'no_violation'
    ) told`;

/**
 * Of the days `$2`, those the reader `$1` has not opened, with what makes one near. None is by somebody they follow, muted,
 * want less from or turned a post of down since yesterday, nor by one a block or the rules of a country keep apart from them.
 */
const MINE_SQL = `
  SELECT r.id, ${rollSql('$1::uuid', 'r.id')}::float8 AS roll, me.road_dialect AS dialect,
         EXISTS (SELECT 1 FROM together_members mine JOIN together_members theirs ON theirs.circle_id = mine.circle_id
                  WHERE mine.user_id = $1::uuid AND mine.joined_at IS NOT NULL AND theirs.user_id = r.author_id AND theirs.joined_at IS NOT NULL) AS circle,
         (SELECT count(*)::int FROM roj_seen s JOIN roj_items o ON o.id = s.roj_id
           WHERE s.viewer_id = $1::uuid AND s.reaction IS NOT NULL AND o.author_id = r.author_id) AS liked
    FROM roj_items r JOIN users me ON me.id = $1::uuid
   WHERE r.id = ANY($2::uuid[]) AND r.author_id <> $1::uuid
     AND NOT EXISTS (SELECT 1 FROM roj_seen s WHERE s.roj_id = r.id AND s.viewer_id = $1::uuid)
     AND r.author_id NOT IN (${followedIdsSql('$1::uuid')})
     AND NOT EXISTS (SELECT 1 FROM muted_users mu WHERE mu.user_id = $1::uuid AND mu.muted_id = r.author_id)
     AND NOT EXISTS (SELECT 1 FROM less_from lf WHERE lf.user_id = $1::uuid AND lf.author_id = r.author_id)
     AND NOT EXISTS (SELECT 1 FROM posts_not_interested ni WHERE ni.user_id = $1::uuid AND ni.author_id = r.author_id AND ni.created_at > now() - interval '1 day')
     AND ${notBlockedSql('r.author_id', '$1::uuid')} AND ${writtenForSql('r.author_id', '$1::uuid')}`;

interface Kept {
  days: PublicDay[];
  normals: DayNormals;
}

export class DayPlanner {
  constructor(
    private readonly pool: Pick<pg.Pool, 'query'>,
    private readonly cache: Pick<Cache, 'withCache'>,
  ) {}

  /** The ids of the days that come by on this reader's Home opened at `now`, in order. The reader is a known grown-up. */
  async plan(readerId: string, now: Date): Promise<string[]> {
    const { days, normals } = await this.days(now);
    if (days.length === 0) return [];
    const mine = await askOften<Pick<DayCandidate, 'id' | 'roll' | 'circle' | 'liked'> & { dialect: string | null }>(this.pool, MINE_SQL, [readerId, days.map((d) => d.id)]);
    const byId = new Map(days.map((d) => [d.id, d]));
    const candidates = mine.rows.map(({ dialect, ...own }): DayCandidate => {
      const day = byId.get(own.id)!;
      return { ...day, ...own, sameDialect: dialect !== null && day.dialect === dialect };
    });
    return layOutDays(candidates, normals).map((d) => d.id);
  }

  private days(now: Date): Promise<Kept> {
    return this.cache.withCache('home', 'days', KEPT_SECONDS, async () => {
      const { rows } = await this.pool.query<PublicDay>(DAYS_SQL, [now]);
      const normals = dayNormals(rows);
      return { days: daysWorthKeeping(rows, normals), normals };
    });
  }
}
