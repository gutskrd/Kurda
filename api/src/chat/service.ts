import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  stripControlChars,
  THANKS_FALLBACK_BODY,
  type ChatGameRef,
  type ChatMessageExtras,
  type ChatMessageKind,
  type ChatThanksRef,
  type KurdishSign,
  type MessageReactionExtras,
  type MessageReactor,
  type AnySticker,
} from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { assertUnrestricted } from '../moderation/restrictions.js';
import { assertParentalAllowed, switchedOffSql } from '../parental/supervision.js';
import { giftCards } from '../gifts/cards.js';
import { claimThanks, thanksRefs } from '../gifts/thanks.js';
import { canAnswerRoj, closedRoj, rojRefs } from '../roj/replies.js';
import { rojGone } from '../roj/access.js';
import { inTransaction, type Executor } from '../moderation/tx.js';
import { chatBackgroundSql, type ChatBackgroundRow } from './backgrounds.js';
import { drawnVoice, gameRef, KEEP_VOICE_SQL, previewText, stickerRef, voiceRef, type KindColumns } from './kinds.js';
import type { SentVoice } from './voices.js';
import { countPassedOn } from './shared.js';
import { QUOTE_COLUMNS, quoteJoinSql, toQuote, type QuoteColumns } from './quotes.js';
import { canonicalPair } from '../friends/pair.js';
import type { FriendService } from '../friends/service.js';
import { premiumUntilSql, resolveAvatarUrl } from '../cosmetics/access.js';
import type { PublicUrl } from '../cosmetics/access.js';
import { isOnline } from '../social/presence.js';
import { areFriendsSql } from '../users/age.js';
import { notBlockedSql } from '../friends/blocked.js';
import { accountUnavailable, availableSql } from '../moderation/availability.js';
import type { FlaggedMessage } from '../moderation/service.js';
import type { MessagePushes } from './message-push.js';
import { bestEffort, type WarnLog } from '../observability/best-effort.js';
import { messageGone, messageSpot, noReactions, reactableSql, reactionsFor, reactorsOf, type MessageSpot } from './reactions.js';
import { refuseContactDetails, type ContactFlags } from './contact.js';
import { mentionsIn, saveMentions, withMentions } from '../social/mentions.js';
import { adultsAloneSql, assertAdultsForOwn, assertOwnStickers } from '../stickers/access.js';

export const MAX_MESSAGE_LEN = 2000;

/** Just enough of the realtime gateway to push server→user events. */
export interface Notifier {
  notifyUser(userId: string, event: Record<string, unknown>): Promise<void>;
}

/** Moderation hook: masks profanity, tracks offences, enforces escalation mutes and flags held contact details. */
export interface ChatModeration extends ContactFlags {
  isChatMuted(userId: string): Promise<boolean>;
  filter(text: string): { masked: string; flagged: boolean; hits?: string[] };
  recordOffense(userId: string, flagged?: FlaggedMessage): Promise<unknown>;
}

/** Badges hook: a message written to a friend moves the Name badge (badges/service.ts). */
export interface ChatBadges {
  onLetterSent(fromUserId: string, toUserId: string): Promise<void>;
}

/** A direct message. Most are text; a sticker, a gift or a game card has a kind and its reference instead of a body. */
export interface DmMessage extends ChatMessageExtras, MessageReactionExtras {
  id: string;
  senderId: string;
  /** who wrote it, so a thread can show a name without a second lookup */
  username: string;
  /** already resolved (uploaded photo -> chosen avatar); null when unknown */
  avatarUrl: string | null;
  /** null for a sticker, a gift or a game card */
  body: string | null;
  createdAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  /** set with `unsent`, so a phone build from before unsending shows its "message deleted" line rather than an empty bubble */
  deleted?: boolean;
}

export interface Conversation {
  userId: string;
  username: string;
  /** The name they chose to be shown by; null when they have none. */
  displayName: string | null;
  avatarUrl: string | null;
  online: boolean;
  /** "Kurdish and you" (shared kurdish-sign.ts), while the two are friends and they show it */
  kurdishSign: KurdishSign | null;
  /** present (true) while they are a Hevalo+ member, whose seal stands after their name */
  member?: true;
  /** the text of the last message; for a sticker, a gift or a game card, an English stand-in (chat/kinds.ts) */
  lastMessage: string;
  /** what the last message is, so the apps can write their own line for one without words */
  lastKind: ChatMessageKind;
  lastAt: string;
  lastFromMe: boolean;
  unread: number;
}

/**
 * Direct messages between friends, up to 2000 characters of plain text. Live delivery, typing and receipts go over
 * the WebSocket gateway; the rows are the history and offline store. Blocks are silent: a message to someone who
 * blocked the sender is dropped, but the sender sees it as sent. With someone under 18 on either side, a message
 * carries no contact details (chat/contact.ts).
 */
export class ChatService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly friends: FriendService,
    private readonly notifier: Notifier,
    private readonly moderation?: ChatModeration,
    private readonly badges?: ChatBadges,
    /** pushes to the reader's phones once a message is live (chat/message-push.ts) */
    private readonly pushes?: Pick<MessagePushes, 'direct'>,
    private readonly log?: WarnLog,
  ) {}

  /**
   * A text message, or with `thanksFor` (a gift batch the sender was given in this chat) a one-tap thanks for it, which
   * is stored with a fixed text rather than the client's and marks the gift thanked (gifts/thanks.ts), or with `sticker` a
   * sticker or with `voice` a voice message (chat/voices.ts), which have no words to check. With `rojId` it answers a Roj of `to`'s that the sender
   * may open (roj/replies.ts), and with `replyTo` a message of this chat; an id from anywhere else is left out.
   */
  async send(
    from: string,
    to: string,
    rawBody: string,
    publicUrl: PublicUrl = () => null,
    { thanksFor, rojId, replyTo, sticker = null, voice = null }: { thanksFor?: string; rojId?: string; replyTo?: string; sticker?: AnySticker | null; voice?: SentVoice | null } = {},
  ): Promise<DmMessage> {
    if (from === to) throw new AppError('SELF_DM', 400, 'you cannot message yourself');
    const wordless = sticker !== null || voice !== null;
    const kind = voice ? 'voice' : sticker ? 'sticker' : thanksFor ? 'thanks' : 'text';
    const trimmed = wordless ? '' : thanksFor ? THANKS_FALLBACK_BODY : stripControlChars(rawBody).trim();
    if (!wordless && (!trimmed || trimmed.length > MAX_MESSAGE_LEN)) {
      throw new AppError('BAD_MESSAGE', 400, `message must be 1–${MAX_MESSAGE_LEN} characters`);
    }
    // a supervised teen's parent may have switched messages off, or Hevalo may be resting
    await assertParentalAllowed(this.pool, from, 'chat');
    // The escalation mute applies everywhere.
    if (this.moderation && (await this.moderation.isChatMuted(from))) {
      throw new AppError('CHAT_MUTED', 403, 'you are muted from chat');
    }
    const { lo, hi } = canonicalPair(from, to);
    // one read for both rules: a block either way, then friendship
    const status = await this.friends.statusBetween(from, to);
    // silent block: pretend it sent, but drop it (never reveal the block)
    if (status === 'blocked') {
      if (rojId && !(await canAnswerRoj(this.pool, { rojId, authorId: to, senderId: from, blocked: true }))) throw rojGone();
      return {
        id: randomUUID(),
        senderId: from,
        username: '',
        avatarUrl: null,
        body: wordless ? null : trimmed,
        createdAt: new Date().toISOString(),
        deliveredAt: null,
        readAt: null,
        kind,
        gift: null,
        game: null,
        thanks: null,
        sticker,
        voice: drawnVoice(voice),
        roj: rojId ? closedRoj(rojId) : null,
        replyTo: replyTo ? await this.quote(lo, hi, replyTo) : null,
        reactions: [],
      };
    }
    if (status !== 'friends') {
      throw new AppError('NOT_FRIENDS', 403, 'you can only message friends');
    }
    if (rojId && !(await canAnswerRoj(this.pool, { rojId, authorId: to, senderId: from }))) throw rojGone();
    await assertOwnStickers(this.pool, from, [sticker]);
    await assertAdultsForOwn(this.pool, sticker, 'SELECT unnest(ARRAY[$1, $2]::uuid[])', [from, to]);
    if (kind === 'text') {
      await refuseContactDetails(this.pool, this.moderation, { writerId: from, text: trimmed, targetType: 'dm_message', readersSql: '$2', params: [to] }, this.log);
    }

    // mask profanity on delivery; flagged messages feed repeat-offender escalation (a thanks, a sticker and a voice message have no words to read)
    const filtered = this.moderation && kind === 'text' ? this.moderation.filter(trimmed) : { masked: trimmed, flagged: false };
    const body = wordless ? null : filtered.masked;

    // The sender's name comes back with the insert so the notification can say who wrote, even for a first message
    // from someone not yet in the recipient's conversation list.
    const insert = (executor: Pick<pg.Pool, 'query'>) =>
      executor.query<
        QuoteColumns & {
          id: string;
          created_at: Date;
          username: string;
          profile_photo_key: string | null;
          selected_avatar_key: string | null;
          to_muted: boolean;
        }
      >(
        // a suspended or banned person cannot be written to: nothing is stored, and the sender is told it isn't available
        `WITH ins AS (
           INSERT INTO dm_messages (user_lo, user_hi, sender_id, body, kind, gift_batch_id, roj_id, sticker, voice_key, voice_ms, voice_bars, reply_to_id)
           SELECT $1::uuid, $2::uuid, $3::uuid, $4, $6::text, $7::uuid, $8::uuid, $9::text, $11::text, $12::int, $13::text,
                  (SELECT a.id FROM dm_messages a WHERE a.id = $10::uuid AND a.user_lo = $1::uuid AND a.user_hi = $2::uuid AND ${reactableSql('a')})
            WHERE EXISTS (SELECT 1 FROM users t WHERE t.id = $5 AND ${availableSql('t')})
           RETURNING id, created_at, sender_id, reply_to_id, voice_key
         ), ${KEEP_VOICE_SQL}
         SELECT ins.id, ins.created_at, u.username, u.profile_photo_key, u.selected_avatar_key, ${switchedOffSql('$5::uuid', 'chat')} AS to_muted,
                ins.reply_to_id, ${QUOTE_COLUMNS}
           FROM ins JOIN users u ON u.id = ins.sender_id ${quoteJoinSql('dm_messages', 'ins')}`,
        [lo, hi, from, body, to, kind, thanksFor ?? null, rojId ?? null, sticker, replyTo ?? null, voice?.key ?? null, voice?.ms ?? null, voice?.bars ?? null],
      );
    let thanks: ChatThanksRef | null = null;
    const row = thanksFor
      ? await inTransaction(this.pool, async (client) => {
          thanks = await claimThanks(client, thanksFor, from, { kind: 'dm', userLo: lo, userHi: hi });
          const inserted = await insert(client);
          if (!inserted.rows[0]) throw accountUnavailable();
          return inserted;
        })
      : await insert(this.pool);
    if (!row.rows[0]) throw accountUnavailable();
    // a flagged message is counted against its writer, and goes to a moderator with the words that matched
    if (filtered.flagged && this.moderation) {
      const flagged: FlaggedMessage = { targetType: 'dm_message', id: row.rows[0].id, words: filtered.hits ?? [] };
      void this.moderation.recordOffense(from, flagged).catch(bestEffort(this.log, 'flagged message not recorded', { userId: from, messageId: flagged.id }));
    }
    if (this.badges && kind === 'text') void this.badges.onLetterSent(from, to).catch(() => undefined);
    if (kind === 'text') await saveMentions(this.pool, 'message', row.rows[0].id, from, body);
    if (kind === 'text') await countPassedOn(this.pool, from, body);
    const message: DmMessage = {
      id: row.rows[0]!.id,
      senderId: from,
      username: row.rows[0]!.username,
      avatarUrl: resolveAvatarUrl(row.rows[0]!.profile_photo_key, row.rows[0]!.selected_avatar_key, publicUrl),
      body,
      createdAt: row.rows[0]!.created_at.toISOString(),
      deliveredAt: null,
      readAt: null,
      kind,
      gift: null,
      game: null,
      thanks,
      sticker,
      voice: drawnVoice(voice),
      roj: null,
      replyTo: toQuote(row.rows[0]!),
      reactions: [],
    };
    // each side's card is what they may open themselves, and so are the people named
    const forReader = async (reader: string): Promise<DmMessage> => {
      const [named] = await withMentions(this.pool, 'message', [message], (m) => (kind === 'text' ? m.body : null), reader);
      return { ...named!, roj: await cardFor(reader) };
    };
    const cardFor = async (reader: string) => (rojId ? ((await rojRefs(this.pool, reader, [rojId], publicUrl)).get(rojId) ?? null) : null);
    await this.liveTo(to, row.rows[0]!.to_muted, {
      type: 'dm',
      from,
      fromUsername: row.rows[0]!.username,
      message: await forReader(to),
    });
    return forReader(from);
  }

  /** A message of a chat as the quote of an answer to it. */
  private async quote(lo: string, hi: string, messageId: string): Promise<ReturnType<typeof toQuote>> {
    const found = await this.pool.query<QuoteColumns>(
      `SELECT a.reply_to_id, ${QUOTE_COLUMNS}
         FROM (SELECT id AS reply_to_id FROM dm_messages WHERE id = $1 AND user_lo = $2 AND user_hi = $3 AND ${reactableSql('dm_messages')}) a
         ${quoteJoinSql('dm_messages', 'a')}`,
      [messageId, lo, hi],
    );
    return found.rows[0] ? toQuote(found.rows[0]) : null;
  }

  /**
   * A game card from `from` to `to`: a message pointing at a lobby, so it can show the lobby's live state. The text
   * checks (length, profanity mask, trust and automated screening) are skipped as there is no text, but the rest
   * holds: friends only, a block drops it silently, and both the moderation mute (403 MUTED, asked here because a
   * card has no route of its own) and the escalation mute apply.
   */
  async sendCard(from: string, to: string, card: ChatGameRef, publicUrl: PublicUrl = () => null): Promise<DmMessage> {
    if (from === to) throw new AppError('SELF_DM', 400, 'you cannot message yourself');
    await assertUnrestricted(this.pool, from, 'chat');
    // a card is a message, so a parent's switch for messages covers it too
    await assertParentalAllowed(this.pool, from, 'chat');
    if (this.moderation && (await this.moderation.isChatMuted(from))) {
      throw new AppError('CHAT_MUTED', 403, 'you are muted from chat');
    }
    const status = await this.friends.statusBetween(from, to);
    if (status === 'blocked') {
      return {
        id: randomUUID(),
        senderId: from,
        username: '',
        avatarUrl: null,
        body: null,
        createdAt: new Date().toISOString(),
        deliveredAt: null,
        readAt: null,
        kind: 'game',
        gift: null,
        game: card,
        reactions: [],
      };
    }
    if (status !== 'friends') {
      throw new AppError('NOT_FRIENDS', 403, 'you can only message friends');
    }
    const { lo, hi } = canonicalPair(from, to);
    const row = await this.pool.query<{
      id: string;
      created_at: Date;
      username: string;
      profile_photo_key: string | null;
      selected_avatar_key: string | null;
      to_muted: boolean;
    }>(
      `WITH ins AS (
         INSERT INTO dm_messages (user_lo, user_hi, sender_id, kind, game, game_lobby_id)
         SELECT $1, $2, $3, 'game', $4, $5 WHERE EXISTS (SELECT 1 FROM users t WHERE t.id = $6 AND ${availableSql('t')})
         RETURNING id, created_at, sender_id
       )
       SELECT ins.id, ins.created_at, u.username, u.profile_photo_key, u.selected_avatar_key, ${switchedOffSql('$6::uuid', 'chat')} AS to_muted
         FROM ins JOIN users u ON u.id = ins.sender_id`,
      [lo, hi, from, card.game, card.lobbyId, to],
    );
    if (!row.rows[0]) throw accountUnavailable();
    const message: DmMessage = {
      id: row.rows[0]!.id,
      senderId: from,
      username: row.rows[0]!.username,
      avatarUrl: resolveAvatarUrl(row.rows[0]!.profile_photo_key, row.rows[0]!.selected_avatar_key, publicUrl),
      body: null,
      createdAt: row.rows[0]!.created_at.toISOString(),
      deliveredAt: null,
      readAt: null,
      kind: 'game',
      gift: null,
      game: card,
      reactions: [],
    };
    await this.liveTo(to, row.rows[0]!.to_muted, { type: 'dm', from, fromUsername: row.rows[0]!.username, message });
    return message;
  }

  /**
   * A new message to `to`'s open apps, unless a parent switched their messages off (`muted`, read with the insert): it
   * is kept, and shows when they are on again, but nothing arrives live meanwhile. A lost event only means the thread
   * catches up on its next read. Their phones are told too, since no app of theirs may be open.
   */
  private async liveTo(to: string, muted: boolean, event: { type: 'dm'; from: string; fromUsername: string; message: DmMessage }): Promise<void> {
    if (muted) return;
    await this.notifier.notifyUser(to, event).catch(() => undefined);
    void this.pushes?.direct(event.from, to, event.message);
  }

  /** Paginated history, newest first before `before`; marks incoming messages delivered. */
  async history(
    user: string,
    other: string,
    before?: string,
    limit = 30,
    publicUrl: PublicUrl = () => null,
  ): Promise<{ messages: DmMessage[]; background: ChatBackgroundRow | null; madeStickers: boolean }> {
    const { lo, hi } = canonicalPair(user, other);
    // An open thread polls this, so it is one statement: whether a block stands between them (then nothing is
    // returned or marked), the page, with the first one the chat's background and whether stickers people made can be
    // sent here, and their messages marked delivered. The page comes from the statement's
    // snapshot, before the marking; there is always one row carrying the flags.
    const result = await this.pool.query<
      Partial<KindColumns> & QuoteColumns & {
        blocked: boolean;
        delivered: number;
        background: ChatBackgroundRow | null;
        made_stickers: boolean;
        id: string | null;
        sender_id: string;
        username: string;
        profile_photo_key: string | null;
        selected_avatar_key: string | null;
        body: string | null;
        created_at: Date;
        delivered_at: Date | null;
        read_at: Date | null;
        deleted_at: Date | null;
        roj_id: string | null;
      }
    >(
      `WITH flags AS (
         SELECT EXISTS (SELECT 1 FROM blocks
                         WHERE (blocker_id = $4 AND blocked_id = $5) OR (blocker_id = $5 AND blocked_id = $4)) AS blocked
       ), delivered AS (
         UPDATE dm_messages SET delivered_at = now()
          WHERE user_lo = $1 AND user_hi = $2 AND sender_id = $5 AND delivered_at IS NULL
            AND NOT (SELECT blocked FROM flags)
          RETURNING 1
       )
       SELECT f.blocked, (SELECT count(*)::int FROM delivered) AS delivered, ${before ? 'NULL' : chatBackgroundSql('person', '$4::uuid', '$5::uuid')} AS background,
              ${before ? 'false' : adultsAloneSql('$4::uuid, $5::uuid')} AS made_stickers, page.*
         FROM flags f
         LEFT JOIN LATERAL (
           SELECT m.id, m.sender_id, u.username, u.profile_photo_key, u.selected_avatar_key,
                  m.body, m.created_at, m.delivered_at, m.read_at, m.deleted_at,
                  m.kind, m.gift_batch_id, m.game, m.game_lobby_id, m.sticker, m.voice_ms, m.voice_bars, m.roj_id, m.reply_to_id,
                  ${QUOTE_COLUMNS}
             FROM dm_messages m JOIN users u ON u.id = m.sender_id ${quoteJoinSql('dm_messages', 'm')}
            WHERE m.user_lo = $1 AND m.user_hi = $2 ${before ? 'AND m.created_at < $6::timestamptz' : ''}
            ORDER BY m.created_at DESC LIMIT $3
         ) page ON NOT f.blocked
        ORDER BY page.created_at DESC`,
      before ? [lo, hi, limit, user, other, before] : [lo, hi, limit, user, other],
    );
    const head = result.rows[0]!;
    if (head.blocked) return { messages: [], background: null, madeStickers: false };
    if (head.delivered > 0) {
      await this.notifier.notifyUser(other, { type: 'dm_delivered', by: user }).catch(() => undefined);
    }
    const page = result.rows.filter((r): r is typeof r & KindColumns & { id: string } => r.id !== null);
    const live = page.filter((r) => !r.deleted_at);
    // the gifts on this page, as this reader sees them (theirs to open, or not), the gifts its thanks answer, the Roj its
    // messages do, and what people reacted with
    const [cards, thanked, rojs, reactions, named] = await Promise.all([
      giftCards(
        this.pool,
        live.flatMap((r) => (r.kind === 'gift' && r.gift_batch_id ? [r.gift_batch_id] : [])),
        { id: user, seesEveryone: true },
        publicUrl,
      ),
      thanksRefs(this.pool, live.flatMap((r) => (r.kind === 'thanks' && r.gift_batch_id ? [r.gift_batch_id] : []))),
      rojRefs(this.pool, user, live.flatMap((r) => (r.roj_id ? [r.roj_id] : [])), publicUrl),
      reactionsFor(this.pool, 'dm_message_reactions', live.map((r) => r.id), user, publicUrl),
      mentionsIn(this.pool, 'message', live.map((r) => ({ id: r.id, text: r.body })), user),
    ]);
    const messages = page
      .map((r): DmMessage => {
        const base = {
          id: r.id,
          senderId: r.sender_id,
          username: r.username,
          avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
          createdAt: r.created_at.toISOString(),
          deliveredAt: r.delivered_at ? r.delivered_at.toISOString() : null,
          readAt: r.read_at ? r.read_at.toISOString() : null,
          kind: r.kind,
        };
        // an unsent message keeps its place in the thread, and nothing of what it said
        if (r.deleted_at) return { ...base, body: '', gift: null, game: null, thanks: null, sticker: null, voice: null, roj: null, replyTo: null, ...noReactions(), unsent: true, deleted: true };
        return {
          ...base,
          body: r.body,
          gift: r.kind === 'gift' && r.gift_batch_id ? cards.get(r.gift_batch_id) ?? null : null,
          game: gameRef(r),
          thanks: r.kind === 'thanks' && r.gift_batch_id ? thanked.get(r.gift_batch_id) ?? null : null,
          sticker: stickerRef(r),
          voice: voiceRef(r),
          roj: r.roj_id ? rojs.get(r.roj_id) ?? null : null,
          replyTo: toQuote(r),
          ...(reactions.get(r.id) ?? noReactions()),
          ...(named.has(r.id) ? { mentions: named.get(r.id) } : {}),
        };
      })
      .reverse();
    return { messages, background: head.background, madeStickers: head.made_stickers }; // ascending for display
  }

  /** Mark all messages from `other` read; notify them (read receipt). */
  async markRead(user: string, other: string): Promise<number> {
    const { lo, hi } = canonicalPair(user, other);
    const res = await this.pool.query(
      `UPDATE dm_messages SET read_at = now()
        WHERE user_lo = $1 AND user_hi = $2 AND sender_id = $3 AND read_at IS NULL`,
      [lo, hi, other],
    );
    const n = res.rowCount ?? 0;
    if (n > 0) await this.notifier.notifyUser(other, { type: 'dm_read', by: user }).catch(() => undefined);
    return n;
  }

  /**
   * Typing indicator, between friends only, as messages are; otherwise anyone could reach any account's live
   * connection. Silent either way, so it reveals nothing about blocks or friendships. A block either way reads as
   * 'blocked', never 'friends', so the one read answers both.
   */
  async typing(from: string, to: string): Promise<void> {
    if ((await this.friends.statusBetween(from, to)) !== 'friends') return;
    await this.notifier.notifyUser(to, { type: 'dm_typing', from }).catch(() => undefined);
  }

  /**
   * A message in the reader's chat with `other` as a place to react (chat/reactions.ts), under sending's rules: a parent's
   * switch, the escalation mute and friendship. A block reads as the message being gone. Both sides' open apps hear of a
   * change, the reader's other devices included.
   */
  async reactionSpot(user: string, other: string, messageId: string): Promise<MessageSpot> {
    if (user === other) throw new AppError('SELF_DM', 400, 'you cannot message yourself');
    await assertParentalAllowed(this.pool, user, 'chat');
    if (this.moderation && (await this.moderation.isChatMuted(user))) {
      throw new AppError('CHAT_MUTED', 403, 'you are muted from chat');
    }
    const status = await this.friends.statusBetween(user, other);
    if (status === 'blocked') throw messageGone();
    if (status !== 'friends') throw new AppError('NOT_FRIENDS', 403, 'you can only message friends');
    await this.assertReactable(this.pool, user, other, messageId);
    return messageSpot('dm_message_reactions', messageId, {
      open: (db) => this.assertReactable(db, user, other, messageId),
      tell: async (told, own) => {
        const event = { type: 'dm_reaction', from: user, to: other, messageId };
        const switched = await this.pool.query<{ off: boolean }>(`SELECT ${switchedOffSql('$1::uuid', 'chat')} AS off`, [other]);
        await Promise.all([
          this.notifier.notifyUser(user, { ...event, ...own }).catch(() => undefined),
          switched.rows[0]!.off ? undefined : this.notifier.notifyUser(other, { ...event, ...told }).catch(() => undefined),
        ]);
      },
    });
  }

  /** Who reacted to a message in the reader's chat with `other`. */
  async reactors(user: string, other: string, messageId: string, publicUrl: PublicUrl = () => null): Promise<MessageReactor[]> {
    if ((await this.friends.statusBetween(user, other)) === 'blocked') throw messageGone();
    await this.assertReactable(this.pool, user, other, messageId);
    return reactorsOf(this.pool, 'dm_message_reactions', messageId, user, publicUrl);
  }

  private async assertReactable(db: Executor, user: string, other: string, messageId: string): Promise<void> {
    const { lo, hi } = canonicalPair(user, other);
    const found = await db.query(
      `SELECT 1 FROM dm_messages WHERE id = $1 AND user_lo = $2 AND user_hi = $3 AND deleted_at IS NULL AND ${reactableSql('dm_messages')}`,
      [messageId, lo, hi],
    );
    if (!found.rows[0]) throw messageGone();
  }

  /**
   * Takes back one of the writer's own texts, voice messages or stickers, at any time: it keeps its place in the thread as unsent, its words
   * leave every answer and its reactions go, and both sides' open apps hear at once. The row stays for a moderator, as
   * a removed group message does. Unsending it again answers the same, so a second tap is harmless.
   */
  async unsend(user: string, other: string, messageId: string): Promise<void> {
    const { lo, hi } = canonicalPair(user, other);
    const res = await this.pool.query<{ unsent_now: boolean; to_muted: boolean }>(
      `WITH mine AS (
         SELECT id, deleted_at FROM dm_messages
          WHERE id = $1 AND user_lo = $2 AND user_hi = $3 AND sender_id = $4 AND kind IN ('text', 'voice', 'sticker')
          FOR UPDATE
       ), unsent AS (
         UPDATE dm_messages m SET deleted_at = now() FROM mine WHERE m.id = mine.id AND mine.deleted_at IS NULL RETURNING m.id
       ), gone AS (
         DELETE FROM dm_message_reactions WHERE message_id IN (SELECT id FROM unsent)
       )
       SELECT EXISTS (SELECT 1 FROM unsent) AS unsent_now, ${switchedOffSql('$5::uuid', 'chat')} AS to_muted FROM mine`,
      [messageId, lo, hi, user, other],
    );
    const row = res.rows[0];
    if (!row) throw messageGone();
    if (!row.unsent_now) return;
    const event = { type: 'dm_unsent', from: user, to: other, messageId };
    await Promise.all([
      this.notifier.notifyUser(user, event).catch(() => undefined),
      row.to_muted ? undefined : this.notifier.notifyUser(other, event).catch(() => undefined),
    ]);
  }

  /**
   * The conversation list's unread counts alone, for the badges: each person with messages to you unread, under the
   * list's own rules (no deleted accounts, nobody across a block). Counted from the unread rows of each side of the
   * pair, and each person looked up once, so a long list never reads every account.
   */
  async unread(user: string): Promise<Array<{ userId: string; unread: number }>> {
    const rows = await askOften<{ sender_id: string; unread: number }>(
      this.pool,
      `SELECT w.sender_id, w.unread
         FROM (
           SELECT sender_id, count(*)::int AS unread FROM dm_messages
            WHERE user_lo = $1 AND sender_id <> $1 AND read_at IS NULL AND deleted_at IS NULL GROUP BY sender_id
           UNION ALL
           SELECT sender_id, count(*)::int FROM dm_messages
            WHERE user_hi = $1 AND sender_id <> $1 AND read_at IS NULL AND deleted_at IS NULL GROUP BY sender_id
         ) w
        WHERE (SELECT u.deleted_at IS NULL FROM users u WHERE u.id = w.sender_id)
          AND ${notBlockedSql('w.sender_id', '$1::uuid')}`,
      [user],
    );
    return rows.rows.map((r) => ({ userId: r.sender_id, unread: r.unread }));
  }

  /** Conversation list: last message + unread per correspondent (blocks hidden). */
  async conversations(user: string, publicUrl: PublicUrl = () => null): Promise<Conversation[]> {
    const rows = await askOften<{
      other: string;
      username: string;
      display_name: string | null;
      profile_photo_key: string | null;
      selected_avatar_key: string | null;
      last_seen_at: Date | null;
      kurdish_sign: KurdishSign | null;
      member: boolean | null;
      body: string | null;
      kind: ChatMessageKind;
      created_at: Date;
      sender_id: string;
      unread: number;
    }>(
      this.pool,
      `WITH convo AS (
         SELECT *, row_number() OVER (PARTITION BY user_lo, user_hi ORDER BY created_at DESC) rn
           FROM dm_messages WHERE (user_lo = $1 OR user_hi = $1) AND deleted_at IS NULL
       )
       SELECT CASE WHEN c.user_lo = $1 THEN c.user_hi ELSE c.user_lo END AS other,
              u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, c.body, c.kind, c.created_at, c.sender_id,
              CASE WHEN ${areFriendsSql('u.id', '$1::uuid')} THEN u.last_seen_at END AS last_seen_at,
              CASE WHEN u.kurdish_sign IS NOT NULL AND ${areFriendsSql('u.id', '$1::uuid')} THEN u.kurdish_sign END AS kurdish_sign,
              ${premiumUntilSql('u')} > now() AS member,
              (SELECT count(*)::int FROM dm_messages m
                WHERE m.user_lo = c.user_lo AND m.user_hi = c.user_hi
                  AND m.sender_id <> $1 AND m.read_at IS NULL AND m.deleted_at IS NULL) AS unread
         FROM convo c
         JOIN users u ON u.id = CASE WHEN c.user_lo = $1 THEN c.user_hi ELSE c.user_lo END
        WHERE c.rn = 1 AND u.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM blocks b
             WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
          )
        ORDER BY c.created_at DESC`,
      [user],
    );
    const now = new Date();
    return rows.rows.map((r) => ({
      userId: r.other,
      username: r.username,
      displayName: r.display_name,
      avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
      online: isOnline(r.last_seen_at, now),
      kurdishSign: r.kurdish_sign,
      ...(r.member ? { member: true as const } : {}),
      lastMessage: previewText(r.kind, r.body),
      lastKind: r.kind,
      lastAt: r.created_at.toISOString(),
      lastFromMe: r.sender_id === user,
      unread: r.unread,
    }));
  }
}
