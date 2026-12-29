import type pg from 'pg';
import { postLinkOf, type ChatMessageKind, type PlayGame } from '@kurda/shared';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import { switchedOffSql } from '../parental/supervision.js';
import type { Notification } from '../push/service.js';

/**
 * Pushes for messages, in direct chats and in groups, sent once the message is stored and live. They never go into the
 * notification list, since each chat keeps its own unread count. A group pushes to every member who would see the
 * message live: not its writer, nobody with a block between them and the writer, nobody whose parent switched chats
 * off, and nobody who muted the group's notifications. A busy chat buzzes a phone at most once a minute
 * (`MESSAGE_PUSH_GAP_MS`), and the person's own setting for messages and quiet hours are asked at delivery.
 */

/** How long a conversation stays quiet on someone's phones after it buzzed them. */
export const MESSAGE_PUSH_GAP_MS = 60_000;
/** The most of a message a push shows; the rest is in the chat. */
export const MESSAGE_PUSH_CHARS = 140;

/** What a push says of a message: its kind, and its words when it has any. */
export interface MessagePreview {
  kind: ChatMessageKind;
  body: string | null;
  /** the game a card invites to, for its name (push/texts.ts) */
  game?: { game: PlayGame } | null;
}

export interface MessagePushDeps {
  /** sends the pushes, through the queue when there is one, and never into the notification list */
  send: (pushes: ReadonlyArray<{ userId: string; notification: Notification }>) => Promise<void>;
  /** true the first time `key` is asked for within `ms`; without it, every message is pushed */
  firstIn?: (key: string, ms: number) => Promise<boolean>;
  log?: { warn: (obj: unknown, msg?: string) => void };
}

/** A message's words cut to what a push shows, on a word boundary when there is one close by. */
export function pushExcerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= MESSAGE_PUSH_CHARS) return flat;
  const cut = flat.slice(0, MESSAGE_PUSH_CHARS - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > MESSAGE_PUSH_CHARS * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** What a push is about: the message's kind, or `post` for one that only passes a post or a day on; its link is never shown, only what the writer said of it. */
type Told = Omit<MessagePreview, 'kind'> & { kind: ChatMessageKind | 'post' };
function toldOf(preview: MessagePreview): Told {
  const passed = preview.kind === 'text' ? postLinkOf(preview.body) : null;
  if (!passed) return preview;
  return passed.answers ? { ...preview, body: passed.rest } : { ...preview, kind: 'post', body: null };
}

/** What a message push says: the writer's own words, or for anything without any the English that push/copy/en.ts has. */
function words(preview: Told, name: string, inGroup: boolean): string {
  if (preview.kind === 'voice') return inGroup ? `${name} sent a voice message` : 'Sent you a voice message';
  if (preview.kind === 'sticker') return inGroup ? `${name} sent a sticker` : 'Sent you a sticker';
  if (preview.kind === 'post') return inGroup ? `${name} shared a post` : 'Shared a post with you';
  if (preview.kind === 'gift') return inGroup ? `${name} sent a gift 🎁` : 'Sent you a gift 🎁';
  if (preview.kind === 'game') return inGroup ? `${name} invited everyone to play 🎮` : 'Invited you to play 🎮';
  const text = pushExcerpt(preview.body ?? '');
  return inGroup ? `${name}: ${text}` : text;
}

/** What the message is, for a push worded in the reader's language. */
const what = (preview: Told): Record<string, string> => ({ what: preview.kind, ...(preview.game ? { game: preview.game.game } : {}) });

/** A push title within what the queue takes. */
const title = (text: string): string => (text.length > 120 ? `${text.slice(0, 119)}…` : text);

export class MessagePushes {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: MessagePushDeps,
  ) {}

  /** After a message in a group's chat: one push to each member who would see it live and has not muted the group. */
  async group(groupId: string, senderId: string, preview: MessagePreview): Promise<void> {
    try {
      const r = await this.pool.query<{ group_name: string; username: string; display_name: string | null; to: string[] }>(
        `SELECT g.name AS group_name, s.username, s.display_name,
                COALESCE(array_agg(m.user_id) FILTER (WHERE m.user_id IS NOT NULL), '{}') AS to
           FROM groups g
           JOIN users s ON s.id = $2
           LEFT JOIN group_members m ON m.group_id = g.id AND m.user_id <> $2
                 AND (m.notify_muted_until IS NULL OR m.notify_muted_until <= now())
                 AND ${notBlockedSql('m.user_id', '$2::uuid')} AND NOT ${switchedOffSql('m.user_id', 'chat')}
                 AND EXISTS (SELECT 1 FROM users r WHERE r.id = m.user_id AND ${availableSql('r')})
          WHERE g.id = $1
          GROUP BY g.name, s.username, s.display_name`,
        [groupId, senderId],
      );
      const row = r.rows[0];
      if (!row || row.to.length === 0) return;
      const name = row.display_name?.trim() || row.username;
      const told = toldOf(preview);
      const notification: Notification = {
        category: 'messages',
        title: title(row.group_name),
        body: words(told, name, true),
        data: { kind: 'group_message', groupId, groupName: row.group_name, fromUserId: senderId, fromName: name, ...what(told) },
      };
      const to = await this.due(row.to, (userId) => `push:msg:group:${groupId}:${userId}`);
      if (to.length > 0) await this.deps.send(to.map((userId) => ({ userId, notification })));
    } catch (err) {
      // A push is a courtesy: the message is stored and live whatever happens here.
      this.deps.log?.warn({ err, groupId }, 'group message push not sent');
    }
  }

  /** After a direct message that was delivered (not dropped for a block, nor kept from a teen by a parent's switch). */
  async direct(fromId: string, toId: string, preview: MessagePreview): Promise<void> {
    try {
      const r = await this.pool.query<{ username: string; display_name: string | null }>(`SELECT username, display_name FROM users WHERE id = $1`, [
        fromId,
      ]);
      const row = r.rows[0];
      if (!row) return;
      const name = row.display_name?.trim() || row.username;
      const told = toldOf(preview);
      const notification: Notification = {
        category: 'messages',
        title: title(name),
        body: words(told, name, false),
        data: { kind: 'dm', fromUserId: fromId, fromName: name, username: row.username, ...what(told) },
      };
      const to = await this.due([toId], () => `push:msg:dm:${fromId}:${toId}`);
      if (to.length > 0) await this.deps.send([{ userId: toId, notification }]);
    } catch (err) {
      this.deps.log?.warn({ err }, 'direct message push not sent');
    }
  }

  /** The people this conversation has not buzzed within the last minute, each now marked as buzzed. */
  private async due(userIds: readonly string[], key: (userId: string) => string): Promise<string[]> {
    const firstIn = this.deps.firstIn;
    if (!firstIn) return [...userIds];
    // When the store cannot answer, the push goes: one buzz too many beats a message nobody hears about.
    const first = await Promise.all(userIds.map((id) => firstIn(key(id), MESSAGE_PUSH_GAP_MS).catch(() => true)));
    return userIds.filter((_id, i) => first[i]);
  }
}
