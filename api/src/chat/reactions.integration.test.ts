/** Reactions on messages and unsending them, in direct chats and groups, against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ChatService } from './service.js';
import { FriendService } from '../friends/service.js';
import { GroupService } from '../groups/service.js';
import { GroupChatService } from '../groups/chat-service.js';
import { addFriendsToGroup } from '../test/groups.js';
import { activate } from '../test/activate.js';
import type { MessageMark } from '@kurda/shared';
import { RojFaces } from '../roj/faces.js';
import { reactToMessage, type MessageSpot } from './reactions.js';

const DATABASE_URL = process.env.DATABASE_URL;

class FakeNotifier {
  events: Array<{ uid: string; ev: Record<string, unknown> }> = [];
  async notifyUser(uid: string, ev: Record<string, unknown>): Promise<void> {
    this.events.push({ uid, ev });
  }
  of(type: string): Array<{ uid: string; ev: Record<string, unknown> }> {
    return this.events.filter((e) => e.ev.type === type);
  }
}

class FakeHub {
  published: Array<{ room: string; ev: Record<string, unknown> }> = [];
  async publish(room: string, ev: Record<string, unknown>): Promise<void> {
    this.published.push({ room, ev });
  }
  async invite(): Promise<void> {}
  of(type: string): Array<Record<string, unknown>> {
    return this.published.filter((p) => p.ev.type === type).map((p) => p.ev);
  }
}

describe.skipIf(!DATABASE_URL)('message reactions and unsending (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let friends: FriendService;
  let chat: ChatService;
  let groupChat: GroupChatService;
  const notifier = new FakeNotifier();
  const hub = new FakeHub();
  const suffix = Date.now().toString(36);
  type Tag = 'a' | 'b' | 'c' | 'd';
  const who = {} as Record<Tag, { id: string; token: string }>;
  let gid = '';

  const register = async (tag: string, ip: string): Promise<{ id: string; token: string }> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `rx_${tag}_${suffix}@it.kurda.app`,
        username: `rx_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    return { id: res.json().user.id as string, token: res.json().tokens.accessToken as string };
  };
  const makeFriends = async (a: string, b: string): Promise<void> => {
    await friends.follow(a, b);
    await friends.follow(b, a);
  };
  const faces = () => new RojFaces(pool, { pictures: { ownerLinks: async () => new Map() }, storage: () => null });
  const put = async (user: string, spot: MessageSpot, emoji: MessageMark | null) => {
    const { reactions } = await reactToMessage(pool, faces(), user, spot, { emoji }, () => null);
    return { reactions };
  };
  const inChat = async (user: string, other: string, id: string, emoji: MessageMark | null) => put(user, await chat.reactionSpot(user, other, id), emoji);
  const inGroup = async (user: string, group: string, id: string, emoji: MessageMark | null) => put(user, await groupChat.reactionSpot(user, group, id), emoji);
  const as = (tag: Tag) => ({ authorization: `Bearer ${who[tag].token}` });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    friends = new FriendService(pool);
    chat = new ChatService(pool, friends, notifier);
    const groups = new GroupService(pool);
    groupChat = new GroupChatService(pool, groups, hub);
    who.a = await register('a', '10.91.1.1');
    who.b = await register('b', '10.91.2.1');
    who.c = await register('c', '10.91.3.1');
    who.d = await register('d', '10.91.4.1');
    await makeFriends(who.a.id, who.b.id);
    gid = (await groups.create(who.a.id, { name: `Reactions ${suffix}` })).id;
    await addFriendsToGroup(pool, gid, who.a.id, who.b.id, who.c.id);
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  describe('direct messages', () => {
    it('puts a reaction on, swaps it, takes it off, and tells both sides', async () => {
      const msg = await chat.send(who.a.id, who.b.id, 'Roj baş!');
      notifier.events = [];
      expect(await inChat(who.b.id, who.a.id, msg.id, '❤️')).toEqual({ reactions: [{ emoji: '❤️', count: 1, mine: true }] });
      const heard = notifier.of('dm_reaction');
      expect(heard.map((e) => e.uid).sort()).toEqual([who.a.id, who.b.id].sort());
      expect(heard[0]!.ev).toMatchObject({ from: who.b.id, to: who.a.id, messageId: msg.id, emoji: '❤️', was: null });

      // the writer sees it as somebody else’s, and adds their own
      expect((await inChat(who.a.id, who.b.id, msg.id, '❤️')).reactions).toEqual([{ emoji: '❤️', count: 2, mine: true }]);
      expect((await inChat(who.b.id, who.a.id, msg.id, '😂')).reactions).toEqual([
        { emoji: '😂', count: 1, mine: true },
        { emoji: '❤️', count: 1, mine: false },
      ]);
      expect(notifier.of('dm_reaction').at(-1)!.ev).toMatchObject({ emoji: '😂', was: '❤️' });

      // the same reaction again changes nothing and tells nobody
      notifier.events = [];
      await inChat(who.b.id, who.a.id, msg.id, '😂');
      expect(notifier.of('dm_reaction')).toHaveLength(0);

      await inChat(who.b.id, who.a.id, msg.id, null);
      const { messages: history } = await chat.history(who.a.id, who.b.id);
      expect(history.find((m) => m.id === msg.id)!.reactions).toEqual([{ emoji: '❤️', count: 1, mine: true }]);
    });

    it('refuses a stranger and a message from another chat', async () => {
      const msg = await chat.send(who.a.id, who.b.id, 'Tenê ji te re');
      await expect(inChat(who.d.id, who.a.id, msg.id, '👍')).rejects.toMatchObject({ code: 'NOT_FRIENDS' });
      // a friend of the writer still cannot reach a message in somebody else’s chat
      await expect(inChat(who.c.id, who.a.id, msg.id, '👍')).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
    });

    it('unsends the writer’s own message: its words and reactions go, both sides hear, and the counts skip it', async () => {
      const kept = await chat.send(who.a.id, who.b.id, 'Ev dimîne');
      const msg = await chat.send(who.a.id, who.b.id, 'Ev şaş bû');
      await inChat(who.b.id, who.a.id, msg.id, '😲');
      const unreadBefore = (await chat.unread(who.b.id)).find((u) => u.userId === who.a.id)!.unread;

      // only its writer can take it back
      await expect(chat.unsend(who.b.id, who.a.id, msg.id)).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
      notifier.events = [];
      await chat.unsend(who.a.id, who.b.id, msg.id);
      expect(notifier.of('dm_unsent').map((e) => e.uid).sort()).toEqual([who.a.id, who.b.id].sort());
      expect(notifier.of('dm_unsent')[0]!.ev).toMatchObject({ from: who.a.id, to: who.b.id, messageId: msg.id });

      const seen = (await chat.history(who.b.id, who.a.id)).messages.find((m) => m.id === msg.id)!;
      expect(seen).toMatchObject({ body: '', unsent: true, deleted: true, reactions: [] });
      expect(JSON.stringify(seen)).not.toContain('şaş');
      expect((await pool.query('SELECT count(*)::int AS n FROM dm_message_reactions WHERE message_id = $1', [msg.id])).rows[0].n).toBe(0);
      expect((await chat.unread(who.b.id)).find((u) => u.userId === who.a.id)!.unread).toBe(unreadBefore - 1);
      const convo = (await chat.conversations(who.b.id)).find((c) => c.userId === who.a.id)!;
      expect(convo.lastMessage).toBe(kept.body);

      // a second tap is harmless and tells nobody again; an unsent message takes no reaction
      notifier.events = [];
      await chat.unsend(who.a.id, who.b.id, msg.id);
      expect(notifier.of('dm_unsent')).toHaveLength(0);
      await expect(inChat(who.b.id, who.a.id, msg.id, '👍')).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
    });

    it('treats a block as the message being gone', async () => {
      const msg = await chat.send(who.a.id, who.c.id, 'Silav');
      await friends.block(who.c.id, who.a.id);
      await expect(inChat(who.a.id, who.c.id, msg.id, '❤️')).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
      await friends.unblock(who.c.id, who.a.id);
      await makeFriends(who.a.id, who.c.id);
    });

    it('answers over HTTP, refusing an emoji outside the set', async () => {
      const msg = await chat.send(who.a.id, who.b.id, 'Bi HTTP');
      const url = `/chat/${who.a.id}/messages/${msg.id}/reaction`;
      const odd = await app.inject({ method: 'PUT', url, headers: as('b'), payload: { emoji: '🍎' } });
      expect(odd.statusCode).toBe(400);
      const ok = await app.inject({ method: 'PUT', url, headers: as('b'), payload: { emoji: '🙏' } });
      expect(ok.statusCode, ok.body).toBe(200);
      expect(ok.json()).toEqual({ reaction: '🙏', reactionFace: null, checking: false, kept: null, reactions: [{ emoji: '🙏', count: 1, mine: true }], faces: [] });
      const off = await app.inject({ method: 'PUT', url, headers: as('b'), payload: { emoji: null } });
      expect(off.json()).toMatchObject({ reaction: null, reactions: [], faces: [] });

      const unsend = await app.inject({ method: 'DELETE', url: `/chat/${who.b.id}/messages/${msg.id}`, headers: as('a') });
      expect(unsend.statusCode).toBe(200);
      const page = await app.inject({ method: 'GET', url: `/chat/${who.a.id}/messages`, headers: as('b') });
      expect((page.json().messages as Array<{ id: string; unsent?: boolean }>).find((m) => m.id === msg.id)!.unsent).toBe(true);
    });
  });

  describe('groups', () => {
    it('puts reactions on and tells the room, hidden from anyone across a block', async () => {
      const msg = await groupChat.send(who.a.id, gid, 'Silav hevalno');
      hub.published = [];
      expect((await inGroup(who.b.id, gid, msg.id, '👍')).reactions).toEqual([{ emoji: '👍', count: 1, mine: true }]);
      expect((await inGroup(who.c.id, gid, msg.id, '👍')).reactions).toEqual([{ emoji: '👍', count: 2, mine: true }]);
      expect(hub.of('group_reaction')[0]).toMatchObject({ groupId: gid, messageId: msg.id, userId: who.b.id, emoji: '👍', was: null });

      await friends.block(who.b.id, who.c.id);
      hub.published = [];
      await inGroup(who.c.id, gid, msg.id, '😂');
      expect(hub.of('group_reaction')[0]!.hiddenFrom).toEqual([who.b.id]);
      // each reader counts only who they can see
      const forB = (await groupChat.history(who.b.id, gid)).messages.find((m) => m.id === msg.id)!;
      expect(forB.reactions).toEqual([{ emoji: '👍', count: 1, mine: true }]);
      const forA = (await groupChat.history(who.a.id, gid)).messages.find((m) => m.id === msg.id)!;
      expect(forA.reactions).toEqual([
        { emoji: '👍', count: 1, mine: false },
        { emoji: '😂', count: 1, mine: false },
      ]);
      await friends.unblock(who.b.id, who.c.id);
    });

    it('refuses an outsider and a message the reader cannot see', async () => {
      const msg = await groupChat.send(who.a.id, gid, 'Ji bo endaman');
      await expect(inGroup(who.d.id, gid, msg.id, '❤️')).rejects.toMatchObject({ code: 'NOT_A_MEMBER' });
      await friends.block(who.b.id, who.a.id);
      await expect(inGroup(who.b.id, gid, msg.id, '❤️')).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
      await friends.unblock(who.b.id, who.a.id);
    });

    it('marks an author’s own deletion as unsent, a moderator’s as removed, and drops their reactions', async () => {
      const own = await groupChat.send(who.b.id, gid, 'Min şaş nivîsî');
      const other = await groupChat.send(who.b.id, gid, 'Tiştekî xirab');
      await inGroup(who.a.id, gid, own.id, '❤️');
      hub.published = [];
      await groupChat.deleteMessage(who.b.id, gid, own.id);
      await groupChat.deleteMessage(who.a.id, gid, other.id);
      expect(hub.of('group_msg_deleted')).toEqual([
        { type: 'group_msg_deleted', groupId: gid, id: own.id, unsent: true },
        { type: 'group_msg_deleted', groupId: gid, id: other.id, unsent: false },
      ]);
      const page = (await groupChat.history(who.c.id, gid)).messages;
      expect(page.find((m) => m.id === own.id)).toMatchObject({ body: '', deleted: true, unsent: true, reactions: [] });
      expect(page.find((m) => m.id === other.id)).toMatchObject({ body: '', deleted: true, unsent: false });
      expect((await pool.query('SELECT count(*)::int AS n FROM group_message_reactions WHERE message_id = $1', [own.id])).rows[0].n).toBe(0);
      // the first removal stands
      await groupChat.deleteMessage(who.a.id, gid, own.id);
      expect((await groupChat.history(who.c.id, gid)).messages.find((m) => m.id === own.id)!.unsent).toBe(true);
      await expect(inGroup(who.c.id, gid, own.id, '😢')).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
    });

    it('answers over HTTP', async () => {
      const msg = await groupChat.send(who.a.id, gid, 'Bi HTTP jî');
      const res = await app.inject({ method: 'PUT', url: `/groups/${gid}/chat/${msg.id}/reaction`, headers: as('b'), payload: { emoji: '😲' } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ reaction: '😲', reactions: [{ emoji: '😲', count: 1, mine: true }], faces: [] });
    });
  });
});
