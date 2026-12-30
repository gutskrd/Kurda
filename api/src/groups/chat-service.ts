import {
  closedQuote,
  GROUP_UNREAD_CAP,
  ROJ_NOW,
  stripControlChars,
  THANKS_FALLBACK_BODY,
  type ChatGameRef,
  type ChatMessageExtras,
  type ChatThanksRef,
  type MessageReactionExtras,
  type MessageReactor,
  type AnySticker,
} from '@kurda/shared';
import type pg from 'pg';
import { chatBackgroundSql, type ChatBackgroundRow } from '../chat/backgrounds.js';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { assertUnrestricted } from '../moderation/restrictions.js';
import type { FlaggedMessage } from '../moderation/service.js';
import { assertParentalAllowed, switchedOffSql } from '../parental/supervision.js';
import { drawnVoice, gameRef, KEEP_VOICE_SQL, stickerRef, voiceRef, type KindColumns } from '../chat/kinds.js';
import type { SentVoice } from '../chat/voices.js';
import { countPassedOn } from '../chat/shared.js';
import { giftCards } from '../gifts/cards.js';
import { claimThanks, thanksRefs } from '../gifts/thanks.js';
import { inTransaction, type Executor } from '../moderation/tx.js';
import type { GroupService } from './service.js';
import { canManage, canModerateGroup, isRole, type GroupChatCleared, type GroupNotifications, type GroupNotifyMute, type Role } from '@kurda/shared';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import type { MessagePushes } from '../chat/message-push.js';
import { QUOTE_COLUMNS, quoteJoinSql, toQuote, type QuoteColumns } from '../chat/quotes.js';
import { faceToSql, messageGone, messageSpot, noReactions, reactableSql, reactionsFor, reactorsOf, type MessageSpot } from '../chat/reactions.js';
import { refuseContactDetails, type ContactFlags } from '../chat/contact.js';
import { mentionsIn, saveMentions, withMentions } from '../social/mentions.js';
import { adultsAloneSql, assertAdultsForOwn, assertOwnStickers } from '../stickers/access.js';

export const MAX_GROUP_MESSAGE_LEN = 2000;

/** Each timed notification mute as a Postgres interval; `always` lasts until the member turns them back on. */
const NOTIFY_MUTE_FOR: Readonly<Record<Exclude<GroupNotifyMute, 'always'>, string>> = { '1h': '1 hour', '8h': '8 hours', '1w': '7 days' };
export type MuteDuration = '1h' | '24h' | 'perm';

/** Room fan-out over the Redis pub/sub bus, and room invites. */
export interface RoomHub {
  publish(room: string, event: Record<string, unknown>): Promise<void>;
  invite(room: string, userId: string, ttlSeconds?: number): Promise<void>;
}

/** Moderation hook: mask, track offences, enforce escalation mutes, flag held contact details. */
export interface ChatModeration extends ContactFlags {
  isChatMuted(userId: string): Promise<boolean>;
  filter(text: string): { masked: string; flagged: boolean; hits?: string[] };
  recordOffense(userId: string, flagged?: FlaggedMessage): Promise<unknown>;
}

/** A message in a group's channel: text, or a voice message, a sticker, a gift or a game card with no body. A deleted message carries nothing. */
export interface GroupMessage extends ChatMessageExtras, MessageReactionExtras {
  id: string;
  senderId: string;
  username: string;
  /** The name the sender chose to be shown by; null when they have none. */
  displayName: string | null;
  /** already resolved (uploaded photo -> chosen avatar); null when unknown */
  avatarUrl: string | null;
  /** null for a voice message, a sticker, a gift or a game card; '' once deleted */
  body: string | null;
  createdAt: string;
  deleted: boolean;
}

/**
 * SQL: the moment before which a member sees nothing of the chat, the later of the group's clear for everyone (`g`)
 * and the member's own (`me`), or -infinity. Every member read of messages uses it, history and unread counts alike.
 */
export const CLEARED_BEFORE = `COALESCE(GREATEST(g.chat_cleared_at, me.chat_cleared_at), '-infinity'::timestamptz)`;

/**
 * SQL: member `m` of group $1 is not to see what $2 posts live: a block stands between them, or a parent has switched
 * their chat off. Shared by `hiddenFrom` and the typing ping's single read.
 */
const HIDDEN_FROM_AUTHOR = `(NOT ${notBlockedSql('m.user_id', '$2::uuid')} OR ${switchedOffSql('m.user_id', 'chat')})`;

/** The realtime room a group's chat fans out to. */
export const groupRoom = (groupId: string): string => `group:${groupId}`;
const room = groupRoom;
const ROOM_TTL = 7 * 24 * 60 * 60; // a week

/** Members who get a live event with some of it changed (`publishFrom`). */
interface Apart {
  members: readonly string[];
  changed: object;
}

/** SQL: the members of `group` to whom neither the face nor the voice of person `u` is shown (chat/reactions.ts `faceToSql`). */
const strangersSql = (group: string, u: string): string => `group_members sm WHERE sm.group_id = ${group} AND NOT ${faceToSql(u, 'sm.user_id')}`;

/**
 * Group chat: the direct-message shape over a per-group room fanned out through Redis pub/sub. Membership is
 * checked on every fetch, not just on send, so a removed member loses history at once. Moderators can delete
 * messages and mute members for 1h, 24h or permanently; unread counts come from a per-member read marker. Two
 * members with a block between them both stay in the group, but neither sees the other's messages in history,
 * unread counts or live (`hiddenFrom`). In a group with someone under 18, a message carries no contact details
 * (chat/contact.ts).
 */
export class GroupChatService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly groups: GroupService,
    private readonly hub: RoomHub,
    private readonly moderation?: ChatModeration,
    /** pushes to the members' phones once a message is live (chat/message-push.ts) */
    private readonly pushes?: Pick<MessagePushes, 'group'>,
  ) {}

  /** Membership is all the chat asks of a reader: every member was put there by somebody they chose. */
  private async requireMember(groupId: string, userId: string): Promise<Role> {
    return (await this.member(groupId, userId)).role;
  }

  /**
   * `requireMember` in one read: the membership, whether they are muted in the group (asked only when posting), and
   * what they have cleared (used only by history). A non-member is told GROUP_BANNED with its end when that is why, so
   * a thread left open can say so, and NOT_A_MEMBER otherwise, also for a group that does not exist. With `opening`,
   * the chat's background and whether they may send voice messages (`voicesOpen`) and stickers people made come along.
   */
  private async member(
    groupId: string,
    userId: string,
    opening = false,
  ): Promise<{ role: Role; muted: boolean; username: string; cleared: GroupChatCleared; background: ChatBackgroundRow | null; voices: boolean; madeStickers: boolean }> {
    const r = await this.pool.query<{
      role: string | null; muted: boolean; username: string;
      banned: boolean; until: Date | null; group_cleared_at: Date | null; group_cleared_by: string | null; my_cleared_at: Date | null;
      background: ChatBackgroundRow | null; voices: boolean; made_stickers: boolean;
    }>(
      `SELECT me.role, u.username,
              EXISTS (SELECT 1 FROM group_mutes gm WHERE gm.group_id = g.id AND gm.user_id = u.id
                         AND (gm.muted_until IS NULL OR gm.muted_until > now())) AS muted,
              b.user_id IS NOT NULL AS banned, b.until,
              g.chat_cleared_at AS group_cleared_at, c.username AS group_cleared_by, me.chat_cleared_at AS my_cleared_at,
              ${opening ? chatBackgroundSql('group', '$2::uuid', '$1::uuid') : 'NULL'} AS background,
              ${opening ? `NOT EXISTS (SELECT 1 FROM ${strangersSql('g.id', 'u')})` : 'false'} AS voices,
              ${opening ? adultsAloneSql('SELECT all_of.user_id FROM group_members all_of WHERE all_of.group_id = g.id') : 'false'} AS made_stickers
         FROM groups g
         JOIN users u ON u.id = $2
         LEFT JOIN group_members me ON me.group_id = g.id AND me.user_id = u.id
         LEFT JOIN users c ON c.id = g.chat_cleared_by
         LEFT JOIN group_bans b ON b.group_id = g.id AND b.user_id = u.id AND (b.until IS NULL OR b.until > now())
        WHERE g.id = $1`,
      [groupId, userId],
    );
    const row = r.rows[0];
    if (!row?.role || !isRole(row.role)) {
      if (row?.banned) throw new AppError('GROUP_BANNED', 403, 'you are banned from this group', { until: row.until ? row.until.toISOString() : null });
      throw new AppError('NOT_A_MEMBER', 403, 'you are not in this group');
    }
    const cleared: GroupChatCleared = {
      forEveryone: row.group_cleared_at ? { at: row.group_cleared_at.toISOString(), by: row.group_cleared_by } : null,
      forMe: row.my_cleared_at ? row.my_cleared_at.toISOString() : null,
    };
    return { role: row.role, muted: row.muted, username: row.username, cleared, background: row.background, voices: row.voices, madeStickers: row.made_stickers };
  }

  /**
   * Whether this person may post to the channel now, or the refusal saying why: not restricted from chat by
   * moderation (403 MUTED with its end, as the message route answers), a member, not muted in the group, and not under
   * the escalation mute. Text, gifts and game cards all go through it, so the rules cannot drift apart.
   */
  async assertCanPost(groupId: string, userId: string): Promise<void> {
    await assertUnrestricted(this.pool, userId, 'chat');
    // and a supervised teen's parent has not switched group chats off, nor is Hevalo resting
    await assertParentalAllowed(this.pool, userId, 'chat');
    if ((await this.member(groupId, userId)).muted) throw new AppError('MUTED', 403, 'you are muted in this group');
    if (this.moderation && (await this.moderation.isChatMuted(userId))) {
      throw new AppError('CHAT_MUTED', 403, 'you are muted from chat');
    }
  }

  /** Whether this person may read the channel now, i.e. is a member; also who a gift in the channel can go to. */
  async canRead(groupId: string, userId: string): Promise<boolean> {
    try {
      await this.requireMember(groupId, userId);
      return true;
    } catch (err) {
      if (err instanceof AppError) return false;
      throw err;
    }
  }

  /** `canRead` for each of `userIds`, in their order, in one query (the recipients of a gift). */
  async canReadEach(groupId: string, userIds: readonly string[]): Promise<boolean[]> {
    if (userIds.length === 0) return [];
    const r = await this.pool.query<{ n: number; role: string | null }>(
      `SELECT t.n::int AS n, m.role
         FROM unnest($2::uuid[]) WITH ORDINALITY AS t(id, n)
         LEFT JOIN group_members m ON m.group_id = $1 AND m.user_id = t.id`,
      [groupId, userIds],
    );
    const can = userIds.map(() => false);
    for (const row of r.rows) can[row.n - 1] = row.role !== null && isRole(row.role);
    return can;
  }

  /**
   * The members who blocked `authorId` or whom `authorId` blocked, who must not be sent what `authorId` posts, and those
   * whose parent switched group chats off, who get it once the switch is on again. The event carries these ids and the
   * gateway skips their connections (realtime/gateway.ts `hiddenFrom`). Asked per message, so a block or unblock counts
   * from the next message.
   */
  async hiddenFrom(groupId: string, authorId: string): Promise<string[]> {
    const rows = await this.pool.query<{ user_id: string }>(
      `SELECT m.user_id FROM group_members m WHERE m.group_id = $1 AND ${HIDDEN_FROM_AUTHOR}`,
      [groupId, authorId],
    );
    return rows.rows.map((r) => r.user_id);
  }

  /**
   * Publish something `authorId` posted, to everyone in the room a block does not stand between. The members named in
   * `apart` get it with some of it `changed`.
   */
  private async publishFrom(groupId: string, authorId: string, event: Record<string, unknown>, apart: readonly Apart[] = []): Promise<void> {
    const hidden = await this.hiddenFrom(groupId, authorId);
    const not = [...hidden, ...apart.flatMap((a) => a.members)];
    await this.hub.publish(room(groupId), not.length > 0 ? { ...event, hiddenFrom: not } : event);
    for (const { members, changed } of apart) {
      const onlyFor = members.filter((id) => !hidden.includes(id));
      if (onlyFor.length > 0) await this.hub.publish(room(groupId), { ...event, ...changed, onlyFor });
    }
  }

  /** The members whose chat no longer shows message `messageId`, or never did: a block, or their own clear. */
  private async blindTo(messageId: string): Promise<string[]> {
    const rows = await this.pool.query<{ user_id: string }>(
      `SELECT me.user_id FROM group_messages m JOIN groups g ON g.id = m.group_id JOIN group_members me ON me.group_id = m.group_id
        WHERE m.id = $1 AND NOT (m.created_at > ${CLEARED_BEFORE} AND ${notBlockedSql('m.sender_id', 'me.user_id')})`,
      [messageId],
    );
    return rows.rows.map((r) => r.user_id);
  }

  /**
   * A text message, or with `thanksFor` (a gift batch the sender was given in this group) a one-tap thanks for it, which
   * is stored with a fixed text rather than the client's and marks the gift thanked (gifts/thanks.ts), or with `sticker` a
   * sticker, or with `voice` a voice message, which have no words to check. With `replyTo` it answers a message this member sees in the channel; an id of any
   * other is left out.
   */
  async send(
    userId: string,
    groupId: string,
    rawBody: string,
    publicUrl: PublicUrl = () => null,
    { thanksFor, replyTo, sticker = null, voice = null }: { thanksFor?: string; replyTo?: string; sticker?: AnySticker | null; voice?: SentVoice | null } = {},
  ): Promise<GroupMessage> {
    await this.assertCanPost(groupId, userId);
    if (voice && !(await this.voicesOpen(groupId, userId))) throw new AppError('VOICE_CLOSED', 403, 'voice messages are for groups of adults and friends');
    await assertOwnStickers(this.pool, userId, [sticker]);
    await assertAdultsForOwn(this.pool, sticker, 'SELECT user_id FROM group_members WHERE group_id = $1', [groupId]);
    const wordless = sticker !== null || voice !== null;
    const kind = voice ? 'voice' : sticker ? 'sticker' : thanksFor ? 'thanks' : 'text';
    const trimmed = wordless ? '' : thanksFor ? THANKS_FALLBACK_BODY : stripControlChars(rawBody).trim();
    if (!wordless && (!trimmed || trimmed.length > MAX_GROUP_MESSAGE_LEN)) {
      throw new AppError('BAD_MESSAGE', 400, `message must be 1–${MAX_GROUP_MESSAGE_LEN} characters`);
    }
    if (kind === 'text') {
      const readersSql = 'SELECT m.user_id FROM group_members m WHERE m.group_id = $2 AND m.user_id <> $1';
      await refuseContactDetails(this.pool, this.moderation, { writerId: userId, text: trimmed, targetType: 'group_message', readersSql, params: [groupId] });
    }
    // mask profanity on delivery; flagged messages escalate repeat offenders (a thanks, a sticker and a voice message have no words to read)
    const filtered = this.moderation && kind === 'text' ? this.moderation.filter(trimmed) : { masked: trimmed, flagged: false };
    const body = wordless ? null : filtered.masked;
    const insert = (executor: Pick<pg.Pool, 'query'>) =>
      executor.query<
        QuoteColumns & {
          id: string; created_at: Date; username: string; display_name: string | null;
          profile_photo_key: string | null; selected_avatar_key: string | null;
        }
      >(
        `WITH ins AS (
           INSERT INTO group_messages (group_id, sender_id, body, kind, gift_batch_id, sticker, voice_key, voice_ms, voice_bars, reply_to_id)
           VALUES ($1::uuid, $2::uuid, $3, $4::text, $5::uuid, $6::text, $8::text, $9::int, $10::text,
                   (SELECT m.id FROM group_messages m JOIN groups g ON g.id = m.group_id
                      LEFT JOIN group_members me ON me.group_id = m.group_id AND me.user_id = $2::uuid
                     WHERE m.id = $7::uuid AND m.group_id = $1::uuid AND ${reactableSql('m')}
                       AND m.created_at > ${CLEARED_BEFORE} AND ${notBlockedSql('m.sender_id', '$2::uuid')}))
           RETURNING id, sender_id, created_at, reply_to_id, voice_key
         ), ${KEEP_VOICE_SQL}
         SELECT ins.id, ins.created_at, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, ins.reply_to_id, ${QUOTE_COLUMNS}
           FROM ins JOIN users u ON u.id = ins.sender_id ${quoteJoinSql('group_messages', 'ins')}`,
        [groupId, userId, body, kind, thanksFor ?? null, sticker, replyTo ?? null, voice?.key ?? null, voice?.ms ?? null, voice?.bars ?? null],
      );
    let thanks: ChatThanksRef | null = null;
    const row = thanksFor
      ? await inTransaction(this.pool, async (client) => {
          thanks = await claimThanks(client, thanksFor, userId, { kind: 'group', groupId });
          return insert(client);
        })
      : await insert(this.pool);
    // a flagged message is counted against its writer, and goes to a moderator with the words that matched
    if (filtered.flagged && this.moderation) {
      const flagged: FlaggedMessage = { targetType: 'group_message', id: row.rows[0]!.id, words: filtered.hits ?? [] };
      void this.moderation.recordOffense(userId, flagged).catch(() => undefined);
    }
    const message: GroupMessage = {
      id: row.rows[0]!.id,
      senderId: userId,
      username: row.rows[0]!.username,
      displayName: row.rows[0]!.display_name,
      avatarUrl: resolveAvatarUrl(row.rows[0]!.profile_photo_key, row.rows[0]!.selected_avatar_key, publicUrl),
      body,
      createdAt: row.rows[0]!.created_at.toISOString(),
      deleted: false,
      kind,
      gift: null,
      game: null,
      thanks,
      sticker,
      voice: drawnVoice(voice),
      replyTo: toQuote(row.rows[0]!),
    };
    if (kind === 'text') await saveMentions(this.pool, 'group_message', message.id, userId, body);
    if (kind === 'text') await countPassedOn(this.pool, userId, body);
    const readBy = async (reader: string | null): Promise<GroupMessage> =>
      (await withMentions(this.pool, 'group_message', [message], (m) => (kind === 'text' ? m.body : null), reader))[0]!;
    const quoted = message.replyTo;
    const tell = async (): Promise<void> => {
      const members = quoted?.open ? await this.blindTo(quoted.id) : [];
      // one event for the whole room names only whom every member may see
      const said = await readBy(null);
      const changed = { message: { ...said, replyTo: quoted && closedQuote(quoted.id) } };
      await this.publishFrom(groupId, userId, { type: 'group_msg', groupId, message: said }, members.length > 0 ? [{ members, changed }] : []);
    };
    await tell().catch(() => undefined);
    void this.pushes?.group(groupId, userId, message);
    return readBy(userId);
  }

  /**
   * A game card posted to the group when the host shares a lobby. There is no text to check, but the same posting
   * rules apply as to a message (`assertCanPost`), and it is published to the room like one.
   */
  async sendCard(
    userId: string,
    groupId: string,
    card: ChatGameRef,
    publicUrl: PublicUrl = () => null,
  ): Promise<GroupMessage> {
    await this.assertCanPost(groupId, userId);
    const row = await this.pool.query<{
      id: string; created_at: Date; username: string; display_name: string | null;
      profile_photo_key: string | null; selected_avatar_key: string | null;
    }>(
      `WITH ins AS (
         INSERT INTO group_messages (group_id, sender_id, kind, game, game_lobby_id)
         VALUES ($1, $2, 'game', $3, $4)
         RETURNING id, sender_id, created_at
       )
       SELECT ins.id, ins.created_at, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
         FROM ins JOIN users u ON u.id = ins.sender_id`,
      [groupId, userId, card.game, card.lobbyId],
    );
    const message: GroupMessage = {
      id: row.rows[0]!.id,
      senderId: userId,
      username: row.rows[0]!.username,
      displayName: row.rows[0]!.display_name,
      avatarUrl: resolveAvatarUrl(row.rows[0]!.profile_photo_key, row.rows[0]!.selected_avatar_key, publicUrl),
      body: null,
      createdAt: row.rows[0]!.created_at.toISOString(),
      deleted: false,
      kind: 'game',
      gift: null,
      game: card,
    };
    await this.publishFrom(groupId, userId, { type: 'group_msg', groupId, message }).catch(() => undefined);
    void this.pushes?.group(groupId, userId, message);
    return message;
  }

  /**
   * History, with membership re-checked so removal revokes access at once, and what this member has cleared. Nothing
   * before the later of the two clears is included (`CLEARED_BEFORE`).
   */
  async history(
    userId: string,
    groupId: string,
    before?: string,
    limit = 30,
    publicUrl: PublicUrl = () => null,
  ): Promise<{ messages: GroupMessage[]; cleared: GroupChatCleared; background: ChatBackgroundRow | null; voices: boolean; madeStickers: boolean }> {
    const { cleared, background, voices, madeStickers } = await this.member(groupId, userId, !before);
    // grant this member access to the live room for the WS join
    await this.hub.invite(room(groupId), userId, ROOM_TTL).catch(() => undefined);
    // Every member reads what every other member wrote, whatever their ages, except across a block (friends/blocked.ts).
    const rows = await this.pool.query<
      KindColumns & QuoteColumns & {
        id: string; sender_id: string; username: string; display_name: string | null; profile_photo_key: string | null;
        selected_avatar_key: string | null; body: string | null; created_at: Date; deleted_at: Date | null; deleted_by: string | null;
      }
    >(
      `SELECT m.id, m.sender_id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key,
              m.body, m.created_at, m.deleted_at, m.deleted_by, m.kind, m.gift_batch_id, m.game, m.game_lobby_id, m.sticker, m.voice_ms, m.voice_bars, m.reply_to_id,
              ${QUOTE_COLUMNS}
         FROM group_messages m JOIN users u ON u.id = m.sender_id JOIN groups g ON g.id = m.group_id
         LEFT JOIN group_members me ON me.group_id = m.group_id AND me.user_id = $3
         ${quoteJoinSql('group_messages', 'm', `q.created_at > ${CLEARED_BEFORE} AND ${notBlockedSql('q.sender_id', '$3::uuid')}`)}
        WHERE m.group_id = $1 AND m.created_at > ${CLEARED_BEFORE}
          AND ${notBlockedSql('m.sender_id', '$3::uuid')}
          ${before ? 'AND m.created_at < $4::timestamptz' : ''}
        ORDER BY m.created_at DESC LIMIT $2`,
      before ? [groupId, limit, userId, before] : [groupId, limit, userId],
    );
    // The gifts on this page as this member sees them, the reader being a member, so the roster rule names everyone;
    // the gifts its thanks answer; and what people reacted with.
    const [cards, thanked, reactions, named] = await Promise.all([
      giftCards(
        this.pool,
        rows.rows.flatMap((r) => (r.kind === 'gift' && r.gift_batch_id && !r.deleted_at ? [r.gift_batch_id] : [])),
        { id: userId, seesEveryone: true },
        publicUrl,
      ),
      thanksRefs(this.pool, rows.rows.flatMap((r) => (r.kind === 'thanks' && r.gift_batch_id && !r.deleted_at ? [r.gift_batch_id] : []))),
      reactionsFor(this.pool, 'group_message_reactions', rows.rows.flatMap((r) => (r.deleted_at ? [] : [r.id])), userId, publicUrl),
      mentionsIn(this.pool, 'group_message', rows.rows.flatMap((r) => (r.deleted_at ? [] : [{ id: r.id, text: r.body }])), userId),
    ]);
    const messages = rows.rows
      .map((r) => {
        const live = r.deleted_at === null;
        return {
          id: r.id,
          senderId: r.sender_id,
          username: r.username,
          displayName: r.display_name,
          avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
          body: live ? r.body : '',
          createdAt: r.created_at.toISOString(),
          deleted: !live,
          kind: r.kind,
          gift: live && r.kind === 'gift' && r.gift_batch_id ? cards.get(r.gift_batch_id) ?? null : null,
          game: live ? gameRef(r) : null,
          sticker: live ? stickerRef(r) : null,
          voice: live ? voiceRef(r) : null,
          thanks: live && r.kind === 'thanks' && r.gift_batch_id ? thanked.get(r.gift_batch_id) ?? null : null,
          replyTo: live ? toQuote(r) : null,
          ...((live && reactions.get(r.id)) || noReactions()),
          ...(named.has(r.id) ? { mentions: named.get(r.id) } : {}),
          // its writer took it back, rather than a moderator removing it
          ...(live ? {} : { unsent: r.deleted_by === r.sender_id }),
        };
      })
      .reverse();
    return { messages, cleared, background, voices, madeStickers };
  }

  /**
   * Clears the chat. For `me`, any member: the messages so far leave their own view and the chat is marked read. For
   * `everyone`, owner or admin only: the messages so far are deleted for every member, the chat records when and by
   * whom, and the room is told (`group_chat_cleared`) so every open view clears.
   */
  async clear(userId: string, groupId: string, scope: 'me' | 'everyone'): Promise<GroupChatCleared> {
    const { role, username, cleared } = await this.member(groupId, userId);
    if (scope === 'me') {
      const r = await this.pool.query<{ at: Date }>(
        `WITH marked AS (
           INSERT INTO group_reads (group_id, user_id, last_read_at) VALUES ($1, $2, now())
           ON CONFLICT (group_id, user_id) DO UPDATE SET last_read_at = now()
         )
         UPDATE group_members SET chat_cleared_at = now() WHERE group_id = $1 AND user_id = $2 RETURNING chat_cleared_at AS at`,
        [groupId, userId],
      );
      return { ...cleared, forMe: r.rows[0]!.at.toISOString() };
    }
    if (!canModerateGroup(role)) throw new AppError('NOT_GROUP_ADMIN', 403, 'only the owner and admins can clear the chat for everyone');
    // one statement, so the messages deleted are exactly those from before the moment kept
    const r = await this.pool.query<{ at: Date }>(
      `WITH gone AS (
         UPDATE group_messages SET deleted_at = now() WHERE group_id = $1 AND created_at <= now() AND deleted_at IS NULL
       )
       UPDATE groups SET chat_cleared_at = now(), chat_cleared_by = $2 WHERE id = $1 RETURNING chat_cleared_at AS at`,
      [groupId, userId],
    );
    const at = r.rows[0]!.at.toISOString();
    await this.hub.publish(room(groupId), { type: 'group_chat_cleared', groupId, at, by: username }).catch(() => undefined);
    return { ...cleared, forEveryone: { at, by: username } };
  }

  /**
   * Delete a message: a moderator/owner (any message) or the author (own), whose deleting it is unsending it. Its reactions
   * go with it, and the room is told which it was, so the apps can say "unsent" or "removed".
   */
  async deleteMessage(actorId: string, groupId: string, messageId: string): Promise<void> {
    const role = await this.requireMember(groupId, actorId);
    const msg = await this.pool.query<{ sender_id: string }>(
      `SELECT sender_id FROM group_messages WHERE id = $1 AND group_id = $2`,
      [messageId, groupId],
    );
    const sender = msg.rows[0]?.sender_id;
    if (!sender) throw new AppError('MESSAGE_NOT_FOUND', 404, 'no such message');
    const isStaff = role === 'owner' || role === 'moderator';
    if (!isStaff && sender !== actorId) throw new AppError('FORBIDDEN', 403, 'cannot delete that message');
    // the first removal stands: a moderator removing a message its author already unsent keeps it unsent
    await this.pool.query(
      `WITH gone AS (DELETE FROM group_message_reactions WHERE message_id = $1)
       UPDATE group_messages SET deleted_at = COALESCE(deleted_at, now()), deleted_by = CASE WHEN deleted_at IS NULL THEN $2::uuid ELSE deleted_by END
        WHERE id = $1`,
      [messageId, actorId],
    );
    await this.hub.publish(room(groupId), { type: 'group_msg_deleted', groupId, id: messageId, unsent: sender === actorId }).catch(() => undefined);
  }

  /**
   * A message in the channel as a place to react (chat/reactions.ts), under posting's rules (`assertCanPost`). The room hears
   * of a change as it hears the reactor's own posts, so a block hides it too; a face only by those it may be shown to, and
   * the others hear of the emoji alone, or of nothing where there is none.
   */
  async reactionSpot(userId: string, groupId: string, messageId: string): Promise<MessageSpot> {
    await this.assertCanPost(groupId, userId);
    await this.assertReactable(this.pool, userId, groupId, messageId);
    return messageSpot('group_message_reactions', messageId, {
      open: (db) => this.assertReactable(db, userId, groupId, messageId),
      tell: async (told, own) => {
        const event = { type: 'group_reaction', groupId, messageId, userId };
        const strangers = told.face === null ? [] : await this.strangersTo(groupId, userId);
        await this.publishFrom(groupId, userId, { ...event, ...told }, [
          ...(own.emoji !== told.emoji || own.face !== told.face ? [{ members: [userId], changed: own }] : []),
          ...(strangers.length > 0 ? [{ members: strangers, changed: { emoji: told.emoji === ROJ_NOW ? null : told.emoji, face: null, faceId: null } }] : []),
        ]);
      },
    });
  }

  /**
   * Whether `userId` can send a voice message here: a voice is as personal as a face, so everybody in the group is a friend of
   * theirs, or they and the others are all known adults.
   */
  async voicesOpen(groupId: string, userId: string): Promise<boolean> {
    return (await this.strangersTo(groupId, userId)).length === 0;
  }

  /** The members `userId`'s face is not shown to, nor their voice heard by. */
  private async strangersTo(groupId: string, userId: string): Promise<string[]> {
    const rows = await this.pool.query<{ user_id: string }>(
      `SELECT stranger.user_id FROM users u JOIN LATERAL (SELECT * FROM ${strangersSql('$1::uuid', 'u')}) stranger ON true WHERE u.id = $2`,
      [groupId, userId],
    );
    return rows.rows.map((r) => r.user_id);
  }

  /** Who reacted to a message in the channel. */
  async reactors(userId: string, groupId: string, messageId: string, publicUrl: PublicUrl = () => null): Promise<MessageReactor[]> {
    await this.requireMember(groupId, userId);
    await this.assertReactable(this.pool, userId, groupId, messageId);
    return reactorsOf(this.pool, 'group_message_reactions', messageId, userId, publicUrl);
  }

  /** Only a live message the member sees takes a reaction: not removed, not from before what they cleared, and not from someone across a block. */
  private async assertReactable(db: Executor, userId: string, groupId: string, messageId: string): Promise<void> {
    const found = await db.query(
      `SELECT 1 FROM group_messages m JOIN groups g ON g.id = m.group_id
         LEFT JOIN group_members me ON me.group_id = m.group_id AND me.user_id = $3
        WHERE m.id = $1 AND m.group_id = $2 AND m.deleted_at IS NULL AND ${reactableSql('m')}
          AND m.created_at > ${CLEARED_BEFORE} AND ${notBlockedSql('m.sender_id', '$3::uuid')}`,
      [messageId, groupId, userId],
    );
    if (!found.rows[0]) throw messageGone();
  }

  async mute(actorId: string, groupId: string, targetId: string, duration: MuteDuration): Promise<void> {
    const actorRole = await this.requireMember(groupId, actorId);
    const targetRole = await this.groups.memberRole(groupId, targetId);
    if (!targetRole) throw new AppError('BAD_TARGET', 404, 'not a member');
    if (!canManage(actorRole, targetRole)) throw new AppError('FORBIDDEN', 403, 'not allowed to mute that member');
    const until = duration === 'perm' ? null : new Date(Date.now() + (duration === '1h' ? 3600 : 86_400) * 1000);
    await this.pool.query(
      `INSERT INTO group_mutes (group_id, user_id, muted_until) VALUES ($1, $2, $3)
       ON CONFLICT (group_id, user_id) DO UPDATE SET muted_until = EXCLUDED.muted_until, created_at = now()`,
      [groupId, targetId, until],
    );
  }

  async unmute(actorId: string, groupId: string, targetId: string): Promise<void> {
    const role = await this.requireMember(groupId, actorId);
    if (role !== 'owner' && role !== 'moderator') throw new AppError('FORBIDDEN', 403, 'only staff can unmute');
    await this.pool.query(`DELETE FROM group_mutes WHERE group_id = $1 AND user_id = $2`, [groupId, targetId]);
  }

  /**
   * Quiets the group's notifications on this member's phones for a while, until they turn them back on (`always`), or
   * turns them back on (null). Only pushes stop: the chat and its unread count still show everything.
   */
  async muteNotifications(userId: string, groupId: string, mutedFor: GroupNotifyMute | null): Promise<GroupNotifications> {
    await this.requireMember(groupId, userId);
    const r = await this.pool.query<{ muted: boolean; until: Date | null }>(
      `UPDATE group_members
          SET notify_muted_until = CASE WHEN $3::text IS NULL THEN NULL
                                        WHEN $3 = 'always' THEN 'infinity'::timestamptz
                                        ELSE now() + $4::interval END
        WHERE group_id = $1 AND user_id = $2
        RETURNING notify_muted_until IS NOT NULL AS muted, CASE WHEN isfinite(notify_muted_until) THEN notify_muted_until END AS until`,
      [groupId, userId, mutedFor, mutedFor && mutedFor !== 'always' ? NOTIFY_MUTE_FOR[mutedFor] : null],
    );
    const row = r.rows[0];
    return { muted: row?.muted ?? false, mutedUntil: row?.until ? row.until.toISOString() : null };
  }

  /** Marks a group's messages read up to now. */
  async markRead(userId: string, groupId: string): Promise<void> {
    await this.requireMember(groupId, userId);
    await this.pool.query(
      `INSERT INTO group_reads (group_id, user_id, last_read_at) VALUES ($1, $2, now())
       ON CONFLICT (group_id, user_id) DO UPDATE SET last_read_at = now()`,
      [groupId, userId],
    );
  }

  /**
   * Announces that someone is typing. Nothing is stored; it is published to the room and forgotten. Membership is
   * re-checked so a removed member cannot keep pinging. The names ride along so receivers need no lookup. A member's
   * ping is one read, membership and `hiddenFrom` together, since it comes every few seconds while someone types; anyone
   * else is told why as `member` tells it.
   */
  async typing(userId: string, groupId: string): Promise<void> {
    const r = await this.pool.query<{ role: string; username: string; display_name: string | null; hidden: string[] }>(
      `SELECT me.role, u.username, u.display_name,
              ARRAY(SELECT m.user_id FROM group_members m WHERE m.group_id = $1 AND ${HIDDEN_FROM_AUTHOR}) AS hidden
         FROM group_members me JOIN users u ON u.id = me.user_id
        WHERE me.group_id = $1 AND me.user_id = $2`,
      [groupId, userId],
    );
    const row = r.rows[0];
    if (!row || !isRole(row.role)) {
      await this.member(groupId, userId);
      return;
    }
    if (!row.username) return;
    const event = { type: 'group_typing', groupId, userId, username: row.username, displayName: row.display_name };
    await this.hub.publish(room(groupId), row.hidden.length > 0 ? { ...event, hiddenFrom: row.hidden } : event).catch(() => undefined);
  }

  /**
   * Unread counts for the caller's groups, each counted up to GROUP_UNREAD_CAP, so a group unread for months reads no
   * more than that many messages. Messages history would not show them (across a block, or before a clear) are not
   * counted, or the badge would announce messages that never appear.
   */
  async unread(userId: string): Promise<Array<{ groupId: string; unread: number }>> {
    const rows = await askOften<{ group_id: string; unread: number }>(
      this.pool,
      `SELECT me.group_id, unread.n AS unread
         FROM group_members me
         JOIN groups g ON g.id = me.group_id
         LEFT JOIN group_reads r ON r.group_id = me.group_id AND r.user_id = $1
         CROSS JOIN LATERAL (
           SELECT count(*)::int AS n FROM (
             SELECT 1 FROM group_messages gm
              WHERE gm.group_id = me.group_id AND gm.created_at > GREATEST(${CLEARED_BEFORE}, r.last_read_at)
                AND gm.deleted_at IS NULL AND gm.sender_id <> $1
                AND ${notBlockedSql('gm.sender_id', '$1::uuid')}
              LIMIT $2
           ) counted
         ) unread
        WHERE me.user_id = $1`,
      [userId, GROUP_UNREAD_CAP],
    );
    return rows.rows.map((r) => ({ groupId: r.group_id, unread: r.unread }));
  }
}
