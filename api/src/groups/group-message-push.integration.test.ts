/** Pushes for messages, in groups and direct chats, against real Postgres. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { addFriendsToGroup } from '../test/groups.js';
import { befriend, block } from '../test/social.js';
import { makeLearner, removeLearners, type TestLearner } from '../test/progress.js';
import { MessagePushes, MESSAGE_PUSH_GAP_MS, pushExcerpt } from '../chat/message-push.js';
import { ChatService } from '../chat/service.js';
import { FriendService } from '../friends/service.js';
import { NotificationPrefsService } from '../notifications/prefs-service.js';
import { pushText } from '../push/texts.js';
import type { Notification } from '../push/service.js';
import { GroupChatService } from './chat-service.js';
import { GroupService } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

/** The room a message is published to, which these tests do not watch. */
const hub = { publish: async () => undefined, invite: async () => undefined };

describe.skipIf(!DATABASE_URL)('pushes for messages (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const suffix = Date.now().toString(36);
  let app: FastifyInstance;
  let pool: pg.Pool;
  let groups: GroupService;
  let groupChat: GroupChatService;
  let chat: ChatService;
  let owner: TestLearner, friend: TestLearner, muted: TestLearner, blocker: TestLearner;
  let gid = '';
  let sent: Array<{ userId: string; notification: Notification }> = [];
  /** the throttle's memory, as Redis would keep it, with a clock the tests move */
  let marks = new Map<string, number>();
  let now = 0;

  const pushes = (): MessagePushes =>
    new MessagePushes(pool, {
      send: async (list) => {
        sent.push(...list);
      },
      firstIn: async (key, ms) => {
        const until = marks.get(key);
        if (until !== undefined && until > now) return false;
        marks.set(key, now + ms);
        return true;
      },
    });
  const to = (userId: string) => sent.filter((p) => p.userId === userId);
  /** Lets the pushes sent after a message (not awaited by the send) arrive. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await makeLearner(pool, `mp_owner_${suffix}`);
    friend = await makeLearner(pool, `mp_friend_${suffix}`);
    muted = await makeLearner(pool, `mp_muted_${suffix}`);
    blocker = await makeLearner(pool, `mp_blocker_${suffix}`);
    await pool.query(`UPDATE users SET display_name = 'Rojda' WHERE id = $1`, [owner.id]);
    groups = new GroupService(pool);
    gid = (await groups.create(owner.id, { name: `Koma ${suffix}` })).id;
    await addFriendsToGroup(pool, gid, owner.id, friend.id, muted.id, blocker.id);
    const messagePushes = pushes();
    groupChat = new GroupChatService(pool, groups, hub, undefined, messagePushes);
    chat = new ChatService(pool, new FriendService(pool), { notifyUser: async () => undefined }, undefined, undefined, messagePushes);
  });

  beforeEach(async () => {
    sent = [];
    marks = new Map();
    now = 0;
    await pool.query(`UPDATE group_members SET notify_muted_until = NULL WHERE group_id = $1`, [gid]);
    await pool.query(`DELETE FROM blocks WHERE blocker_id = $1`, [blocker.id]);
  });

  afterAll(async () => {
    await removeLearners(pool, `mp_%_${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('pushes a group message to each member but its writer, named and worded as the chat shows it', async () => {
    await groupChat.send(owner.id, gid, 'Silav hevalno!');
    await settle();
    expect(to(owner.id)).toHaveLength(0);
    expect(sent.map((p) => p.userId).sort()).toEqual([friend.id, muted.id, blocker.id].sort());
    expect(to(friend.id)[0]!.notification).toEqual({
      category: 'messages',
      title: `Koma ${suffix}`,
      body: 'Rojda: Silav hevalno!',
      data: { kind: 'group_message', groupId: gid, groupName: `Koma ${suffix}`, fromUserId: owner.id, fromName: 'Rojda', what: 'text' },
    });
  });

  it('says that a sticker came, in a group and in a chat', async () => {
    await groupChat.send(owner.id, gid, '', undefined, { sticker: 'logo' });
    await befriend(pool, owner.id, friend.id);
    await chat.send(owner.id, friend.id, '', undefined, { sticker: 'logo' });
    await settle();
    expect(to(friend.id).map((p) => p.notification.body)).toEqual(['Rojda sent a sticker', 'Sent you a sticker']);
  });

  it('says that a post came instead of its link, and only the words of an answer to one', async () => {
    const link = 'https://hevalo.app/app/library/0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10';
    await groupChat.send(owner.id, gid, `Kîjan peyv?\n${link}`);
    await befriend(pool, owner.id, friend.id);
    await chat.send(owner.id, friend.id, `${link}\nEv pir xweş e!`);
    await settle();
    expect(to(friend.id).map((p) => p.notification.body)).toEqual(['Rojda shared a post', 'Ev pir xweş e!']);
    expect(to(friend.id)[0]!.notification.data).toMatchObject({ kind: 'group_message', what: 'post' });
  });

  it('leaves out a member who muted the group, and one with a block between them and the writer', async () => {
    await groupChat.muteNotifications(muted.id, gid, '8h');
    await block(pool, blocker.id, owner.id);
    await groupChat.send(owner.id, gid, 'Kî li vir e?');
    await settle();
    expect(sent.map((p) => p.userId)).toEqual([friend.id]);
  });

  it('buzzes a busy chat once a minute, each member and each chat on its own', async () => {
    await groupChat.send(owner.id, gid, 'yek');
    await groupChat.send(owner.id, gid, 'du');
    await settle();
    expect(to(friend.id)).toHaveLength(1);
    // the writer is told of the answer, as the chat they answer in has not buzzed them
    await groupChat.send(friend.id, gid, 'erê');
    await settle();
    expect(to(owner.id)).toHaveLength(1);
    now += MESSAGE_PUSH_GAP_MS + 1;
    await groupChat.send(owner.id, gid, 'sê');
    await settle();
    expect(to(friend.id)).toHaveLength(2);
  });

  it('pushes a direct message to its reader only, and nothing when a block dropped it', async () => {
    await befriend(pool, owner.id, friend.id);
    await chat.send(owner.id, friend.id, 'Tu çawa yî?');
    await settle();
    expect(sent).toEqual([
      {
        userId: friend.id,
        notification: {
          category: 'messages',
          title: 'Rojda',
          body: 'Tu çawa yî?',
          data: { kind: 'dm', fromUserId: owner.id, fromName: 'Rojda', username: owner.username, what: 'text' },
        },
      },
    ]);
    sent = [];
    await block(pool, blocker.id, owner.id);
    await chat.send(owner.id, blocker.id, 'Silav');
    await settle();
    expect(sent).toHaveLength(0);
  });

  it('words a gift or a game in the reader’s language, and never a person’s own words', async () => {
    const gift = (await pushesFor(() => pushes().group(gid, owner.id, { kind: 'gift', body: null })))[0]!;
    expect(gift.notification.body).toBe('Rojda sent a gift 🎁');
    expect(pushText(gift.notification, { userId: friend.id, locale: 'en' })).toEqual({ title: gift.notification.title, body: gift.notification.body });
    expect(pushText(gift.notification, { userId: friend.id, locale: 'ku' })!.body).toBe('Rojda diyariyek şand 🎁');
    const game = (await pushesFor(() => pushes().direct(owner.id, friend.id, { kind: 'game', body: null, game: { game: 'quiz' } })))[0]!;
    expect(pushText(game.notification, { userId: friend.id, locale: 'de' })).toEqual({ title: 'Rojda', body: 'Şeva Pirsan. Bist du dabei? 🎮' });
    const text = (await pushesFor(() => pushes().direct(owner.id, friend.id, { kind: 'text', body: 'Spas!' })))[0]!;
    expect(pushText(text.notification, { userId: friend.id, locale: 'de' })).toBeNull();
  });

  it('quiets a group for a while or until turned back on, for members only, over its route', async () => {
    const res = await app.inject({ method: 'POST', url: '/auth/register', payload: registration('a'), remoteAddress: '10.86.1.1' });
    await activate(app, pool, res);
    const outsider = await app.inject({ method: 'POST', url: '/auth/register', payload: registration('b'), remoteAddress: '10.86.2.1' });
    await activate(app, pool, outsider);
    const { user, tokens } = res.json() as { user: { id: string }; tokens: { accessToken: string } };
    await addFriendsToGroup(pool, gid, owner.id, user.id);
    const put = (token: string, mutedFor: unknown) =>
      app.inject({ method: 'PUT', url: `/groups/${gid}/notifications`, headers: { authorization: `Bearer ${token}` }, payload: { mutedFor } });

    const hour = await put(tokens.accessToken, '1h');
    expect(hour.statusCode).toBe(200);
    const until = Date.parse(hour.json().mutedUntil as string);
    expect(hour.json().muted).toBe(true);
    expect(until - Date.now()).toBeGreaterThan(59 * 60_000);
    expect(until - Date.now()).toBeLessThan(61 * 60_000);
    expect((await put(tokens.accessToken, 'always')).json()).toEqual({ muted: true, mutedUntil: null });
    const detail = await app.inject({ method: 'GET', url: `/groups/${gid}`, headers: { authorization: `Bearer ${tokens.accessToken}` } });
    expect(detail.json().notifications).toEqual({ muted: true, mutedUntil: null });
    const mine = await app.inject({ method: 'GET', url: '/me/groups', headers: { authorization: `Bearer ${tokens.accessToken}` } });
    expect((mine.json().groups as Array<{ id: string; notificationsMuted: boolean }>).find((g) => g.id === gid)?.notificationsMuted).toBe(true);
    expect((await put(tokens.accessToken, null)).json()).toEqual({ muted: false, mutedUntil: null });
    expect((await put(tokens.accessToken, 'forever')).statusCode).toBe(400);

    const stranger = (outsider.json() as { tokens: { accessToken: string } }).tokens.accessToken;
    expect((await put(stranger, '1h')).json().code).toBe('NOT_A_MEMBER');
    await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [[user.id, (outsider.json() as { user: { id: string } }).user.id]]);
  });

  it('keeps messages to a setting of their own, which follows people’s news until chosen', async () => {
    const prefs = new NotificationPrefsService(pool);
    await prefs.update(friend.id, { friends: false });
    expect((await prefs.get(friend.id)).messages).toBe(false);
    expect(await prefs.allows(friend.id, 'messages')).toBe(false);
    await prefs.update(friend.id, { messages: true });
    expect(await prefs.get(friend.id)).toMatchObject({ friends: false, messages: true });
    expect(await prefs.allows(friend.id, 'messages')).toBe(true);
  });

  it('cuts a long message on a word, with an ellipsis', () => {
    const long = `${'gelek '.repeat(40)}dirêj`;
    const cut = pushExcerpt(long);
    expect(cut.length).toBeLessThanOrEqual(140);
    expect(cut.endsWith('gelek…')).toBe(true);
    expect(pushExcerpt('  kurt\n\nû  zelal ')).toBe('kurt û zelal');
  });

  /** The pushes one call sends, on its own and past any earlier buzz of the same chat. */
  async function pushesFor(call: () => Promise<void>): Promise<Array<{ userId: string; notification: Notification }>> {
    sent = [];
    now += MESSAGE_PUSH_GAP_MS + 1;
    await call();
    return sent;
  }

  function registration(tag: string) {
    return {
      email: `mp_route_${tag}_${suffix}@it.kurda.app`,
      username: `mp_r${tag}_${suffix}`.slice(0, 30),
      password: 'a-strong-password1',
      acceptTerms: true,
      birthYear: 1990,
      birthMonth: 6,
    };
  }
});
