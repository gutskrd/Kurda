import type pg from 'pg';
import { MAX_BLOCKS, MAX_FOLLOWING, whenAsked, type FriendStatus } from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { limitReached, lockPeopleFor, lockPersonFor } from '../limits/limits.js';
import { resolveAvatarUrl } from '../cosmetics/access.js';
import type { PublicUrl } from '../cosmetics/access.js';
import { isOnline } from '../social/presence.js';
import { canonicalPair } from './pair.js';
import { areFriendsSql, asksFirstSql, birthDateRequired, birthMonthOf, isKnownAdultRow, notKnownAdultSql, shownToSql, type BirthColumns } from '../users/age.js';
import { notBlockedSql } from './blocked.js';
import { availableSql } from '../moderation/availability.js';
import { parentalAllows } from '../parental/supervision.js';

/** Where two people stand, as one of them sees it (`statusBetween`). */
export type FriendEdgeStatus = Exclude<FriendStatus, 'self'>;

/** What following somebody came to: where the two stand now, and whether the other person learns of it. */
export interface Followed {
  status: 'following' | 'friends' | 'requested' | 'requestedBack';
  told: boolean;
}

export interface FriendSummary {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  online: boolean;
  /** when they were last seen, so a list can say how long ago; null if never */
  lastSeenAt: string | null;
}

/** Raw user columns joined for a friend's row. */
interface FriendRow {
  id: string;
  username: string;
  display_name: string | null;
  profile_photo_key: string | null;
  selected_avatar_key: string | null;
  last_seen_at: Date | null;
}

function toFriendSummary(r: FriendRow, publicUrl: PublicUrl, now: Date): FriendSummary {
  return {
    userId: r.id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
    online: isOnline(r.last_seen_at, now),
    lastSeenAt: r.last_seen_at ? r.last_seen_at.toISOString() : null,
  };
}

/** A friend suggestion: a summary plus how many friends you have in common. */
export interface SuggestedFriend extends FriendSummary {
  mutualCount: number;
}

/**
 * Someone you have blocked. Not a `FriendSummary`, because presence is a live signal of whereabouts the blocked
 * person would not want shared; enough to recognise who and when.
 */
export interface BlockedUser {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  /** When the block was placed. */
  blockedAt: string;
}

/** One page of a blocklist; a list can be as long as MAX_BLOCKS. */
export const BLOCKS_PAGE_SIZE = 25;
export const BLOCKS_PAGE_MAX = 100;

/**
 * The most friends one request returns: as many as anybody can have, since a friend is somebody they follow, so a caller
 * that asks for all of them is never silently cut short.
 */
export const FRIENDS_PAGE_MAX = MAX_FOLLOWING;

interface EdgeRow {
  status: string;
  requested_by: string | null;
}

/** Somebody declined may ask again, and nothing says they were declined; it is put before the owner again only after this long. */
const ASK_AGAIN = '30 days';

/** How many who wait are let in when a private account opens; anyone beyond them follows by themselves. */
const LET_IN_AT_ONCE = 200;

/**
 * Following and friendship over one canonical row per pair (pair.ts): anyone follows anyone, and two people who follow each
 * other are friends. Stopping, or removing a follower, takes one half away and leaves the other standing. An absolute,
 * silent block takes both and hides the two from each other everywhere. A person follows at most MAX_FOLLOWING others.
 *
 * A private account (`users.private_account`) lets in who may follow it: following it is a row of `follow_requests` until its
 * owner says yes. Declining is not told, and asking again soon after it is taken without being put before the owner again.
 * Those who follow already stay when somebody goes private, and whoever waits is let in when they open up again.
 *
 * A minor, or an account whose age is not on record yet (users/age.ts `notKnownAdultSql`), follows whom they like but
 * never learns that somebody follows them, and is never suggested, so every friendship a minor has is one they began. The
 * follower is never told: following a minor is stored and answered like following an adult who has not followed back,
 * since a refusal only minors gave would reveal which accounts are children's. Only the minor's own following back makes
 * the friendship.
 */
export class FriendService {
  private readonly blockListeners: Array<(blocker: string, blocked: string) => Promise<void> | void> = [];
  private readonly unfriendListeners: Array<(user: string, other: string) => Promise<void> | void> = [];

  constructor(private readonly pool: pg.Pool) {}

  /**
   * Runs `listener` after every block commits, for what a block undoes elsewhere (story-game lobbies a pair shares).
   * Outside the transaction, so no game lock is taken inside it; a failing listener does not undo the block.
   */
  onBlocked(listener: (blocker: string, blocked: string) => Promise<void> | void): void {
    this.blockListeners.push(listener);
  }

  /** Runs `listener` after a friendship ends, for what stood on it elsewhere; a failing listener does not bring it back. */
  onUnfriended(listener: (user: string, other: string) => Promise<void> | void): void {
    this.unfriendListeners.push(listener);
  }

  /** Are these two users blocked from each other (in either direction)? */
  async areBlocked(a: string, b: string, executor: Pick<pg.Pool, 'query'> = this.pool): Promise<boolean> {
    const r = await executor.query(
      `SELECT 1 FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1) LIMIT 1`,
      [a, b],
    );
    return (r.rowCount ?? 0) > 0;
  }

  /** `areBlocked` between `a` and any of `others`, in one query. */
  async blockedWithAny(a: string, others: readonly string[]): Promise<boolean> {
    if (others.length === 0) return false;
    const r = await this.pool.query(
      `SELECT 1 FROM blocks
        WHERE (blocker_id = $1 AND blocked_id = ANY($2::uuid[])) OR (blocker_id = ANY($2::uuid[]) AND blocked_id = $1) LIMIT 1`,
      [a, others],
    );
    return (r.rowCount ?? 0) > 0;
  }

  /**
   * `from` follows `to`, which makes them friends where `to` follows already. Both people's locks are taken first in one
   * order (`lockPeopleFor`), so neither a limit nor the pair's row is decided twice at once. The follower's own limit is
   * checked before anything about a block, so somebody at it is refused by everyone alike.
   */
  async follow(from: string, to: string): Promise<Followed> {
    if (from === to) throw new AppError('SELF_FRIEND', 400, 'you cannot follow yourself');
    return this.inTransaction(async (client) => {
      await lockPeopleFor(client, 'friends', from, to);
      // Your own block is yours to undo, so it is said; theirs is answered like any other follow and nothing is stored.
      const blocks = await client.query<{ blocker_id: string }>(
        `SELECT blocker_id FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
        [from, to],
      );
      if (blocks.rows.some((b) => b.blocker_id === from)) {
        throw new AppError('YOU_BLOCKED', 409, 'unblock this user before following them');
      }
      const { lo, hi } = canonicalPair(from, to);
      const edge =
        blocks.rows.length > 0
          ? undefined
          : (await client.query<EdgeRow>(`SELECT status, requested_by FROM friendships WHERE user_lo = $1 AND user_hi = $2 FOR UPDATE`, [lo, hi])).rows[0];
      if (edge?.status === 'accepted') return { status: 'friends', told: false };
      if (edge && edge.requested_by === from) return { status: 'following', told: false };

      await this.assertRoom(client, from);
      const asks = await client.query<{ shielded: boolean }>(
        `SELECT ${notKnownAdultSql('me')} AS shielded FROM users u JOIN users me ON me.id = $2 WHERE u.id = $1 AND ${asksFirstSql('u')}`,
        [to, from],
      );
      if (asks.rows[0]) {
        // Nobody not known to be an adult is told that the other follows them already.
        const status = edge && !asks.rows[0].shielded ? 'requestedBack' : 'requested';
        if (blocks.rows.length > 0) return { status, told: false };
        const asked = await client.query(
          `INSERT INTO follow_requests AS q (from_id, to_id) VALUES ($1, $2)
           ON CONFLICT (from_id, to_id) DO UPDATE
             SET withdrawn_at = NULL,
                 created_at = CASE WHEN q.declined_at < now() - interval '${ASK_AGAIN}' THEN now() ELSE q.created_at END,
                 declined_at = CASE WHEN q.declined_at < now() - interval '${ASK_AGAIN}' THEN NULL ELSE q.declined_at END
             WHERE q.withdrawn_at IS NOT NULL OR q.declined_at < now() - interval '${ASK_AGAIN}'
           RETURNING q.declined_at`,
          [from, to],
        );
        return { status, told: asked.rows[0] !== undefined && asked.rows[0].declined_at === null };
      }
      if (blocks.rows.length > 0) return { status: 'following', told: false };
      if (!edge) {
        await client.query(`INSERT INTO friendships (user_lo, user_hi, status, requested_by) VALUES ($1, $2, 'pending', $3)`, [lo, hi, from]);
        return { status: 'following', told: true };
      }
      // They followed before a parent switched making friends off for them: it is not made on their behalf, so their half
      // gives way to this one.
      if (!(await parentalAllows(client, to, 'friends'))) {
        await client.query(`UPDATE friendships SET requested_by = $3, created_at = now() WHERE user_lo = $1 AND user_hi = $2`, [lo, hi, from]);
        return { status: 'following', told: false };
      }
      await client.query(`UPDATE friendships SET status = 'accepted', responded_at = now() WHERE user_lo = $1 AND user_hi = $2`, [lo, hi]);
      return { status: 'friends', told: true };
    });
  }

  /**
   * `user` lets `asker` in, who follows them from then on, or are friends where `user` follows them already; 'gone' when
   * nothing waits any more: taken back, or a parent has since switched making friends off for them.
   */
  async letIn(user: string, asker: string): Promise<'following' | 'friends' | 'gone'> {
    return this.inTransaction(async (client) => {
      await lockPeopleFor(client, 'friends', user, asker);
      const waited = await client.query(
        `DELETE FROM follow_requests WHERE from_id = $1 AND to_id = $2 AND declined_at IS NULL AND withdrawn_at IS NULL`,
        [asker, user],
      );
      if (waited.rowCount === 0 || !(await parentalAllows(client, asker, 'friends'))) return 'gone';
      const { lo, hi } = canonicalPair(user, asker);
      const made = await client.query<{ status: string }>(
        `INSERT INTO friendships AS f (user_lo, user_hi, status, requested_by) VALUES ($1, $2, 'pending', $3)
         ON CONFLICT (user_lo, user_hi) DO UPDATE
           SET status = CASE WHEN f.requested_by = $3 THEN f.status ELSE 'accepted' END,
               responded_at = CASE WHEN f.requested_by = $3 THEN f.responded_at ELSE now() END
         RETURNING f.status`,
        [lo, hi, asker],
      );
      // Whoever was let in is no new follower to look at: every one of a private account's was seen on the way in.
      await client.query(`UPDATE users SET followers_seen_at = now() WHERE id = $1`, [user]);
      return made.rows[0]!.status === 'accepted' ? 'friends' : 'following';
    });
  }

  /** `user` does not let `asker` in, who is not told and goes on seeing that they asked. */
  async decline(user: string, asker: string): Promise<void> {
    await this.pool.query(`UPDATE follow_requests SET declined_at = now() WHERE from_id = $1 AND to_id = $2 AND declined_at IS NULL`, [asker, user]);
  }

  /** Puts back whom `user` has just turned down. */
  async waitAgain(user: string, asker: string): Promise<void> {
    await this.pool.query(`UPDATE follow_requests SET declined_at = NULL WHERE from_id = $1 AND to_id = $2 AND declined_at > now() - interval '1 hour'`, [asker, user]);
  }

  /** Makes `user`'s account private or opens it, which lets in whoever waits, as nobody has to ask any more. */
  async setPrivate(user: string, on: boolean): Promise<void> {
    const waiting = await this.inTransaction(async (client) => {
      const me = (await client.query<BirthColumns>(`SELECT birth_year, birth_month FROM users WHERE id = $1 FOR UPDATE`, [user])).rows[0];
      if (!me) throw new AppError('USER_NOT_FOUND', 404, 'no such user');
      if (!on && birthMonthOf(me) === null) throw birthDateRequired();
      if (!on && !isKnownAdultRow(me)) throw new AppError('PRIVATE_UNDER_18', 403, 'an account under 18 stays private');
      await client.query(`UPDATE users SET private_account = $2 WHERE id = $1`, [user, on]);
      if (on) return [];
      const asked = await client.query<{ from_id: string }>(
        `SELECT from_id FROM follow_requests WHERE to_id = $1 AND declined_at IS NULL AND withdrawn_at IS NULL ORDER BY created_at LIMIT ${LET_IN_AT_ONCE}`,
        [user],
      );
      return asked.rows.map((r) => r.from_id);
    });
    for (const asker of waiting) await this.letIn(user, asker);
    if (!on) await this.pool.query(`DELETE FROM follow_requests WHERE to_id = $1`, [user]);
  }

  /** `user` stops following `other`, who keeps following them if they did, or takes back having asked; quiet when there was nothing to stop. */
  async unfollow(user: string, other: string): Promise<void> {
    const { lo, hi } = canonicalPair(user, other);
    const ended = await this.inTransaction(async (client) => {
      await lockPeopleFor(client, 'friends', user, other);
      await client.query(`DELETE FROM follow_requests WHERE from_id = $1 AND to_id = $2 AND declined_at IS NULL`, [user, other]);
      await client.query(`UPDATE follow_requests SET withdrawn_at = now() WHERE from_id = $1 AND to_id = $2`, [user, other]);
      await client.query(`DELETE FROM friendships WHERE user_lo = $1 AND user_hi = $2 AND status = 'pending' AND requested_by = $3`, [lo, hi, user]);
      // What is left of a friendship is the other's half, from when they began.
      const halved = await client.query(
        `UPDATE friendships
            SET status = 'pending', requested_by = $3, responded_at = NULL,
                created_at = CASE WHEN requested_by = $3 THEN created_at ELSE COALESCE(responded_at, created_at) END
          WHERE user_lo = $1 AND user_hi = $2 AND status = 'accepted'`,
        [lo, hi, other],
      );
      return (halved.rowCount ?? 0) > 0;
    });
    if (!ended) return;
    for (const listener of this.unfriendListeners) {
      await Promise.resolve()
        .then(() => listener(user, other))
        .catch(() => undefined);
    }
  }

  /** `follower` no longer follows `user`, who removed them; nobody is told. */
  async removeFollower(user: string, follower: string): Promise<void> {
    await this.unfollow(follower, user);
  }

  /** Room for one more under `userId`'s limit, their friends counted, since friends follow each other, and whom they asked. */
  private async assertRoom(executor: Pick<pg.Pool, 'query'>, userId: string): Promise<void> {
    const r = await executor.query<{ n: number }>(
      `SELECT (SELECT count(*) FROM friendships WHERE (user_lo = $1 OR user_hi = $1) AND (status = 'accepted' OR requested_by = $1))::int
            + (SELECT count(*) FROM follow_requests WHERE from_id = $1 AND withdrawn_at IS NULL)::int AS n`,
      [userId],
    );
    if (r.rows[0]!.n >= MAX_FOLLOWING) throw limitReached('following', `you follow ${MAX_FOLLOWING} people, the most anyone can`);
  }

  private async inTransaction<T>(run: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await run(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Blocks a user, silently and absolutely: neither follows the other any more, and the blocked user is never told. At most MAX_BLOCKS live accounts, counted as the blocklist counts them, under the blocker's lock;
   * blocking someone already blocked is never refused.
   */
  async block(blocker: string, blocked: string): Promise<void> {
    if (blocker === blocked) throw new AppError('SELF_BLOCK', 400, 'you cannot block yourself');
    const { lo, hi } = canonicalPair(blocker, blocked);
    await this.inTransaction(async (client) => {
      await lockPersonFor(client, 'blocks', blocker);
      const r = await client.query<{ already: boolean; n: number }>(
        `SELECT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = $1 AND blocked_id = $2) AS already,
                (SELECT count(*)::int FROM blocks b JOIN users u ON u.id = b.blocked_id
                  WHERE b.blocker_id = $1 AND u.deleted_at IS NULL) AS n`,
        [blocker, blocked],
      );
      if (!r.rows[0]!.already && r.rows[0]!.n >= MAX_BLOCKS) {
        throw limitReached('blocks', `you can block at most ${MAX_BLOCKS} accounts`);
      }
      await client.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [blocker, blocked]);
      await client.query(`DELETE FROM friendships WHERE user_lo = $1 AND user_hi = $2`, [lo, hi]);
      await client.query(`DELETE FROM follow_requests WHERE (from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1)`, [blocker, blocked]);
      // Neither keeps a notice that names the other.
      await client.query(
        `DELETE FROM notifications
          WHERE (user_id = $1::uuid AND COALESCE(data->>'fromUserId', data->>'fromId') = $2::text)
             OR (user_id = $2::uuid AND COALESCE(data->>'fromUserId', data->>'fromId') = $1::text)`,
        [blocker, blocked],
      );
    });
    for (const listener of this.blockListeners) {
      await Promise.resolve()
        .then(() => listener(blocker, blocked))
        .catch(() => undefined);
    }
  }

  async unblock(blocker: string, blocked: string): Promise<void> {
    await this.pool.query(`DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`, [blocker, blocked]);
  }

  /**
   * Who this user has blocked, newest first. Blocking hides the other person everywhere, so this list is the only
   * place left to unblock them. Strictly `blocker_id = $1`: who blocked you must never appear, or the block stops
   * being silent. Soft-deleted accounts drop out, but their block rows stay in force if they come back.
   */
  async blocked(
    user: string,
    publicUrl: PublicUrl = () => null,
    limit = BLOCKS_PAGE_SIZE,
    offset = 0,
  ): Promise<{ blocked: BlockedUser[]; total: number }> {
    const rows = await this.pool.query<{
      id: string;
      username: string;
      display_name: string | null;
      profile_photo_key: string | null;
      selected_avatar_key: string | null;
      blocked_at: Date;
      total: number;
    }>(
      `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key,
              b.created_at AS blocked_at, count(*) OVER ()::int AS total
         FROM blocks b
         JOIN users u ON u.id = b.blocked_id
        WHERE b.blocker_id = $1 AND u.deleted_at IS NULL
        ORDER BY b.created_at DESC, u.username
        LIMIT $2 OFFSET $3`,
      [user, Math.min(Math.max(limit, 1), BLOCKS_PAGE_MAX), Math.max(offset, 0)],
    );

    // count(*) OVER () rides along with the page, except on an empty page past the end, where 0 would understate it.
    const total = rows.rows[0]?.total ?? (offset > 0 ? await this.blockedCount(user) : 0);

    return {
      total,
      blocked: rows.rows.map((r) => ({
        userId: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
        blockedAt: r.blocked_at.toISOString(),
      })),
    };
  }

  /** How many live accounts this user has blocked. */
  private async blockedCount(user: string): Promise<number> {
    const r = await this.pool.query<{ n: number }>(
      `SELECT count(*)::int n FROM blocks b JOIN users u ON u.id = b.blocked_id
        WHERE b.blocker_id = $1 AND u.deleted_at IS NULL`,
      [user],
    );
    return r.rows[0]?.n ?? 0;
  }

  /**
   * One page of `user`'s friends by username, with `total` from `count(*) OVER ()` so the true count costs no second
   * query. Paged because most callers draw a handful of avatars. `viewer` is who is looking (the owner by default,
   * null when signed out): someone else's list leaves out friends who are minors or have no age on record, unless the
   * viewer is that friend or one of their friends (users/age.ts `shownToSql`), and anyone with a block between them
   * and the viewer; the count agrees. A block ends a friendship, so your own list has nobody to leave out.
   */
  async list(
    user: string,
    publicUrl: PublicUrl = () => null,
    limit: number = FRIENDS_PAGE_MAX,
    offset = 0,
    viewer: string | null = user,
  ): Promise<{ total: number; friends: FriendSummary[] }> {
    const rows = await askOften<FriendRow & { total: number }>(
      this.pool,
      `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key,
              -- when somebody was here is for them and their friends, whoever's list they stand in
              CASE WHEN u.id = $4::uuid OR ${areFriendsSql('u.id', '$4::uuid')} THEN u.last_seen_at END AS last_seen_at,
              count(*) OVER ()::int AS total FROM friendships f
         JOIN users u ON u.id = CASE WHEN f.user_lo = $1 THEN f.user_hi ELSE f.user_lo END
        WHERE f.status = 'accepted' AND (f.user_lo = $1 OR f.user_hi = $1) AND u.deleted_at IS NULL
          -- a suspended or banned friend is nobody's to list until it ends (moderation/availability.ts)
          AND ${availableSql('u')}
          AND ($4::uuid = $1 OR ${shownToSql('u', '$4::uuid')})
          AND ${notBlockedSql('u.id', '$4::uuid')}
        ORDER BY u.username
        LIMIT $2 OFFSET $3`,
      [user, Math.min(Math.max(limit, 1), FRIENDS_PAGE_MAX), Math.max(offset, 0), viewer],
    );
    const now = new Date();
    // A page past the end has no row to carry the count, and 0 would say the list is empty rather than finished.
    const total = rows.rows[0]?.total ?? (offset > 0 ? await this.activeFriendCount(user, viewer) : 0);
    return { total, friends: rows.rows.map((r) => toFriendSummary(r, publicUrl, now)) };
  }

  /**
   * Friends who still have an account, exactly the set `list` pages over, so the heading agrees with the list.
   */
  private async activeFriendCount(user: string, viewer: string | null): Promise<number> {
    const r = await this.pool.query<{ n: number }>(
      `SELECT count(*)::int n FROM friendships f
         JOIN users u ON u.id = CASE WHEN f.user_lo = $1 THEN f.user_hi ELSE f.user_lo END
        WHERE f.status = 'accepted' AND (f.user_lo = $1 OR f.user_hi = $1) AND u.deleted_at IS NULL
          AND ${availableSql('u')}
          AND ($2::uuid = $1 OR ${shownToSql('u', '$2::uuid')})
          AND ${notBlockedSql('u.id', '$2::uuid')}`,
      [user, viewer],
    );
    return r.rows[0]!.n;
  }

  /**
   * Friends of friends, ranked by mutual friends. Excludes self, whoever the user follows or is followed by, blocks, profiles hidden from discovery, and anyone not known to be an adult. Empty for a user
   * with no friends.
   */
  async suggestions(user: string, publicUrl: PublicUrl = () => null, limit = 10): Promise<SuggestedFriend[]> {
    const rows = await this.pool.query<FriendRow & { mutual: number }>(
      `WITH my_friends AS (
         SELECT CASE WHEN user_lo = $1 THEN user_hi ELSE user_lo END AS fid
           FROM friendships
          WHERE status = 'accepted' AND (user_lo = $1 OR user_hi = $1)
       )
       SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, NULL::timestamptz AS last_seen_at,
              count(*)::int AS mutual
         FROM my_friends mf
         JOIN friendships f2
           ON f2.status = 'accepted' AND (f2.user_lo = mf.fid OR f2.user_hi = mf.fid)
         JOIN users u
           ON u.id = CASE WHEN f2.user_lo = mf.fid THEN f2.user_hi ELSE f2.user_lo END
        WHERE u.id <> $1
          AND u.deleted_at IS NULL
          AND ${availableSql('u')}
          AND u.profile_visibility <> 'nobody'
          AND NOT ${notKnownAdultSql('u')}
          -- a guest cannot be befriended, so is never suggested (auth/guest.ts)
          AND NOT u.guest
          AND u.id NOT IN (SELECT fid FROM my_friends)
          AND NOT EXISTS (SELECT 1 FROM follow_requests q WHERE (q.from_id = $1 AND q.to_id = u.id) OR (q.from_id = u.id AND q.to_id = $1))
          AND NOT EXISTS (
            SELECT 1 FROM friendships fp
             WHERE fp.status = 'pending'
               AND ((fp.user_lo = $1 AND fp.user_hi = u.id) OR (fp.user_lo = u.id AND fp.user_hi = $1))
          )
          AND NOT EXISTS (
            SELECT 1 FROM blocks b
             WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
          )
        GROUP BY u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
        ORDER BY mutual DESC, u.username
        LIMIT $2`,
      [user, limit],
    );
    const now = new Date();
    return rows.rows.map((r) => ({ ...toFriendSummary(r, publicUrl, now), mutualCount: r.mutual }));
  }

  /**
   * Where `viewer` stands with `target`, for the follow button. A viewer not known to be an adult is not told that
   * somebody follows them: it reads as 'none', and following them back makes the friendship.
   */
  async statusBetween(viewer: string, target: string): Promise<FriendEdgeStatus> {
    return (await this.statusesBetween(viewer, [target])).get(target)!;
  }

  /**
   * `statusBetween` for each of `targets` in one query: blocks either way, the pair's row, and whether the viewer may be
   * told who follows them (never a minor or an account with no age on record).
   */
  async statusesBetween(viewer: string, targets: readonly string[]): Promise<Map<string, FriendEdgeStatus>> {
    const out = new Map<string, FriendEdgeStatus>();
    if (targets.length === 0) return out;
    const pairs = targets.map((t) => canonicalPair(viewer, t));
    const rows = await this.pool.query<{ n: number; blocked: boolean; status: string | null; requested_by: string | null; asked: boolean; shielded: boolean }>(
      `SELECT t.n::int AS n,
              EXISTS (SELECT 1 FROM blocks b
                       WHERE (b.blocker_id = $1 AND b.blocked_id = t.target) OR (b.blocker_id = t.target AND b.blocked_id = $1)) AS blocked,
              f.status, f.requested_by,
              EXISTS (SELECT 1 FROM follow_requests q WHERE q.from_id = $1 AND q.to_id = t.target AND q.withdrawn_at IS NULL) AS asked,
              COALESCE((SELECT ${notKnownAdultSql('u')} FROM users u WHERE u.id = $1), true) AS shielded
         FROM unnest($2::uuid[], $3::uuid[], $4::uuid[]) WITH ORDINALITY AS t(target, lo, hi, n)
         LEFT JOIN friendships f ON f.user_lo = t.lo AND f.user_hi = t.hi`,
      [viewer, targets, pairs.map((p) => p.lo), pairs.map((p) => p.hi)],
    );
    for (const r of rows.rows) {
      const target = targets[r.n - 1]!;
      let status: FriendEdgeStatus;
      if (r.blocked) status = 'blocked';
      else if (r.status === null) status = 'none';
      else if (r.status === 'accepted') status = 'friends';
      else if (r.requested_by === viewer) status = 'following';
      else status = r.shielded ? 'none' : 'follower';
      out.set(target, r.asked ? (whenAsked(status) as FriendEdgeStatus) : status);
    }
    return out;
  }

  /** Accepted friend ids. */
  async friendIds(user: string): Promise<string[]> {
    const rows = await this.pool.query<{ id: string }>(
      `SELECT CASE WHEN user_lo = $1 THEN user_hi ELSE user_lo END AS id
         FROM friendships WHERE status = 'accepted' AND (user_lo = $1 OR user_hi = $1)`,
      [user],
    );
    return rows.rows.map((r) => r.id);
  }
}
