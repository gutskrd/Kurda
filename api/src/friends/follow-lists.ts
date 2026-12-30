/**
 * Who follows somebody and whom they follow, as one reader sees it: the lists behind a profile's numbers, the numbers
 * themselves, and the followers their owner has not looked at yet. A list and its number use the same rules, so they agree.
 *
 * Nobody is named to a reader they are hidden from (users/age.ts `shownToSql`): a minor stands in no list but their friends'
 * own. Whoever follows a minor sees themselves among the followers and is the only one who does, the minor included, so
 * neither the list nor its number says that the account is a minor's.
 */
import type pg from 'pg';
import { whenAsked, type FollowList, type FollowPage, type FollowPerson, type FriendStatus } from '@kurda/shared';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { availableSql } from '../moderation/availability.js';
import { asksFirstSql, notKnownAdultSql, shownToSql } from '../users/age.js';
import { notBlockedSql } from './blocked.js';

type Executor = Pick<pg.Pool, 'query'>;

export const FOLLOW_PAGE_SIZE = 50;

/** SQL: the other person of row `f`, seen from `one`. */
const otherSql = (f: string, one: string): string => `CASE WHEN ${f}.user_lo = ${one} THEN ${f}.user_hi ELSE ${f}.user_lo END`;

/** SQL: when `who`, one of the two of row `f`, began to follow the other. */
const beganSql = (f: string, who: string): string => `CASE WHEN ${f}.requested_by = ${who} THEN ${f}.created_at ELSE COALESCE(${f}.responded_at, ${f}.created_at) END`;

/**
 * SQL: the rows of one list of `owner`, joined to the people in it (`u`), as `viewer` may see them. `viewer` is NULL for
 * somebody signed out.
 */
function listSql(list: FollowList, owner: string, viewer: string): string {
  const half = { followers: `(f.status = 'accepted' OR f.requested_by <> ${owner})`, following: `(f.status = 'accepted' OR f.requested_by = ${owner})`, friends: `f.status = 'accepted'` }[list];
  // An adult's own followers are theirs to see; those of a minor, or of somebody without an age, are only the follower's.
  const told = list === 'followers' ? ` AND (f.status = 'accepted' OR u.id = ${viewer} OR EXISTS (SELECT 1 FROM users ow WHERE ow.id = ${owner} AND NOT ${notKnownAdultSql('ow')}))` : '';
  return `FROM friendships f JOIN users u ON u.id = ${otherSql('f', owner)}
      WHERE (f.user_lo = ${owner} OR f.user_hi = ${owner}) AND ${half}${told}
        AND u.deleted_at IS NULL AND ${availableSql('u')}
        AND (${viewer} = ${owner} OR ${shownToSql('u', viewer)}) AND ${notBlockedSql('u.id', viewer)}`;
}

/** SQL: how many `viewer` finds in that list. */
export const followCountSql = (list: FollowList, owner: string, viewer: string): string => `(SELECT count(*)::int ${listSql(list, owner, viewer)})`;

interface PersonColumns {
  id: string;
  username: string;
  display_name: string | null;
  profile_photo_key: string | null;
  selected_avatar_key: string | null;
  /** the row between the reader and this person */
  stands: string | null;
  began_by: string | null;
  /** following them is asked for, and the reader did */
  asks: boolean;
  asked?: boolean;
}

const PERSON = `u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, ${asksFirstSql('u')} AS asks`;

function toPerson(r: PersonColumns, viewer: string | null, shielded: boolean, publicUrl: PublicUrl): FollowPerson {
  const stands: FriendStatus =
    r.id === viewer ? 'self' : r.stands === null ? 'none' : r.stands === 'accepted' ? 'friends' : r.began_by === viewer ? 'following' : shielded ? 'none' : 'follower';
  return {
    userId: r.id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
    status: r.asked ? whenAsked(stands) : stands,
    ...(r.asks ? { asks: true as const } : {}),
  };
}

/** A place in a list: the moment of its last row, to the microsecond, and whose row that is. */
const CURSOR = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)_([0-9a-f-]{36})$/;

export function isFollowCursor(value: string): boolean {
  return CURSOR.test(value);
}

/**
 * One page of a list, whoever followed last first, with where the reader stands with each. `query` narrows it to names that
 * begin with, or hold a word that begins with, what was typed.
 */
export async function followPage(
  db: Executor,
  opts: { list: FollowList; owner: string; viewer: string | null; cursor?: string | null; query?: string; limit?: number; publicUrl?: PublicUrl },
): Promise<FollowPage> {
  const { list, owner, viewer, publicUrl = () => null } = opts;
  const limit = Math.min(Math.max(opts.limit ?? FOLLOW_PAGE_SIZE, 1), FOLLOW_PAGE_SIZE);
  const at = CURSOR.exec(opts.cursor ?? '');
  const typed = (opts.query ?? '').trim().replace(/^@/, '').replace(/[\\%_]/g, '\\$&');
  const began = list === 'followers' ? beganSql('f', 'u.id') : list === 'following' ? beganSql('f', '$1::uuid') : 'COALESCE(f.responded_at, f.created_at)';
  const res = await db.query<PersonColumns & { at_key: string; total: number; shielded: boolean }>(
    `WITH listed AS MATERIALIZED (
       SELECT ${PERSON}, ${began} AS at ${listSql(list, '$1::uuid', '$2::uuid')}
          AND ($3 = '' OR u.username::text ILIKE $3 || '%' OR u.display_name ILIKE $3 || '%' OR u.display_name ILIKE '% ' || $3 || '%')
     ), page AS (
       SELECT * FROM listed WHERE $4::timestamptz IS NULL OR (at, id) < ($4::timestamptz, $5::uuid) ORDER BY at DESC, id DESC LIMIT $6
     )
     SELECT p.*, to_char(p.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at_key, n.total,
            m.status AS stands, m.requested_by AS began_by,
            EXISTS (SELECT 1 FROM follow_requests q WHERE q.from_id = $2::uuid AND q.to_id = p.id AND q.withdrawn_at IS NULL) AS asked,
            COALESCE((SELECT ${notKnownAdultSql('me')} FROM users me WHERE me.id = $2::uuid), true) AS shielded
       FROM (SELECT count(*)::int AS total FROM listed) n LEFT JOIN page p ON true
       LEFT JOIN friendships m ON m.user_lo = LEAST(p.id, $2::uuid) AND m.user_hi = GREATEST(p.id, $2::uuid)
      ORDER BY p.at DESC, p.id DESC`,
    [owner, viewer, typed, at?.[1] ?? null, at?.[2] ?? null, limit + 1],
  );
  const rows = res.rows.filter((r) => r.id !== null);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    people: page.map((r) => toPerson(r, viewer, r.shielded, publicUrl)),
    total: res.rows[0]?.total ?? 0,
    next: rows.length > limit && last ? `${last.at_key}_${last.id}` : null,
  };
}

/** As many new followers as are listed by name; the number says how many there are. */
const NEW_LISTED = 20;

/** Whoever waits to be let in by `user`: one row `q` of `follow_requests` and who they are, `u`. A suspended account waits unseen. */
const waitingSql = (user: string): string => `FROM follow_requests q JOIN users u ON u.id = q.from_id
        WHERE q.to_id = ${user} AND q.declined_at IS NULL AND q.withdrawn_at IS NULL
          AND u.deleted_at IS NULL AND ${availableSql('u')} AND ${notBlockedSql('u.id', user)}
          AND EXISTS (SELECT 1 FROM users me WHERE me.id = ${user} AND ${asksFirstSql('me')})`;

export interface NewPeople {
  /** Who began to follow the reader since they last looked at their followers, the latest first, and how many. */
  people: FollowPerson[];
  total: number;
  /** Who asked to follow the reader's private account and waits, likewise. */
  asked: { people: FollowPerson[]; total: number };
}

/** Whom the rows of new people name, in one read: the apps poll it. */
export async function newPeople(db: Executor, user: string, publicUrl: PublicUrl = () => null): Promise<NewPeople> {
  const res = await askOften<PersonColumns & { waits: boolean; total: number }>(
    db,
    `(SELECT * FROM (
        SELECT ${PERSON}, false AS waits, f.status AS stands, f.requested_by AS began_by, ${beganSql('f', 'u.id')} AS at, count(*) OVER ()::int AS total
        ${listSql('followers', '$1::uuid', '$1::uuid')}
           AND ${beganSql('f', 'u.id')} > (SELECT me.followers_seen_at FROM users me WHERE me.id = $1::uuid)
           -- somebody the reader followed first is news once they follow back; whom the reader followed back is not
           AND (f.status = 'pending' OR f.requested_by = $1::uuid)
      ) fresh ORDER BY at DESC LIMIT ${NEW_LISTED})
     UNION ALL
     (SELECT ${PERSON}, true, m.status, m.requested_by, w.at, w.total
        FROM (SELECT u.id, q.created_at AS at, count(*) OVER ()::int AS total ${waitingSql('$1::uuid')} ORDER BY q.created_at DESC LIMIT ${NEW_LISTED}) w
        JOIN users u ON u.id = w.id LEFT JOIN friendships m ON m.user_lo = LEAST(w.id, $1::uuid) AND m.user_hi = GREATEST(w.id, $1::uuid))
     ORDER BY at DESC`,
    [user],
  );
  const some = (waits: boolean): { people: FollowPerson[]; total: number } => {
    const rows = res.rows.filter((r) => r.waits === waits);
    return { people: rows.map((r) => toPerson(r, user, false, publicUrl)), total: rows[0]?.total ?? 0 };
  };
  return { ...some(false), asked: some(true) };
}

/** Those who wait to be let in by `user`, the latest first, a page at a time. */
export async function followRequests(
  db: Executor,
  user: string,
  opts: { cursor?: string | null; limit?: number; publicUrl?: PublicUrl } = {},
): Promise<FollowPage> {
  const limit = Math.min(Math.max(opts.limit ?? FOLLOW_PAGE_SIZE, 1), FOLLOW_PAGE_SIZE);
  const at = CURSOR.exec(opts.cursor ?? '');
  const res = await db.query<PersonColumns & { at_key: string; total: number }>(
    `WITH waiting AS MATERIALIZED (
       SELECT ${PERSON}, q.created_at AS at
       ${waitingSql('$1::uuid')}
     ), page AS (
       SELECT * FROM waiting WHERE $2::timestamptz IS NULL OR (at, id) < ($2::timestamptz, $3::uuid) ORDER BY at DESC, id DESC LIMIT $4
     )
     SELECT p.*, to_char(p.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at_key, n.total, m.status AS stands, m.requested_by AS began_by
       FROM (SELECT count(*)::int AS total FROM waiting) n LEFT JOIN page p ON true
       LEFT JOIN friendships m ON m.user_lo = LEAST(p.id, $1::uuid) AND m.user_hi = GREATEST(p.id, $1::uuid)
      ORDER BY p.at DESC, p.id DESC`,
    [user, at?.[1] ?? null, at?.[2] ?? null, limit + 1],
  );
  const rows = res.rows.filter((r) => r.id !== null);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    people: page.map((r) => toPerson(r, user, false, opts.publicUrl ?? (() => null))),
    total: res.rows[0]?.total ?? 0,
    next: rows.length > limit && last ? `${last.at_key}_${last.id}` : null,
  };
}

/** `follower` as `user` finds them among their own followers, and whether the two are friends; null while they do not. */
export async function followerSeen(
  db: Executor,
  user: string,
  follower: string,
): Promise<{ id: string; username: string; display_name: string | null; friends: boolean } | null> {
  const res = await db.query<{ id: string; username: string; display_name: string | null; friends: boolean }>(
    `SELECT u.id, u.username, u.display_name, f.status = 'accepted' AS friends ${listSql('followers', '$1::uuid', '$1::uuid')} AND u.id = $2::uuid`,
    [user, follower],
  );
  return res.rows[0] ?? null;
}

/** `user` looked at their followers. */
export async function followersSeen(db: Executor, user: string): Promise<void> {
  await db.query(`UPDATE users SET followers_seen_at = now() WHERE id = $1`, [user]);
}
