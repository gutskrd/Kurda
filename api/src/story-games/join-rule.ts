import type pg from 'pg';
import type { GameAccess } from '@kurda/shared';
import { areFriendsSql, playBandSql } from '../users/age.js';

type Executor = Pick<pg.Pool, 'query'>;

/** What the join rule looks at, gathered for one joiner and one game. */
export interface JoinFacts {
  /** the host removed them from this game earlier */
  removed: boolean;
  /** a block, either way, between the joiner and anyone in the game (present, gone or removed) */
  blocked: boolean;
  access: GameAccess;
  /** the joiner is in the host's age band (`playBandSql`), which an account without a band never is */
  sameBandAsHost: boolean;
  /** the joiner is the host (coming back to their own game) */
  isHost: boolean;
  friendsWithHost: boolean;
  /** the host shared the game into a group chat the joiner is a member of */
  inSharedGroup: boolean;
}

/**
 * Who may join a game: the rule every online game shares (contract §B2; the play module's `canJoin` draws the same
 * lines).
 *
 * Never anyone the host removed, nor anyone with a block either way against anyone in the game (checked against the
 * whole roster, so a block keeps someone out of every lobby you are in). Then:
 * - an 'open' game takes only the host's age band (13–15, 16–17 or 18+), even as the host's friend, and a guest, a
 *   child's profile or an account of unknown age joins none, so no adult stranger is ever in a teen's game;
 * - a 'friends' game takes the host's accepted friends and the members of a group chat it was shared into. Groups are
 *   private (owners and admins add only their own friends), so that brings nobody new to a child.
 *
 * A group still marked OPEN from before all groups became private (`groups.privacy`) admits nobody on that basis: its
 * members were not chosen, and a friends game may hold the host's fifteen-year-old friend.
 *
 * A refusal is never explained: it looks exactly like a game that does not exist.
 */
export function canJoin(f: JoinFacts): boolean {
  if (f.removed || f.blocked) return false;
  if (f.access === 'open') return f.sameBandAsHost;
  return f.isHost || f.friendsWithHost || f.inSharedGroup;
}

/** The facts for `canJoin`, in one query. */
export async function joinFacts(
  executor: Executor,
  game: { id: string; hostId: string | null; access: GameAccess; chatGroupId: string | null },
  joinerId: string,
): Promise<JoinFacts> {
  const res = await executor.query<{
    removed: boolean;
    blocked: boolean;
    same_band: boolean;
    friends: boolean;
    in_group: boolean;
  }>(
    `SELECT
       EXISTS (SELECT 1 FROM story_game_players p WHERE p.game_id = $1 AND p.user_id = $2 AND p.removed) AS removed,
       EXISTS (SELECT 1 FROM story_game_players p JOIN blocks b
                 ON (b.blocker_id = p.user_id AND b.blocked_id = $2) OR (b.blocker_id = $2 AND b.blocked_id = p.user_id)
                WHERE p.game_id = $1 AND p.user_id <> $2) AS blocked,
       COALESCE((SELECT ${playBandSql('u')} = ${playBandSql('h')} FROM users u, users h
                  WHERE u.id = $2 AND u.deleted_at IS NULL AND h.id = $3 AND h.deleted_at IS NULL), false) AS same_band,
       ($3::uuid IS NOT NULL AND ${areFriendsSql('$2::uuid', '$3::uuid')}) AS friends,
       ($4::uuid IS NOT NULL AND EXISTS (
          SELECT 1 FROM group_members gm JOIN groups g ON g.id = gm.group_id
           WHERE gm.group_id = $4 AND gm.user_id = $2
             AND g.archived_at IS NULL AND g.privacy <> 'open')) AS in_group`,
    [game.id, joinerId, game.hostId, game.chatGroupId],
  );
  const r = res.rows[0]!;
  return {
    removed: r.removed,
    blocked: r.blocked,
    access: game.access,
    sameBandAsHost: r.same_band,
    isHost: game.hostId === joinerId,
    friendsWithHost: r.friends,
    inSharedGroup: r.in_group,
  };
}
