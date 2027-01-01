import type pg from 'pg';
import {
  GAME_NAMES,
  DECLINE_COOLDOWN_MINUTES,
  INVITE_TTL_MINUTES,
  MAX_INVITEES_PER_REQUEST,
  MAX_PENDING_PLAY_INVITES,
  REMATCH_OFFER_SECONDS,
  DAILY_PLAY_USED,
  dailyPlayOf,
  isRetiredGame,
  normalizeJoinCode,
  playersWrite,
  type ChatGameRef,
  type DeclineReason,
  type IncomingInvite,
  type InviteLists,
  type InviteStatus,
  type InviteSummary,
  type JoinedByCode,
  type LobbyCard,
  type OutgoingInviteState,
  type PlayGame,
  type RematchState,
} from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { limitReached, lockPersonFor } from '../limits/limits.js';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import type { FriendService } from '../friends/service.js';
import type { MessagePushes } from '../chat/message-push.js';
import type { Notification } from '../push/service.js';
import { areFriendsSql } from '../users/age.js';
import { canJoinEach } from './access.js';
import { gameNotFound } from './errors.js';
import { MULTI_GAME_TITLES } from '../mp/titles.js';
import type { DailyPlayService } from '../plus/daily-play.js';
import type { PlayEvents } from './events.js';
import type { LobbyFacts, PlayAdapter } from './types.js';

interface Log {
  warn: (obj: unknown, msg: string) => void;
}

/** What the play layer uses of the services around it — narrow, so tests can stand in for them. */
export interface PlayDeps {
  adapters: readonly PlayAdapter[];
  events: PlayEvents;
  friends: Pick<FriendService, 'statusesBetween'>;
  inbox: { record(userId: string, notification: Notification): Promise<void> };
  chat: { sendCard(from: string, to: string, card: ChatGameRef, publicUrl?: PublicUrl): Promise<unknown> };
  groupChat: { sendCard(userId: string, groupId: string, card: ChatGameRef, publicUrl?: PublicUrl): Promise<unknown> };
  groups: { memberRole(groupId: string, userId: string): Promise<string | null> };
  now?: () => Date;
  log?: Log;
  publicUrl?: PublicUrl;
  /** The day's round of each game (plus/daily-play.ts): the host's, asked for with a lobby and taken as the game starts. */
  dailyPlay?: Pick<DailyPlayService, 'check' | 'take'>;
  /** The friend's phones, told of an invite that reaches them as a message from the host would be. */
  pushes?: Pick<MessagePushes, 'direct'>;
}

/** How a game is named in an inbox entry's English fallback text; clients write their own from `data`. */
const INVITED_TO: Record<PlayGame, string> = {
  'wordle-battle': GAME_NAMES['wordle-battle'],
  'rhyme-match': GAME_NAMES['rhyme-match'],
  stories: 'a story quiz',
  ...MULTI_GAME_TITLES,
};

/** Every invite the host may have waiting is waiting; answers or expiries make room. */
function tooManyInvites(): AppError {
  return limitReached('play_invites_pending', `you have ${MAX_PENDING_PLAY_INVITES} invites waiting for an answer`);
}

/** How long answered invites stay in the host's list, so "can't play right now" is seen. */
const OUTGOING_HOURS = 1;
/** Answered invites are kept this long, then deleted by the sweep. */
const KEEP_INVITE_DAYS = 30;
/** Deleting old invites and offers is not urgent: once an hour is plenty. */
const CLEANUP_EVERY_MS = 60 * 60 * 1000;
/** Cards of one read looked up side by side; each takes a few statements, and the pool is small. */
const CARD_READS_AT_ONCE = 4;

interface InviteRow {
  id: string;
  game: PlayGame;
  lobby_id: string;
  host_id: string;
  invitee_id: string;
  status: InviteStatus;
  decline_reason: DeclineReason | null;
  rematch_of: string | null;
  /** the join rule would refuse the friend: the host sees the invite, the friend never does */
  held: boolean;
  created_at: Date;
  expires_at: Date;
  responded_at: Date | null;
}

const INVITE_COLUMNS = `i.id, i.game, i.lobby_id, i.host_id, i.invitee_id, i.status, i.decline_reason, i.rematch_of, i.held, i.created_at, i.expires_at,
              i.responded_at`;

interface PersonRow {
  username: string;
  display_name: string | null;
  profile_photo_key: string | null;
  selected_avatar_key: string | null;
}

export interface CreateLobbyInput {
  game: PlayGame;
  settings: unknown;
  invite?: readonly string[];
  /** Where the host started it: a direct message with this friend (who is invited), or a group chat (which gets the card). */
  chat?: { userId: string } | { groupId: string };
}

/**
 * Starting a game with friends and playing again, the same for every online game (@kurda/shared `play`).
 *
 * - An invite is a `play_invites` row: one pending per host, friend and game (a newer replaces an older), at most
 *   MAX_PENDING_PLAY_INVITES waiting per host, lasting INVITE_TTL_MINUTES or until the lobby starts, fills or is
 *   called off. It reaches the friend as a card in their direct messages with the host, a `play_invite` banner event
 *   and an inbox entry. Only friends are invited; others are skipped silently and the host hears only a count. A
 *   friend the game would refuse is invited as far as the host can tell but held (`inviteTo`), so the count reveals
 *   neither minors nor blocks.
 * - Accepting is the game's own join, checked once under the game's lock; saying yes twice is the same as once.
 * - Two players play again when both ask (the rematch starts at once with both); with more, the host opens the next
 *   round and the others join with one tap. Nobody is put into a game they did not choose.
 */
export class PlayService {
  private readonly adapters = new Map<PlayGame, PlayAdapter>();
  private readonly now: () => Date;
  private readonly log: Log;
  private readonly publicUrl: PublicUrl;
  private lastCleanup = 0;

  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: PlayDeps,
  ) {
    for (const a of deps.adapters) {
      this.adapters.set(a.game, a);
      deps.events.attach(a.game, (id) => a.facts(id));
    }
    this.now = deps.now ?? (() => new Date());
    this.log = deps.log ?? { warn: () => undefined };
    this.publicUrl = deps.publicUrl ?? (() => null);
  }

  /** A game the play layer can drive; Stories only once its service is wired in. */
  adapter(game: PlayGame): PlayAdapter {
    const a = this.adapters.get(game);
    if (!a) throw new AppError('GAME_UNAVAILABLE', 404, 'this game cannot be played with friends here yet');
    return a;
  }

  // ---- starting a game ------------------------------------------------------------

  /**
   * `POST /play/lobbies`: a lobby with the host in it, its card posted where it was started, and friends asked. If a
   * group card cannot be posted (muted, no longer a member) the lobby is called off, since it was made for that group.
   */
  async createLobby(hostId: string, input: CreateLobbyInput): Promise<{ game: PlayGame; lobbyId: string; invited: number }> {
    const adapter = this.adapter(input.game);
    const groupId = input.chat && 'groupId' in input.chat ? input.chat.groupId : null;
    if (groupId && !(await this.deps.groups.memberRole(groupId, hostId))) {
      throw new AppError('NOT_A_MEMBER', 403, 'you are not in this group');
    }
    // a host with no invites left to send is told before a lobby is made for them
    const invitees = [...(input.invite ?? [])];
    if (input.chat && 'userId' in input.chat) invitees.push(input.chat.userId);
    if (invitees.length > 0 && (await this.pendingFrom(this.pool, hostId, this.now())) >= MAX_PENDING_PLAY_INVITES) {
      throw tooManyInvites();
    }
    await this.checkRound(hostId, input.game);
    const lobbyId = await adapter.create(hostId, input.settings, { chatGroupId: groupId });
    if (groupId) {
      try {
        await this.deps.groupChat.sendCard(hostId, groupId, { game: input.game, lobbyId }, this.publicUrl);
      } catch (err) {
        await adapter.cancel?.(hostId, lobbyId).catch(() => undefined);
        throw err;
      }
    }
    const invited = invitees.length > 0 ? (await this.inviteTo(hostId, input.game, lobbyId, invitees)).invited : 0;
    return { game: input.game, lobbyId, invited };
  }

  /**
   * `POST /play/invites`: the host asks friends into their lobby. Always "ok" with a count, never who was skipped or why.
   * The one refusal is the host's own limit (every MAX_PENDING_PLAY_INVITES waiting), said only when none went.
   */
  async invite(hostId: string, game: PlayGame, lobbyId: string, userIds: readonly string[]): Promise<{ invited: number }> {
    const { invited, limited } = await this.inviteTo(hostId, game, lobbyId, userIds);
    if (invited === 0 && limited) throw tooManyInvites();
    return { invited };
  }

  /** The invites `hostId` has out that are still waiting for an answer. */
  private async pendingFrom(executor: Pick<pg.Pool, 'query'>, hostId: string, now: Date): Promise<number> {
    const r = await executor.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM play_invites WHERE host_id = $1 AND status = 'pending' AND expires_at > $2`,
      [hostId, now],
    );
    return r.rows[0]!.n;
  }

  private async inviteTo(
    hostId: string,
    game: PlayGame,
    lobbyId: string,
    userIds: readonly string[],
  ): Promise<{ invited: number; limited: boolean }> {
    const adapter = this.adapter(game);
    const facts = await adapter.facts(lobbyId);
    if (!facts || !facts.memberIds.includes(hostId)) throw gameNotFound();
    if (facts.hostId !== hostId) throw new AppError('NOT_HOST', 403, 'only the host can invite people');
    if (facts.phase === 'cancelled') throw gameNotFound();
    if (!facts.joinable) throw new AppError('GAME_STARTED', 409, 'this game has already started');
    if (facts.activeIds.length >= facts.maxPlayers) throw new AppError('GAME_FULL', 409, 'this game is full');

    // Who played the game this lobby followed, so an invite to one of them says "again"; read here, never inside an
    // invite's transaction (see recordInvite).
    const before = facts.rematchOf ? await adapter.facts(facts.rematchOf) : null;

    const now = this.now();
    const wanted = [...new Set(userIds)].filter((id) => id !== hostId).slice(0, MAX_INVITEES_PER_REQUEST);
    const sent: InviteRow[] = [];
    const superseded: InviteRow[] = [];
    let invited = 0;
    let limited = false;
    // friends only; a block reads as 'blocked' here. Everyone asked, in one query
    const statuses = await this.deps.friends.statusesBetween(hostId, wanted);
    const asked = wanted.filter((id) => !facts.memberIds.includes(id) && !facts.removedIds.includes(id) && statuses.get(id) === 'friends');
    // A friend the game would refuse (a minor or unknown age in an open game, or a block with someone in it) is invited as
    // far as the host can tell: counted, listed as pending, expiring on time and carded in the DM, or `invited` would
    // detect minors and third-party blocks. The invite is held: the card reads 'unavailable' to them, and no banner,
    // inbox entry or event follows. Whether the game would take each of them is one query.
    const joinable = await canJoinEach(this.pool, facts, asked.map((id) => ({ id, removed: false })));
    for (const [i, inviteeId] of asked.entries()) {
      const held = !joinable[i];
      const rematchOf = before?.memberIds.includes(inviteeId) ? facts.rematchOf : null;
      const outcome = await this.recordInvite(hostId, inviteeId, facts, now, { held, rematchOf });
      if (outcome === 'cooldown') continue;
      if (outcome === 'limit') {
        // the host's own limit: nobody further down the list could be asked either
        limited = true;
        break;
      }
      invited++;
      if (outcome === 'unchanged') continue;
      sent.push(outcome.invite);
      if (outcome.replaced) superseded.push(outcome.replaced);
    }

    for (const old of superseded) {
      // the friend never saw a held invite go out, so they do not see it go either
      if (old.held) continue;
      await this.deps.events.tell(old.invitee_id, { type: 'play_invite_update', inviteId: old.id, status: 'cancelled' });
    }
    if (sent.length > 0) {
      // a host still inviting people is not idling
      await adapter.touch?.(lobbyId).catch(() => undefined);
      const host = await this.person(hostId);
      const summary = (await adapter.summary(lobbyId).catch(() => null)) ?? {};
      for (const row of sent) await this.deliver(row, host, summary);
      this.deps.events.changed(game, lobbyId);
    }
    return { invited, limited };
  }

  /**
   * One invite in one transaction under a lock on (host, friend, game): no new invite within DECLINE_COOLDOWN_MINUTES of
   * a "not now" to this game; the same lobby's pending invite is left as is (asking twice notifies once); any other
   * pending one is replaced. A new invite past the host's MAX_PENDING_PLAY_INVITES is not made ('limit'), counted under
   * the host's lock taken before the pair's, so a burst cannot slip under it. Everything is computed before taking the
   * pool client, and nothing else is asked of the pool until it is returned, so a burst cannot deadlock the pool.
   */
  private async recordInvite(
    hostId: string,
    inviteeId: string,
    facts: LobbyFacts,
    now: Date,
    { held, rematchOf }: { held: boolean; rematchOf: string | null },
  ): Promise<'cooldown' | 'limit' | 'unchanged' | { invite: InviteRow; replaced: InviteRow | null }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await lockPersonFor(client, 'play-invites', hostId);
      await client.query(`SELECT pg_advisory_xact_lock(hashtextextended('play-invite:' || $1 || ':' || $2 || ':' || $3, 0))`, [
        hostId,
        inviteeId,
        facts.game,
      ]);
      const declined = await client.query(
        `SELECT 1 FROM play_invites
          WHERE host_id = $1 AND invitee_id = $2 AND game = $3 AND status = 'declined'
            AND responded_at > $4::timestamptz - ($5 || ' minutes')::interval
          LIMIT 1`,
        [hostId, inviteeId, facts.game, now, String(DECLINE_COOLDOWN_MINUTES)],
      );
      if (declined.rowCount) {
        await client.query('COMMIT');
        return 'cooldown';
      }
      const pending = await client.query<InviteRow>(
        `SELECT * FROM play_invites WHERE host_id = $1 AND invitee_id = $2 AND game = $3 AND status = 'pending'`,
        [hostId, inviteeId, facts.game],
      );
      const old = pending.rows[0] ?? null;
      if (old && old.lobby_id === facts.lobbyId && old.expires_at > now) {
        await client.query('COMMIT');
        return 'unchanged';
      }
      // replacing one still waiting leaves as many waiting as before; anything else adds one
      const replacing = old !== null && old.expires_at > now;
      if (!replacing && (await this.pendingFrom(client, hostId, now)) >= MAX_PENDING_PLAY_INVITES) {
        await client.query('COMMIT');
        return 'limit';
      }
      let replaced: InviteRow | null = null;
      if (old) {
        const status: InviteStatus = old.expires_at > now ? 'cancelled' : 'expired';
        await client.query(`UPDATE play_invites SET status = $2, responded_at = $3 WHERE id = $1`, [old.id, status, now]);
        if (status === 'cancelled') replaced = old;
      }
      const row = await client.query<InviteRow>(
        `INSERT INTO play_invites (game, lobby_id, host_id, invitee_id, rematch_of, held, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7::timestamptz + ($8 || ' minutes')::interval)
         RETURNING *`,
        [facts.game, facts.lobbyId, hostId, inviteeId, rematchOf, held, now, String(INVITE_TTL_MINUTES)],
      );
      await client.query('COMMIT');
      return { invite: row.rows[0]!, replaced };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * The ways an invite reaches the friend, none of which may fail it: a card in their direct messages, the live
   * banner, a push to their phones, and the inbox (English fallback text; the apps write their own from `data`). A held
   * invite gets only the card, because the host's copy of the conversation shows it too; to the friend it reads
   * 'unavailable'.
   */
  private async deliver(row: InviteRow, host: { name: string; avatarUrl: string | null }, summary: InviteSummary): Promise<void> {
    const card: ChatGameRef = { game: row.game, lobbyId: row.lobby_id };
    await this.deps.chat.sendCard(row.host_id, row.invitee_id, card, this.publicUrl).catch((err: unknown) => {
      this.log.warn({ err }, 'invite card not posted');
    });
    if (row.held) return;
    await this.deps.events.tell(row.invitee_id, { type: 'play_invite', invite: toIncoming(row, host, summary) });
    void this.deps.pushes?.direct(row.host_id, row.invitee_id, { kind: 'game', body: null, game: { game: row.game } });
    await this.deps.inbox
      .record(row.invitee_id, {
        category: 'games',
        title: 'Game invite',
        body: `${host.name} invited you to ${row.game === 'stories' ? '' : 'play '}${INVITED_TO[row.game]}.`,
        data: { kind: 'play_invite', inviteId: row.id, game: row.game, lobbyId: row.lobby_id },
      })
      .catch((err: unknown) => this.log.warn({ err }, 'invite not recorded in the inbox'));
  }

  // ---- answering an invite --------------------------------------------------------

  /**
   * `POST /play/invites/:id/accept`: the game's own join; a second yes is the same yes. An invite whose lobby can no
   * longer be joined expires, answered with the join's own error (404, or 409 started or full).
   */
  async accept(userId: string, inviteId: string): Promise<{ game: PlayGame; lobbyId: string }> {
    const row = await this.ownInvite(inviteId, userId, 'invitee_id');
    const answer = { game: row.game, lobbyId: row.lobby_id };
    // An invite to a retired game leads nowhere and ends here, like one to a closed lobby.
    if (isRetiredGame(row.game)) {
      if (row.status === 'pending') await this.closeInvite(row, 'expired');
      throw gameNotFound();
    }
    if (row.status === 'accepted') return answer;
    if (row.status !== 'pending') throw new AppError('INVITE_CLOSED', 409, 'this invite is no longer open', { status: row.status });
    const outcome = await this.adapter(row.game).join(userId, row.lobby_id);
    if (outcome === 'joined' || outcome === 'already') {
      const done = await this.pool.query(
        `UPDATE play_invites SET status = 'accepted', responded_at = $2 WHERE id = $1 AND status = 'pending'`,
        [row.id, this.now()],
      );
      if (done.rowCount) await this.deps.events.tell(row.host_id, { type: 'play_invite_update', inviteId: row.id, status: 'accepted' });
      return answer;
    }
    await this.closeInvite(row, 'expired');
    if (outcome === 'started') throw new AppError('GAME_STARTED', 409, 'this game has already started');
    if (outcome === 'full') throw new AppError('GAME_FULL', 409, 'this game is full');
    throw gameNotFound();
  }

  /**
   * `POST /play/join {code}`: a code names one open lobby across the games (migration game-join-codes), and joining is
   * that game's own join, so the join rule decides as for an invite. Every refusal and an unused code are the same 404;
   * a code is cleared when its game starts. 409 is only for a story game whose questions began while its code was being
   * shared, or a full one.
   *
   * A child's profile asks with `chatFree` (`POST /me/code-games/join`), so a code to a game where players write to
   * each other is a code to nothing.
   */
  async joinByCode(userId: string, input: string, opts: { chatFree?: boolean } = {}): Promise<JoinedByCode> {
    const code = normalizeJoinCode(input);
    if (!code) throw gameNotFound();
    // the multiplayer learning games share one table, which names its game
    const found = await this.pool.query<{ game: PlayGame; id: string }>(
      `SELECT 'wordle-battle' AS game, id FROM wordle_battles WHERE code = $1
       UNION ALL SELECT 'rhyme-match', id FROM rhyme_matches WHERE code = $1
       UNION ALL SELECT 'stories', id FROM story_games WHERE code = $1
       UNION ALL SELECT game, id FROM game_lobbies WHERE code = $1
       LIMIT 1`,
      [code],
    );
    const row = found.rows[0];
    // A code left on a lobby of a retired game is nobody's code.
    if (!row || isRetiredGame(row.game) || (opts.chatFree && playersWrite(row.game))) throw gameNotFound();
    const outcome = await this.adapter(row.game).join(userId, row.id);
    if (outcome === 'joined' || outcome === 'already') return { game: row.game, lobbyId: row.id };
    if (outcome === 'started') throw new AppError('GAME_STARTED', 409, 'this game has already started');
    if (outcome === 'full') throw new AppError('GAME_FULL', 409, 'this game is full');
    throw gameNotFound();
  }

  /** `GET /me/code-games`: whether a child's parent lets them join open games with a code, besides their family's. */
  async codeGamesAllowed(childId: string): Promise<{ allowed: boolean }> {
    const res = await this.pool.query<{ allowed: boolean }>(`SELECT code_games_allowed AS allowed FROM child_profiles WHERE user_id = $1`, [childId]);
    return { allowed: res.rows[0]?.allowed ?? false };
  }

  /** `POST /play/invites/:id/decline`: "not now", with a preset reason the host sees softly worded. */
  async decline(userId: string, inviteId: string, reason: DeclineReason | null): Promise<void> {
    const row = await this.ownInvite(inviteId, userId, 'invitee_id');
    if (row.status !== 'pending') return;
    const res = await this.pool.query(
      `UPDATE play_invites SET status = 'declined', decline_reason = $2, responded_at = $3 WHERE id = $1 AND status = 'pending'`,
      [row.id, reason, this.now()],
    );
    if (res.rowCount) {
      await this.deps.events.tell(row.host_id, {
        type: 'play_invite_update',
        inviteId: row.id,
        status: 'declined',
        declineReason: reason,
      });
    }
  }

  /** `DELETE /play/invites/:id`: the host takes an invite back; the friend's banner goes. */
  async cancel(hostId: string, inviteId: string): Promise<void> {
    const row = await this.ownInvite(inviteId, hostId, 'host_id');
    if (row.status !== 'pending') return;
    await this.closeInvite(row, 'cancelled');
  }

  /** `GET /play/invites`: the banners to show, and the host's list of answers. */
  async lists(userId: string): Promise<InviteLists> {
    const now = this.now();
    await this.pool.query(
      `UPDATE play_invites SET status = 'expired', responded_at = expires_at
        WHERE status = 'pending' AND expires_at <= $2 AND (invitee_id = $1 OR host_id = $1)`,
      [userId, now],
    );
    const incomingRows = await askOften<InviteRow & PersonRow>(
      this.pool,
      `SELECT ${INVITE_COLUMNS}, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
         FROM play_invites i JOIN users u ON u.id = i.host_id
        WHERE i.invitee_id = $1 AND i.status = 'pending' AND NOT i.held AND u.deleted_at IS NULL
          -- still friends (a block ends a friendship), as when it was sent
          AND ${areFriendsSql('i.host_id', '$1::uuid')}
        ORDER BY i.created_at DESC LIMIT 20`,
      [userId],
    );
    const incoming: IncomingInvite[] = [];
    for (const r of incomingRows.rows) {
      const adapter = this.adapters.get(r.game);
      const facts = adapter ? await adapter.facts(r.lobby_id) : null;
      // a lobby that cannot be joined any more takes its invite with it
      if (!adapter || !facts || !facts.joinable || facts.activeIds.length >= facts.maxPlayers) {
        await this.closeInvite(r, 'expired');
        continue;
      }
      const summary = (await adapter.summary(r.lobby_id).catch(() => null)) ?? {};
      incoming.push(toIncoming(r, this.personOf(r), summary));
    }

    const outgoingRows = await askOften<InviteRow & PersonRow>(
      this.pool,
      `SELECT ${INVITE_COLUMNS}, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
         FROM play_invites i JOIN users u ON u.id = i.invitee_id
        WHERE i.host_id = $1 AND i.status <> 'cancelled' AND u.deleted_at IS NULL
          AND i.created_at > $2::timestamptz - ($3 || ' hours')::interval
          AND NOT EXISTS (SELECT 1 FROM blocks b
                           WHERE (b.blocker_id = $1 AND b.blocked_id = i.invitee_id)
                              OR (b.blocker_id = i.invitee_id AND b.blocked_id = $1))
        ORDER BY i.created_at DESC LIMIT 50`,
      [userId, now, String(OUTGOING_HOURS)],
    );
    const groups = new Map<string, { game: PlayGame; lobbyId: string; invitees: OutgoingInviteState[] }>();
    for (const r of outgoingRows.rows) {
      // Invites for a retired game are nothing a host can still act on.
      if (isRetiredGame(r.game)) continue;
      const key = `${r.game}:${r.lobby_id}`;
      let group = groups.get(key);
      if (!group) {
        group = { game: r.game, lobbyId: r.lobby_id, invitees: [] };
        groups.set(key, group);
      }
      const who = this.personOf(r);
      group.invitees.push({
        inviteId: r.id,
        userId: r.invitee_id,
        name: who.name,
        avatarUrl: who.avatarUrl,
        status: r.status,
        declineReason: r.decline_reason,
      });
    }
    return { incoming, outgoing: [...groups.values()] };
  }

  // ---- chat cards -------------------------------------------------------------------

  /** `GET /play/cards/:game/:lobbyId`: a card's live state, or 'unavailable'. */
  async card(viewerId: string, game: PlayGame, lobbyId: string): Promise<LobbyCard> {
    const adapter = this.adapters.get(game);
    if (!adapter) {
      return { game, lobbyId, status: 'unavailable', players: 0, maxPlayers: 0, summary: {}, canJoin: false, isMember: false };
    }
    return adapter.card(viewerId, lobbyId);
  }

  /**
   * `GET /play/cards`: several cards in the order asked, each read once however often it is named, a few at a time so a
   * long chat never takes the whole pool.
   */
  async cards(viewerId: string, refs: ReadonlyArray<{ game: PlayGame; lobbyId: string }>): Promise<LobbyCard[]> {
    const key = (ref: { game: PlayGame; lobbyId: string }): string => `${ref.game}:${ref.lobbyId}`;
    const unique = [...new Map(refs.map((ref) => [key(ref), ref])).values()];
    const read = new Map<string, LobbyCard>();
    for (let i = 0; i < unique.length; i += CARD_READS_AT_ONCE) {
      const part = unique.slice(i, i + CARD_READS_AT_ONCE);
      const cards = await Promise.all(part.map((ref) => this.card(viewerId, ref.game, ref.lobbyId)));
      part.forEach((ref, at) => read.set(key(ref), cards[at]!));
    }
    return refs.map((ref) => read.get(key(ref))!);
  }

  // ---- playing again ----------------------------------------------------------------

  /** `GET /play/:game/:lobbyId/rematch`, for a member of the game. */
  async rematchState(userId: string, game: PlayGame, lobbyId: string): Promise<RematchState> {
    const facts = await this.memberFacts(userId, game, lobbyId);
    return this.stateFor(userId, facts);
  }

  /**
   * `POST /play/:game/:lobbyId/rematch`. Two players: record the offer and start the rematch once both have offered.
   * More: the host alone opens the next round.
   */
  async offerRematch(userId: string, game: PlayGame, lobbyId: string): Promise<RematchState> {
    const adapter = this.adapter(game);
    let facts = await this.memberFacts(userId, game, lobbyId);
    if (facts.phase !== 'finished') throw new AppError('NOT_FINISHED', 409, 'this game has not finished');
    if (facts.nextLobbyId) return this.stateFor(userId, facts);

    if (facts.rematchKind === 'round') {
      if (facts.hostId !== userId) throw new AppError('NOT_HOST', 403, 'only the host can open the next round');
      await this.checkRound(userId, game);
      await adapter.openNextRound(userId, lobbyId);
    } else {
      const other = facts.memberIds.find((id) => id !== userId);
      if (!other) throw new AppError('NOT_A_PAIR', 409, 'a rematch is for two players');
      // whoever asks first hosts the rematch, so it is their round of the day; the other, saying yes, joins it for free
      if (!(await this.offerStanding(game, lobbyId, other))) await this.checkRound(userId, game, [other]);
      const both = await this.recordOffer(game, lobbyId, userId, other);
      if (both) {
        const counted = dailyPlayOf(game);
        const { dailyPlay } = this.deps;
        try {
          await adapter.startPairRematch(lobbyId, counted && dailyPlay ? (db) => dailyPlay.take(other, counted, { db, others: [userId], whole: true }) : undefined);
        } catch (err) {
          // The join rule said no (a block since, a group left), or whoever asked has played the day's round elsewhere
          // since: no rematch, and no reason given.
          if (!(err instanceof AppError && (err.code === 'GAME_NOT_FOUND' || err.code === DAILY_PLAY_USED))) throw err;
        }
      }
    }
    facts = (await adapter.facts(lobbyId)) ?? facts;
    await this.rematchChanged(facts);
    return this.stateFor(userId, facts);
  }

  /** `DELETE /play/:game/:lobbyId/rematch`: "no thanks" or leaving the results withdraws the offer. */
  async declineRematch(userId: string, game: PlayGame, lobbyId: string): Promise<RematchState> {
    const facts = await this.memberFacts(userId, game, lobbyId);
    if (facts.rematchKind === 'pair' && !facts.nextLobbyId) {
      await this.pool.query(
        `INSERT INTO play_rematches (game, lobby_id, user_id, created_at, declined_at) VALUES ($1, $2, $3, $4, $4)
         ON CONFLICT (game, lobby_id, user_id) DO UPDATE SET declined_at = EXCLUDED.declined_at`,
        [game, lobbyId, userId, this.now()],
      );
      await this.rematchChanged(facts);
    }
    return this.stateFor(userId, facts);
  }

  /** Refuses a new game when its host has played the day's round of it (plus/daily-play.ts). */
  private async checkRound(hostId: string, game: PlayGame, others: readonly string[] = []): Promise<void> {
    const counted = dailyPlayOf(game);
    if (counted) await this.deps.dailyPlay?.check(hostId, counted, others);
  }

  /** Whether `userId` has an offer standing to play `lobbyId` again. */
  private async offerStanding(game: PlayGame, lobbyId: string, userId: string): Promise<boolean> {
    const res = await this.pool.query<{ created_at: Date; declined_at: Date | null }>(
      `SELECT created_at, declined_at FROM play_rematches WHERE game = $1 AND lobby_id = $2 AND user_id = $3`,
      [game, lobbyId, userId],
    );
    return standing(res.rows[0], this.now());
  }

  /** Records an offer; true when the other player's offer is standing too. */
  private async recordOffer(game: PlayGame, lobbyId: string, userId: string, otherId: string): Promise<boolean> {
    const now = this.now();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Both offers are judged under one lock, so two players tapping at once cannot each miss the other's.
      await client.query(`SELECT pg_advisory_xact_lock(hashtextextended('play-rematch:' || $1 || ':' || $2, 0))`, [game, lobbyId]);
      await client.query(
        `INSERT INTO play_rematches (game, lobby_id, user_id, created_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (game, lobby_id, user_id) DO UPDATE SET created_at = EXCLUDED.created_at, declined_at = NULL`,
        [game, lobbyId, userId, now],
      );
      const theirs = await client.query<{ created_at: Date; declined_at: Date | null }>(
        `SELECT created_at, declined_at FROM play_rematches WHERE game = $1 AND lobby_id = $2 AND user_id = $3`,
        [game, lobbyId, otherId],
      );
      await client.query('COMMIT');
      return standing(theirs.rows[0], now);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  private async stateFor(userId: string, facts: LobbyFacts): Promise<RematchState> {
    const finished = facts.phase === 'finished';
    if (facts.rematchKind === 'round') {
      return {
        kind: 'round',
        offeredByMe: false,
        offeredByOther: false,
        otherDeclined: false,
        nextLobbyId: facts.nextLobbyId,
        canOpenRound: finished && facts.hostId === userId && facts.nextLobbyId === null,
        series: null,
      };
    }
    const other = facts.memberIds.find((id) => id !== userId) ?? null;
    const offers = await this.pool.query<{ user_id: string; created_at: Date; declined_at: Date | null }>(
      `SELECT user_id, created_at, declined_at FROM play_rematches WHERE game = $1 AND lobby_id = $2`,
      [facts.game, facts.lobbyId],
    );
    const now = this.now();
    const mine = offers.rows.find((o) => o.user_id === userId);
    const theirs = other ? offers.rows.find((o) => o.user_id === other) : undefined;
    return {
      kind: 'pair',
      offeredByMe: standing(mine, now),
      offeredByOther: standing(theirs, now),
      otherDeclined: theirs?.declined_at != null,
      nextLobbyId: facts.nextLobbyId,
      canOpenRound: false,
      series: finished && other ? await this.adapter(facts.game).series(facts.lobbyId, userId, other) : null,
    };
  }

  /** Everyone in the game hears that the rematch picture changed. */
  private async rematchChanged(facts: LobbyFacts): Promise<void> {
    for (const id of facts.memberIds) {
      await this.deps.events.tell(id, { type: 'rematch_update', game: facts.game, lobbyId: facts.lobbyId });
    }
  }

  // ---- housekeeping -----------------------------------------------------------------

  /**
   * On a timer: the games close idle lobbies and end finished games, expired invites expire (both sides told), and once
   * an hour old invites and rematch offers are deleted.
   */
  async sweep(): Promise<void> {
    for (const a of this.adapters.values()) {
      await a.sweep?.().catch((err: unknown) => this.log.warn({ err, game: a.game }, 'play sweep failed'));
    }
    const now = this.now();
    const expired = await this.pool.query<{ id: string; host_id: string; invitee_id: string; held: boolean }>(
      `UPDATE play_invites SET status = 'expired', responded_at = expires_at
        WHERE status = 'pending' AND expires_at <= $1
        RETURNING id, host_id, invitee_id, held`,
      [now],
    );
    for (const r of expired.rows) {
      await this.deps.events.tell(r.host_id, { type: 'play_invite_update', inviteId: r.id, status: 'expired' });
      if (!r.held) await this.deps.events.tell(r.invitee_id, { type: 'play_invite_update', inviteId: r.id, status: 'expired' });
    }
    if (now.getTime() - this.lastCleanup < CLEANUP_EVERY_MS) return;
    this.lastCleanup = now.getTime();
    await this.pool.query(
      `DELETE FROM play_invites WHERE id IN (
         SELECT id FROM play_invites WHERE status <> 'pending' AND created_at < $1::timestamptz - ($2 || ' days')::interval LIMIT 1000)`,
      [now, String(KEEP_INVITE_DAYS)],
    );
    // an offer means nothing after REMATCH_OFFER_SECONDS; a day is generous
    await this.pool.query(`DELETE FROM play_rematches WHERE created_at < $1::timestamptz - interval '1 day'`, [now]);
  }

  // ---- internals --------------------------------------------------------------------

  private async memberFacts(userId: string, game: PlayGame, lobbyId: string): Promise<LobbyFacts> {
    const facts = await this.adapter(game).facts(lobbyId);
    if (!facts || !facts.memberIds.includes(userId)) throw gameNotFound();
    return facts;
  }

  /** An invite of this user's, as invitee or host; anyone else's, or one held from its invitee, is not found. */
  private async ownInvite(inviteId: string, userId: string, side: 'invitee_id' | 'host_id'): Promise<InviteRow> {
    const res = await this.pool.query<InviteRow>(
      `SELECT * FROM play_invites WHERE id = $1 AND ${side} = $2 ${side === 'invitee_id' ? 'AND NOT held' : ''}`,
      [inviteId, userId],
    );
    const row = res.rows[0];
    if (!row) throw new AppError('INVITE_NOT_FOUND', 404, 'no such invite');
    if (row.status === 'pending' && row.expires_at <= this.now()) {
      await this.closeInvite(row, 'expired');
      return { ...row, status: 'expired' };
    }
    return row;
  }

  /** Ends a pending invite; both sides are told (the invitee only of one they were shown). */
  private async closeInvite(row: Pick<InviteRow, 'id' | 'host_id' | 'invitee_id'>, status: 'cancelled' | 'expired'): Promise<void> {
    const res = await this.pool.query<{ held: boolean }>(
      `UPDATE play_invites SET status = $2, responded_at = $3 WHERE id = $1 AND status = 'pending' RETURNING held`,
      [row.id, status, this.now()],
    );
    const closed = res.rows[0];
    if (!closed) return;
    await this.deps.events.tell(row.host_id, { type: 'play_invite_update', inviteId: row.id, status });
    if (!closed.held) await this.deps.events.tell(row.invitee_id, { type: 'play_invite_update', inviteId: row.id, status });
  }

  private async person(userId: string): Promise<{ name: string; avatarUrl: string | null }> {
    const res = await this.pool.query<PersonRow>(
      `SELECT username, display_name, profile_photo_key, selected_avatar_key FROM users WHERE id = $1`,
      [userId],
    );
    const row = res.rows[0];
    return row ? this.personOf(row) : { name: 'Someone', avatarUrl: null };
  }

  private personOf(row: PersonRow): { name: string; avatarUrl: string | null } {
    return {
      name: row.display_name?.trim() || row.username,
      avatarUrl: resolveAvatarUrl(row.profile_photo_key, row.selected_avatar_key, this.publicUrl),
    };
  }
}

/** A rematch offer counts while it is fresh and not taken back. */
function standing(offer: { created_at: Date; declined_at: Date | null } | undefined, now: Date): boolean {
  return offer !== undefined && offer.declined_at === null && now.getTime() - offer.created_at.getTime() <= REMATCH_OFFER_SECONDS * 1000;
}

function toIncoming(row: InviteRow, from: { name: string; avatarUrl: string | null }, summary: InviteSummary): IncomingInvite {
  return {
    id: row.id,
    game: row.game,
    lobbyId: row.lobby_id,
    status: row.status,
    from,
    summary,
    rematch: row.rematch_of !== null,
    createdAt: row.created_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
  };
}
