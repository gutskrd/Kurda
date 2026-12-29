import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { MESSAGE_MARKS, SHARED_CARDS_PER_READ, type ChatUnread, type SharedCards } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import { parentalAllows, requireSwitchOn } from '../parental/supervision.js';
import type { ChatService } from './service.js';
import { MAX_MESSAGE_LEN } from './service.js';
import { DM_TYPING_ROUTE, TYPING_RATE_LIMIT } from './typing.js';
import type { TrustService } from '../trust/service.js';
import { takeDailyOrRefuse } from '../limits/limits.js';
import type { AiModerationService } from '../moderation/ai-service.js';
import type { GroupChatService } from '../groups/chat-service.js';
import type { RojFaces } from '../roj/faces.js';
import type { ChatBackgrounds } from './backgrounds.js';
import { newReaction } from '../roj/routes.js';
import { reactToMessage } from './reactions.js';
import { sharedCards } from './shared.js';
import type { ChatVoices } from './voices.js';
import { anySticker } from '../stickers/access.js';

const userParam = z.object({ userId: lowerUuid() });
/** Ids in one query value, apart by commas. */
const idList = z
  .string()
  .max(SHARED_CARDS_PER_READ * 40)
  .default('')
  .transform((ids) => (ids ? [...new Set(ids.split(','))] : []))
  .pipe(z.array(lowerUuid()).max(SHARED_CARDS_PER_READ));
const messageParams = z.object({ userId: lowerUuid(), messageId: lowerUuid() });
/** What `PUT …/reaction` on a message takes, in a direct chat and a group (shared `NewMessageReaction`). */
export const newMessageReaction = newReaction.extend({ emoji: z.enum(MESSAGE_MARKS).nullable() });

/** Counts a reaction on a message toward the day's ceiling, direct chats and groups together. */
export async function takeReaction(app: FastifyInstance, userId: string): Promise<void> {
  const redis = app.hasDecorator('redis') ? app.redis : undefined;
  await takeDailyOrRefuse(redis, 'likes_per_day', userId, 'too many reactions today; try again tomorrow', { prefix: 'message-reactions', log: app.log });
}

/** Direct messages: sent over HTTP, received and acknowledged over the WebSocket. */
export function registerChatRoutes(
  server: FastifyInstance,
  chat: ChatService,
  { faces, backgrounds, voices, trust, aiMod }: { faces: RojFaces; backgrounds: ChatBackgrounds; voices: ChatVoices; trust?: TrustService; aiMod?: AiModerationService },
): void {
  const app = zodRoutes(server);
  /** Conversation list with last message + unread counts; not while a parent has messages switched off. */
  app.get('/chat/conversations', { preHandler: [requireAccount, requireSwitchOn('chat')] }, async (req) => ({
    conversations: await chat.conversations(req.user!.id, (k) => (app.storage ? app.storage.publicUrl(k) : null)),
  }));

  /** The posts and days behind the links in chats, direct and group, as this reader may see them. */
  app.get(
    '/chat/shared',
    {
      schema: { querystring: z.object({ posts: idList, days: idList }) },
      config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireSwitchOn('chat')],
    },
    async (req): Promise<SharedCards> => sharedCards(app.db, req.user!.id, req.query, (k) => (app.storage ? app.storage.publicUrl(k) : null)),
  );

  /** Paginated history with a user, the first page with the chat's background and whether stickers people made can be sent here; marks their messages delivered. */
  app.get(
    '/chat/:userId/messages',
    {
      schema: {
        params: userParam,
        querystring: z.object({ before: z.string().datetime().optional() }),
      },
      preHandler: [requireAccount, requireSwitchOn('chat')],
    },
    async (req) => {
      const { userId } = req.params;
      const { before } = req.query;
      const publicUrl = (k: string): string | null => (app.storage ? app.storage.publicUrl(k) : null);
      const { messages, background, madeStickers } = await chat.history(req.user!.id, userId, before, 30, publicUrl);
      return { messages, ...(before ? {} : { background: await backgrounds.shown(background, req.user!.id, 'person', publicUrl), madeStickers }) };
    },
  );

  /** Send a message (friends-only; silently dropped if they blocked you). */
  app.post(
    '/chat/:userId/messages',
    {
      // `thanksFor`: a one-tap thanks for a gift in this chat, stored with a fixed text; `rojId`: the other person's Roj
      // these words, this sticker or this voice message answer; `voice`: a recording put in storage first (chat/voices.ts); `replyTo`: the message of this chat they answer (ChatService.send)
      schema: {
        params: userParam,
        body: z.union([
          z.object({ sticker: anySticker, rojId: lowerUuid().optional(), replyTo: lowerUuid().optional() }),
          z.object({ voice: lowerUuid(), rojId: lowerUuid().optional(), replyTo: lowerUuid().optional() }),
          z.object({ body: z.string().min(1).max(MAX_MESSAGE_LEN), thanksFor: lowerUuid().optional(), rojId: lowerUuid().optional(), replyTo: lowerUuid().optional() }),
        ]),
      },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat')],
    },
    async (req, reply) => {
      const { userId } = req.params;
      const publicUrl = (k: string): string | null => (app.storage ? app.storage.publicUrl(k) : null);
      const redis = app.hasDecorator('redis') ? app.redis : undefined;
      const { rojId, replyTo } = req.body;
      const sticker = 'sticker' in req.body ? req.body.sticker : null;
      const voiceId = 'voice' in req.body ? req.body.voice : null;
      const { body, thanksFor } = 'body' in req.body ? req.body : { body: '', thanksFor: undefined };
      if (thanksFor || sticker || voiceId) {
        // no words of the sender's, so only the pace is checked, and for all but a thanks the day's ceiling
        const pace = trust ? await trust.checkAction(req.user!.id, 'message') : null;
        if (pace && !pace.allowed) {
          return reply
            .code(429)
            .header('retry-after', String(pace.retryAfterSec))
            .send({ code: 'TRUST_VELOCITY', message: 'you are messaging too fast. Slow down while your account is new' });
        }
        if (trust && !thanksFor) await takeDailyOrRefuse(redis, 'messages_per_day', req.user!.id, 'too many messages today; try again tomorrow', { prefix: 'dm-chat', log: app.log });
        const voice = voiceId ? await voices.take(req.user!.id, voiceId) : null;
        const msg = await chat.send(req.user!.id, userId, body, publicUrl, { thanksFor, sticker, voice, rojId, replyTo });
        if (trust) await trust.recordAction(req.user!.id, 'message');
        return msg;
      }
      if (trust) {
        // Per-trust-level velocity cap: new accounts are throttled tighter.
        const gate = await trust.checkAction(req.user!.id, 'message');
        if (!gate.allowed) {
          return reply
            .code(429)
            .header('retry-after', String(gate.retryAfterSec))
            .send({ code: 'TRUST_VELOCITY', message: 'you are messaging too fast. Slow down while your account is new' });
        }
        await takeDailyOrRefuse(redis, 'messages_per_day', req.user!.id, 'too many messages today; try again tomorrow', { prefix: 'dm-chat', log: app.log });
        // duplicate/burst spam → auto-mute/suspend before the message lands
        const spam = await trust.assessContent(req.user!.id, body);
        if (spam.enforced) {
          return reply
            .code(403)
            .send({ code: 'AUTO_MODERATED', message: 'your account has been restricted for spam-like activity' });
        }
      }
      let flagId: string | null = null;
      if (aiMod) {
        // Automated moderation after the word list: a high-confidence hit blocks the send, lower ones are flagged.
        const verdict = await aiMod.moderate({ surface: 'chat', text: body, authorId: req.user!.id, contentType: 'dm' });
        if (verdict.blocked) {
          return reply.code(422).send({ code: 'CONTENT_BLOCKED', message: 'this message was blocked by moderation' });
        }
        flagId = verdict.flagId;
      }
      const msg = await chat.send(req.user!.id, userId, body, publicUrl, { rojId, replyTo });
      // a flagged message that was sent is the one its case shows, when a moderator must read it
      if (aiMod && flagId) {
        await aiMod.attachMessage(flagId, msg.id, userId).catch((err: unknown) => req.log.warn({ err }, 'a flag could not be pointed at its message'));
      }
      if (trust) await trust.recordAction(req.user!.id, 'message');
      return msg;
    },
  );

  /**
   * Puts the caller's reaction on a message in this chat, swaps it, or takes it off with null (chat/reactions.ts). A new one
   * counts toward a day's ceiling as a like does, kept apart from likes.
   */
  app.put(
    '/chat/:userId/messages/:messageId/reaction',
    {
      schema: { params: messageParams, body: newMessageReaction },
      config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat')],
    },
    async (req) => {
      const { userId, messageId } = req.params;
      const publicUrl = (k: string): string | null => (app.storage ? app.storage.publicUrl(k) : null);
      const spot = await chat.reactionSpot(req.user!.id, userId, messageId);
      return reactToMessage(app.db, faces, req.user!.id, spot, req.body, publicUrl, () => takeReaction(app, req.user!.id));
    },
  );

  app.get(
    '/chat/:userId/messages/:messageId/reactions',
    {
      schema: { params: messageParams },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireSwitchOn('chat')],
    },
    async (req) => ({ people: await chat.reactors(req.user!.id, req.params.userId, req.params.messageId, (k) => (app.storage ? app.storage.publicUrl(k) : null)) }),
  );

  /** Unsends one of the caller's own text messages (ChatService.unsend); allowed under any restriction, since it only takes words back. */
  app.delete(
    '/chat/:userId/messages/:messageId',
    { schema: { params: messageParams }, config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } }, preHandler: requireAccount },
    async (req) => {
      const { userId, messageId } = req.params;
      await chat.unsend(req.user!.id, userId, messageId);
      return { ok: true };
    },
  );

  if (trust) {
    /** Current trust level + per-action caps (transparency for the client). */
    app.get('/me/trust', { config: { skipValidation: true }, preHandler: requireAccount }, async (req) => {
      const level = await trust.getLevel(req.user!.id);
      return { level, caps: trust.capsFor(level) };
    });
  }

  /** Mark their messages read (fires a read receipt). */
  app.post(
    '/chat/:userId/read',
    { schema: { params: userParam }, config: { skipValidation: true }, preHandler: requireAccount },
    async (req) => ({ read: await chat.markRead(req.user!.id, req.params.userId) }),
  );

  /**
   * Typing indicator, for when the live connection is down (chat/typing.ts takes it there). Rate limited, because
   * otherwise it is a free way to spam events at another user.
   */
  app.post(
    DM_TYPING_ROUTE,
    {
      schema: { params: userParam },
      config: {
        skipValidation: true,
        rateLimit: TYPING_RATE_LIMIT,
      },
      preHandler: requireAccount,
    },
    async (req) => {
      await chat.typing(req.user!.id, req.params.userId);
      return { ok: true };
    },
  );
}

/**
 * `GET /chat/unread`: what the badges show, direct and group, without the conversation list. Only conversations with
 * something unread are listed, a group's count stopping at GROUP_UNREAD_CAP (shared/src/chat-unread.ts).
 */
export function registerChatUnreadRoute(app: FastifyInstance, chat: ChatService, groupChat: GroupChatService): void {
  app.get('/chat/unread', { preHandler: requireAccount }, async (req): Promise<ChatUnread> => {
    // nothing to read while a parent has messages switched off, so no badge either
    if (!(await parentalAllows(app.db, req.user!.id, 'chat'))) return { direct: [], groups: [] };
    const [direct, groups] = await Promise.all([chat.unread(req.user!.id), groupChat.unread(req.user!.id)]);
    return { direct, groups: groups.filter((g) => g.unread > 0) };
  });
}
