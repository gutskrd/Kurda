import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import type { GroupChatService } from './chat-service.js';
import { MAX_GROUP_MESSAGE_LEN } from './chat-service.js';
import { GROUP_TYPING_ROUTE, TYPING_RATE_LIMIT } from '../chat/typing.js';
import type { TrustService } from '../trust/service.js';
import { takeDailyOrRefuse } from '../limits/limits.js';
import { parentalAllows, requireSwitchOn } from '../parental/supervision.js';
import { reactToMessage } from '../chat/reactions.js';
import { newMessageReaction, takeReaction } from '../chat/routes.js';
import type { RojFaces } from '../roj/faces.js';
import type { ChatVoices } from '../chat/voices.js';
import type { ChatBackgrounds } from '../chat/backgrounds.js';
import { GROUP_NOTIFY_MUTES } from '@kurda/shared';
import { anySticker } from '../stickers/access.js';

const idParam = z.object({ id: lowerUuid() });
const messageParams = z.object({ id: lowerUuid(), messageId: lowerUuid() });

/**
 * Group chat channel and its moderation. A message meets what a direct message does first (trust/service.ts): the
 * hourly cap for the sender's trust level, shared with direct messages, and the duplicate and burst spam check; then
 * the day's MESSAGES_PER_DAY (@kurda/shared), counted apart from direct messages. Without Redis those counts read empty, and only the route's rate limit applies.
 */
export function registerGroupChatRoutes(server: FastifyInstance, chat: GroupChatService, { faces, backgrounds, voices, trust }: { faces: RojFaces; backgrounds: ChatBackgrounds; voices: ChatVoices; trust?: TrustService }): void {
  const app = zodRoutes(server);
  /** Send to the group channel (member-only, blocked if muted). */
  app.post(
    '/groups/:id/chat',
    {
      // `thanksFor`: a one-tap thanks for a gift in this group, stored with a fixed text; `voice`: a recording put in storage first (chat/voices.ts); `replyTo`: the message this answers (GroupChatService.send)
      schema: {
        params: idParam,
        body: z.union([
          z.object({ sticker: anySticker, replyTo: lowerUuid().optional() }),
          z.object({ voice: lowerUuid(), replyTo: lowerUuid().optional() }),
          z.object({ body: z.string().min(1).max(MAX_GROUP_MESSAGE_LEN), thanksFor: lowerUuid().optional(), replyTo: lowerUuid().optional() }),
        ]),
      },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
      // No requireUnrestricted('chat') here: `send` checks it first (`assertCanPost`) with the same 403 MUTED, and a
      // second check would cost a query per message.
      preHandler: [requireAccount, requireBirthMonth],
    },
    async (req, reply) => {
      const userId = req.user!.id;
      const sticker = 'sticker' in req.body ? req.body.sticker : null;
      const voiceId = 'voice' in req.body ? req.body.voice : null;
      const { body, thanksFor } = 'body' in req.body ? req.body : { body: '', thanksFor: undefined };
      if (trust) {
        const gate = await trust.checkAction(userId, 'message');
        if (!gate.allowed) {
          return reply.code(429).header('retry-after', String(gate.retryAfterSec)).send({ code: 'TRUST_VELOCITY', message: 'you are messaging too fast. Slow down while your account is new' });
        }
        const redis = app.hasDecorator('redis') ? app.redis : undefined;
        await takeDailyOrRefuse(redis, 'messages_per_day', userId, 'too many messages today; try again tomorrow', { prefix: 'group-chat', log: app.log });
        // duplicate/burst spam → auto-mute/suspend before the message lands; a thanks, a sticker and a voice message have no words of the sender's to judge
        const spam = thanksFor || sticker || voiceId ? null : await trust.assessContent(userId, body);
        if (spam?.enforced) {
          return reply.code(403).send({ code: 'AUTO_MODERATED', message: 'your account has been restricted for spam-like activity' });
        }
      }
      const voice = voiceId ? await voices.take(userId, voiceId) : null;
      const message = await chat.send(userId, req.params.id, body, (k) => (app.storage ? app.storage.publicUrl(k) : null), { thanksFor, sticker, voice, replyTo: req.body.replyTo });
      if (trust) await trust.recordAction(userId, 'message');
      return message;
    },
  );

  /** Channel history and what the reader has cleared, the first page with the chat's background; membership is checked on every fetch, so removal revokes access at once. */
  app.get(
    '/groups/:id/chat',
    { schema: { params: idParam, querystring: z.object({ before: z.string().datetime().optional() }) }, preHandler: [requireAccount, requireSwitchOn('chat')] },
    async (req) => {
      const { id } = req.params;
      const { before } = req.query;
      const publicUrl = (k: string): string | null => (app.storage ? app.storage.publicUrl(k) : null);
      const { background, voices: voicesOpen, madeStickers, ...page } = await chat.history(req.user!.id, id, before, 30, publicUrl);
      // `voices`: whether the caller may speak here, so the apps show the microphone only where it works; `madeStickers`: the same of stickers people made
      return { ...page, ...(before ? {} : { background: await backgrounds.shown(background, req.user!.id, 'group', publicUrl), voices: voicesOpen, madeStickers }) };
    },
  );

  /**
   * Clears the chat for oneself (any member) or for everyone (owner or admin). Rate limited, because clearing for
   * everyone updates every member's open view.
   */
  app.post(
    '/groups/:id/chat/clear',
    {
      schema: { params: idParam, body: z.object({ for: z.enum(['me', 'everyone']) }) },
      config: { rateLimit: { max: 10, windowMs: 60 * 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => ({
      cleared: await chat.clear(req.user!.id, req.params.id, req.body.for),
    }),
  );

  /** Mark the channel read. */
  app.post(
    '/groups/:id/chat/read',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount },
    async (req) => {
      await chat.markRead(req.user!.id, req.params.id);
      return { ok: true };
    },
  );

  /** Typing indicator, for when the live connection is down (chat/typing.ts), rate limited harder than sending so it cannot flood the room. */
  app.post(
    GROUP_TYPING_ROUTE,
    {
      schema: { params: idParam },
      config: {
        skipValidation: true,
        rateLimit: TYPING_RATE_LIMIT,
      },
      preHandler: requireAccount,
    },
    async (req) => {
      await chat.typing(req.user!.id, req.params.id);
      return { ok: true };
    },
  );

  /** Delete a message (staff any, author own, which unsends it); allowed under any restriction, since it only takes words away. */
  app.delete(
    '/groups/:id/chat/:messageId',
    { schema: { params: messageParams }, preHandler: requireAccount },
    async (req) => {
      const { id, messageId } = req.params;
      await chat.deleteMessage(req.user!.id, id, messageId);
      return { ok: true };
    },
  );

  /** Puts the caller's reaction on a message in the channel, swaps it, or takes it off with null, as in a direct chat (chat/reactions.ts). */
  app.put(
    '/groups/:id/chat/:messageId/reaction',
    {
      schema: { params: messageParams, body: newMessageReaction },
      config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      // `reactionSpot` checks posting's rules itself (`assertCanPost`), as sending does
      preHandler: [requireAccount, requireBirthMonth],
    },
    async (req) => {
      const spot = await chat.reactionSpot(req.user!.id, req.params.id, req.params.messageId);
      const publicUrl = (k: string): string | null => (app.storage ? app.storage.publicUrl(k) : null);
      return reactToMessage(app.db, faces, req.user!.id, spot, req.body, publicUrl, () => takeReaction(app, req.user!.id));
    },
  );

  app.get(
    '/groups/:id/chat/:messageId/reactions',
    {
      schema: { params: messageParams },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireSwitchOn('chat')],
    },
    async (req) => ({ people: await chat.reactors(req.user!.id, req.params.id, req.params.messageId, (k) => (app.storage ? app.storage.publicUrl(k) : null)) }),
  );

  /** Mute / unmute a member (staff only). */
  app.post(
    '/groups/:id/mutes',
    {
      schema: { params: idParam, body: z.object({ userId: lowerUuid(), duration: z.enum(['1h', '24h', 'perm']) }) },
      preHandler: requireAccount,
    },
    async (req) => {
      const { id } = req.params;
      const { userId, duration } = req.body;
      await chat.mute(req.user!.id, id, userId, duration);
      return { ok: true };
    },
  );
  app.delete(
    '/groups/:id/mutes/:userId',
    { schema: { params: z.object({ id: lowerUuid(), userId: lowerUuid() }) }, preHandler: requireAccount },
    async (req) => {
      const { id, userId } = req.params;
      await chat.unmute(req.user!.id, id, userId);
      return { ok: true };
    },
  );

  /** Quiets the group's notifications on the caller's phones for a while or until turned back on; null turns them back on. */
  app.put(
    '/groups/:id/notifications',
    {
      schema: { params: idParam, body: z.object({ mutedFor: z.enum(GROUP_NOTIFY_MUTES).nullable() }) },
      config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => chat.muteNotifications(req.user!.id, req.params.id, req.body.mutedFor),
  );

  /** Unread counts across the caller's groups. */
  app.get('/me/groups/unread', { preHandler: requireAccount }, async (req) => ({
    unread: (await parentalAllows(app.db, req.user!.id, 'chat')) ? await chat.unread(req.user!.id) : [],
  }));
}
