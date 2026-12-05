import type pg from 'pg';
import type { GameAccess } from '@kurda/shared';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { areFriendsSql, notKnownAdultSql } from '../users/age.js';

type Executor = Pick<pg.Pool, 'query'>;

/** What the join rule looks at, for one person and one game. */
export interface JoinCheck {
  joinerId: string;
  /** null when the host's account is gone: nobody new joins a game without one */
  hostId: string | null;
  access: GameAccess;
  /** everyone in the game the host has not removed — still there or gone */
  memberIds: readonly string[];
  /** the group chat the host shared the game into, if any */
  chatGroupId: string | null;
  /** The host removed the joiner from this game earlier. */
  removed: boolean;
}

/**
 * Who may join a game, one rule for Peyvok Battle, Rhyme Match and Stories.
 * Never anyone the host removed, and never anyone with a block either way against anyone in the game, present or
 * gone. Then:
 *
 * - an 'open' game takes only known adults, friends of the host included; only a known adult can open one, so a child
 *   is never in a game strangers can walk into;
 * - a 'friends' game takes the host's friends and the members of a group chat it was shared into, while the host is
 *   still a member. Every group is private and filled by members' own friends, so this brings no stranger to a child.
 *
 * A game shared into a formerly open group (`groups.privacy` 'open', migration 1751000420000) admits nobody on that
 * account: its members are strangers, and a friends game may hold the host's teenage friend. A host who wants them
 * opens the game instead. The answer is never explained: callers turn every no into the same "not found", so a
 * refusal reveals nothing about age or blocks.
 */
export async function canJoin(executor: Executor, check: JoinCheck): Promise<boolean> {
  return (await canJoinEach(executor, check, [{ id: check.joinerId, removed: check.removed }]))[0]!;
}

/** `canJoin` for several people asking to join the same game, in their order, in one query. */
export async function canJoinEach(
  executor: Executor,
  game: Omit<JoinCheck, 'joinerId' | 'removed'>,
  joiners: ReadonlyArray<{ id: string; removed: boolean }>,
): Promise<boolean[]> {
  const asked = joiners.filter((j) => !j.removed);
  if (game.hostId === null || asked.length === 0) return joiners.map(() => false);
  // everyone in the game; a joiner is left out of their own block check
  const everyone = [...new Set([game.hostId, ...game.memberIds])];
  const res = await executor.query<{ n: number; blocked: boolean; adult: boolean; friends: boolean; in_group: boolean }>(
    `SELECT t.n::int AS n,
       EXISTS (SELECT 1 FROM blocks b
                WHERE (b.blocker_id = t.id AND b.blocked_id = ANY($2::uuid[]) AND b.blocked_id <> t.id)
                   OR (b.blocked_id = t.id AND b.blocker_id = ANY($2::uuid[]) AND b.blocker_id <> t.id)) AS blocked,
       COALESCE((SELECT NOT ${notKnownAdultSql('u')} FROM users u WHERE u.id = t.id AND u.deleted_at IS NULL), false) AS adult,
       ${areFriendsSql('t.id', '$3::uuid')} AS friends,
       ($4::uuid IS NOT NULL AND EXISTS (
          SELECT 1 FROM group_members gm JOIN groups g ON g.id = gm.group_id
           WHERE gm.group_id = $4 AND gm.user_id = t.id
             AND g.archived_at IS NULL AND g.privacy <> 'open'
             AND EXISTS (SELECT 1 FROM group_members h WHERE h.group_id = $4 AND h.user_id = $3))) AS in_group
       FROM unnest($1::uuid[]) WITH ORDINALITY AS t(id, n)`,
    [asked.map((j) => j.id), everyone, game.hostId, game.chatGroupId],
  );
  const allowed = new Map<string, boolean>();
  for (const r of res.rows) {
    const id = asked[r.n - 1]!.id;
    if (r.blocked) allowed.set(id, false);
    else if (game.access === 'open') allowed.set(id, r.adult);
    else allowed.set(id, id === game.hostId || r.friends || r.in_group);
  }
  return joiners.map((j) => !j.removed && allowed.get(j.id) === true);
}

/** How a joiner stands to a family game's host: whether the joiner is a child's profile, and whether the two share a family. */
export interface Kin {
  child: boolean;
  /** in the host's family, with no block either way against anyone in the game */
  family: boolean;
}

/**
 * The family rule for a game made for families (a quiz night): a 'friends' lobby takes the host's family, children
 * included, besides whom `canJoin` admits; a child's profile joins only such a lobby, and only its own family's. Asked
 * beside `canJoin`, with the same no for a block either way against anyone in the game.
 */
export async function kinOf(executor: Executor, check: Omit<JoinCheck, 'access' | 'chatGroupId' | 'removed'>): Promise<Kin> {
  if (check.hostId === null) return { child: false, family: false };
  const everyone = [...new Set([check.hostId, ...check.memberIds])];
  const res = await executor.query<{ child: boolean; family: boolean }>(
    `SELECT u.kind = 'child' AS child,
       (EXISTS (SELECT 1 FROM family_members a JOIN family_members b ON b.family_id = a.family_id
                 WHERE a.user_id = u.id AND b.user_id = $2)
        AND NOT EXISTS (SELECT 1 FROM blocks bl
                         WHERE (bl.blocker_id = u.id AND bl.blocked_id = ANY($3::uuid[]) AND bl.blocked_id <> u.id)
                            OR (bl.blocked_id = u.id AND bl.blocker_id = ANY($3::uuid[]) AND bl.blocker_id <> u.id))) AS family
       FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [check.joinerId, check.hostId, everyone],
  );
  return { child: res.rows[0]?.child ?? false, family: res.rows[0]?.family ?? false };
}

/**
 * The players `viewerId` may not exchange free text with in a game where players write to each other: anyone with a
 * block either way, and, when either is a minor or of unknown age, anyone not their friend. Symmetric, so neither
 * sees what the other may not. This keeps a child in a friends lobby of strangers from writing to or reading them.
 */
export async function textApart(executor: Executor, viewerId: string, otherIds: readonly string[]): Promise<Set<string>> {
  const others = [...new Set(otherIds)].filter((id) => id !== viewerId);
  if (others.length === 0) return new Set();
  const res = await executor.query<{ id: string }>(
    `SELECT o.id FROM users v JOIN users o ON o.id = ANY($2::uuid[]) AND o.deleted_at IS NULL
      WHERE v.id = $1
        AND (EXISTS (SELECT 1 FROM blocks b
                      WHERE (b.blocker_id = v.id AND b.blocked_id = o.id) OR (b.blocker_id = o.id AND b.blocked_id = v.id))
             OR ((${notKnownAdultSql('v')} OR ${notKnownAdultSql('o')}) AND NOT ${areFriendsSql('v.id', 'o.id')}))`,
    [viewerId, others],
  );
  return new Set(res.rows.map((r) => r.id));
}

/**
 * Whether `joinerId` may sit with these members in a game where players write to each other: none is someone they may
 * not exchange text with (`textApart`). Asked alongside `canJoin`, so minors only ever sit with their friends.
 */
export async function maySitTogether(executor: Executor, joinerId: string, memberIds: readonly string[]): Promise<boolean> {
  return (await textApart(executor, joinerId, memberIds)).size === 0;
}

/** Whether someone may open a game to every adult with the link: a known adult now. */
export async function mayHostOpen(executor: Executor, userId: string): Promise<boolean> {
  const res = await executor.query<{ adult: boolean }>(
    `SELECT NOT ${notKnownAdultSql('u')} AS adult FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [userId],
  );
  return res.rows[0]?.adult ?? false;
}

/** A name and face one player may be shown for another. */
export interface Identity {
  name: string;
  avatarUrl: string | null;
}

/**
 * The identity rule: the players whose name and picture `viewerId` may see, friends, their own family and, in an 'open'
 * game (all known adults by the join rule), anyone without a block either way. Everyone else is "Player N" with the
 * default picture, so a missing name means only "not my friend". The viewer's own entry is the caller's to fill.
 */
export async function identities(
  executor: Executor,
  viewerId: string,
  userIds: readonly string[],
  access: GameAccess,
  publicUrl: PublicUrl = () => null,
): Promise<Map<string, Identity>> {
  const others = [...new Set(userIds)].filter((id) => id !== viewerId);
  const shown = new Map<string, Identity>();
  if (others.length === 0) return shown;
  const res = await executor.query<{
    id: string;
    username: string;
    display_name: string | null;
    profile_photo_key: string | null;
    selected_avatar_key: string | null;
  }>(
    `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
       FROM users u
      WHERE u.id = ANY($2::uuid[]) AND u.deleted_at IS NULL
        AND (${areFriendsSql('u.id', '$1::uuid')}
             OR (($3 = 'open' OR EXISTS (SELECT 1 FROM family_members fa JOIN family_members fb ON fb.family_id = fa.family_id
                                          WHERE fa.user_id = u.id AND fb.user_id = $1))
                 AND NOT EXISTS (
                   SELECT 1 FROM blocks b
                    WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1))))`,
    [viewerId, others, access],
  );
  for (const r of res.rows) {
    shown.set(r.id, {
      name: r.display_name?.trim() || r.username,
      avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
    });
  }
  return shown;
}
