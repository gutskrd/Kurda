/**
 * Answering a message, and reacting to one with one's own face, in direct chats and groups, end to end against real Postgres
 * with an in-memory bucket: who sees a quote and a face, live and on the next read, and what a block, a clear, taking a
 * message back, a held picture, ages, reports and the clean-up do with them.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { closedQuote, QUOTE_MAX, type MessageReactionPut, type MessageReactor, type NewMessageReaction } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import type { GroupMessage } from '../groups/chat-service.js';
import { exportMessages } from '../gdpr/messages-export.js';
import { deleteEndedRoj } from '../roj/cleanup.js';
import { seatInGroup } from '../test/groups.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import type { DmMessage } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const url = (key: string): string => `https://cdn.test/${key}`;

describe.skipIf(!DATABASE_URL)('answers and faces in chats (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'an', 211);
  const { call, picture, storage } = kit;
  let a: RojPersonRef;
  let b: RojPersonRef;
  let c: RojPersonRef;
  let teen: RojPersonRef;
  let gid = '';
  /** every live event since the last test began: one person's, or a room's with who it is not or only for */
  let heard: Array<{ to: string; event: Record<string, unknown> }> = [];

  const text = async (from: RojPersonRef, to: RojPersonRef, body: object): Promise<DmMessage> => {
    const res = await call(from, 'POST', `/chat/${to.id}/messages`, body);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as DmMessage;
  };
  const post = async (from: RojPersonRef, body: object): Promise<GroupMessage> => {
    const res = await call(from, 'POST', `/groups/${gid}/chat`, body);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as GroupMessage;
  };
  const chatOf = async (reader: RojPersonRef, other: RojPersonRef): Promise<DmMessage[]> => (await call(reader, 'GET', `/chat/${other.id}/messages`)).json().messages;
  const groupOf = async (reader: RojPersonRef): Promise<GroupMessage[]> => (await call(reader, 'GET', `/groups/${gid}/chat`)).json().messages;
  const inChat = (who: RojPersonRef, other: RojPersonRef, id: string, body: NewMessageReaction) => call(who, 'PUT', `/chat/${other.id}/messages/${id}/reaction`, body);
  const inGroup = async (who: RojPersonRef, id: string, body: NewMessageReaction): Promise<MessageReactionPut> => {
    const res = await call(who, 'PUT', `/groups/${gid}/chat/${id}/reaction`, body);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as MessageReactionPut;
  };
  const events = (type: string) => heard.filter((h) => h.event.type === type);

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', storage as never);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [a, b, c, teen] = await Promise.all([kit.person('a'), kit.person('b'), kit.person('c'), kit.person('t', { years: 14 })]);
    await befriend(pool, a.id, b.id);
    await befriend(pool, a.id, teen.id);
    gid = (await call(a, 'POST', '/groups', { name: `Bersiv ${kit.suffix}` })).json().id as string;
    for (const m of [b, c, teen]) await seatInGroup(pool, gid, m.id);
    const { realtime } = app as unknown as { realtime: { notifyUser: (id: string, e: object) => Promise<void>; publish: (room: string, e: object) => Promise<void> } };
    realtime.notifyUser = async (to, event) => void heard.push({ to, event: event as Record<string, unknown> });
    realtime.publish = async (to, event) => void heard.push({ to, event: event as Record<string, unknown> });
  });
  beforeEach(() => void (heard = []));
  afterAll(async () => {
    await pool.query(`DELETE FROM groups WHERE id = $1`, [gid]);
    await kit.clean();
    await pool.end();
    await app.close();
  });

  describe('answers', () => {
    it('carries the answered message in the answer, live and on the next read, for both', async () => {
      const first = await text(a, b, { body: 'Em sibê kengî hev dibînin?' });
      heard = [];
      const answer = await text(b, a, { body: 'Seet çar', replyTo: first.id });
      const quote = { id: first.id, open: true, senderId: a.id, username: a.username, displayName: null, kind: 'text', body: 'Em sibê kengî hev dibînin?', sticker: null };
      expect(answer.replyTo).toEqual(quote);
      expect(events('dm')).toMatchObject([{ to: a.id, event: { message: { id: answer.id, replyTo: quote } } }]);
      for (const [reader, other] of [[a, b], [b, a]] as const) {
        const seen = await chatOf(reader, other);
        expect(seen.find((m) => m.id === answer.id)!.replyTo).toEqual(quote);
        expect(seen.find((m) => m.id === first.id)!.replyTo).toBeNull();
      }
    });

    it('answers a sticker, and with one; a long message is quoted by its first words', async () => {
      const sticker = await text(a, b, { sticker: 'goose' });
      const back = await text(b, a, { sticker: 'three', replyTo: sticker.id });
      expect(back.replyTo).toMatchObject({ kind: 'sticker', sticker: 'goose', body: null });
      const long = await text(a, b, { body: 'Peyv '.repeat(200) });
      expect((await text(b, a, { body: 'Dirêj e', replyTo: long.id })).replyTo!.body).toHaveLength(QUOTE_MAX);
    });

    it('sends the words alone when the id is of another chat', async () => {
      const elsewhere = await text(a, teen, { body: 'Tenê ji te re' });
      const answer = await text(b, a, { body: 'Ez çi dibînim?', replyTo: elsewhere.id });
      expect(answer.replyTo).toBeNull();
      expect(JSON.stringify(await chatOf(b, a))).not.toContain('Tenê ji te re');
    });

    it('keeps no words of a message once it is taken back', async () => {
      const first = await text(a, b, { body: 'Ev şaş bû' });
      const answer = await text(b, a, { body: 'Çi bû?', replyTo: first.id });
      expect((await call(a, 'DELETE', `/chat/${b.id}/messages/${first.id}`)).statusCode).toBe(200);
      const seen = await chatOf(b, a);
      expect(seen.find((m) => m.id === answer.id)!.replyTo).toEqual(closedQuote(first.id));
      expect(JSON.stringify(seen)).not.toContain('şaş');
      // somebody still writing their answer sends it all the same
      expect((await text(b, a, { body: 'Dîsa', replyTo: first.id })).replyTo).toEqual(closedQuote(first.id));
    });

    it('keeps a group’s quote from a member across a block and from one who cleared it', async () => {
      await block(pool, c.id, a.id);
      const first = await post(a, { body: 'Gotina Azad' });
      heard = [];
      const answer = await post(b, { body: 'Rast e', replyTo: first.id });
      expect(answer.replyTo).toMatchObject({ open: true, body: 'Gotina Azad', senderId: a.id });
      const told = events('group_msg');
      expect(told).toHaveLength(2);
      expect(told[0]!.event).toMatchObject({ hiddenFrom: [c.id], message: { replyTo: { body: 'Gotina Azad' } } });
      expect(told[1]!.event).toMatchObject({ onlyFor: [c.id], message: { body: 'Rast e', replyTo: closedQuote(first.id) } });
      expect((await groupOf(c)).find((m) => m.id === answer.id)!.replyTo).toEqual(closedQuote(first.id));
      expect((await groupOf(teen)).find((m) => m.id === answer.id)!.replyTo).toMatchObject({ body: 'Gotina Azad' });
      // nor can they answer it themselves
      expect((await post(c, { body: 'Kî?', replyTo: first.id })).replyTo).toBeNull();
      await pool.query(`DELETE FROM blocks WHERE blocker_id = $1`, [c.id]);

      expect((await call(teen, 'POST', `/groups/${gid}/chat/clear`, { for: 'me' })).statusCode).toBe(200);
      const later = await post(b, { body: 'Paşê', replyTo: first.id });
      expect((await groupOf(teen)).find((m) => m.id === later.id)!.replyTo).toEqual(closedQuote(first.id));
      expect((await groupOf(a)).find((m) => m.id === later.id)!.replyTo).toMatchObject({ open: true });
    });
  });

  describe('faces', () => {
    it('shows a friend’s kept face under the message, live and on the next read', async () => {
      const msg = await text(a, b, { body: 'Min waneya xwe qedand' });
      const key = await picture(b);
      heard = [];
      const res = await inChat(b, a, msg.id, { emoji: '😃', pictureKey: key });
      expect(res.statusCode, res.body).toBe(200);
      const put = res.json() as MessageReactionPut;
      const faceId = put.kept!.id;
      const face = { userId: b.id, reaction: '😃', face: url(key), faceId };
      expect(put).toMatchObject({ reaction: '😃', reactionFace: url(key), checking: false, reactions: [{ emoji: '😃', count: 1, mine: true }], faces: [face] });
      const told = { messageId: msg.id, emoji: '😃', was: null, face: url(key), faceId };
      expect(events('dm_reaction').map((e) => e.event)).toMatchObject([told, told]);
      expect((await chatOf(a, b)).find((m) => m.id === msg.id)).toMatchObject({ reactions: [{ emoji: '😃', count: 1, mine: false }], faces: [face] });

      // the same tap again tells nobody; the emoji alone does
      heard = [];
      await inChat(b, a, msg.id, { emoji: '😃' });
      expect(heard).toEqual([]);
      expect((await inChat(b, a, msg.id, { emoji: '😃', plain: true })).json()).toMatchObject({ reactionFace: null, faces: [] });
      expect(events('dm_reaction')).toHaveLength(2);
      const people = (await call(a, 'GET', `/chat/${b.id}/messages/${msg.id}/reactions`)).json().people as MessageReactor[];
      expect(people).toMatchObject([{ user: { id: b.id, username: b.username }, reacted: { reaction: '😃', face: null } }]);
    });

    it('takes an emoji without a face, and no picture for it', async () => {
      const msg = await text(a, b, { body: 'Spas' });
      expect((await inChat(b, a, msg.id, { emoji: '❤️' })).json()).toMatchObject({ reaction: '❤️', reactionFace: null, faces: [] });
      expect((await inChat(b, a, msg.id, { emoji: '❤️', pictureKey: await picture(b) })).statusCode).toBe(422);
      expect((await inChat(b, a, msg.id, { emoji: 'now' })).statusCode).toBe(422);
      const { reactions } = await exportMessages(pool, b.id);
      expect(reactions.messages[0]).toMatchObject({ message: msg.id, withHandle: a.username, group: null, reaction: '❤️' });
    });

    it('tells nobody else of a face taken on the spot while it is checked', async () => {
      const msg = await text(a, b, { body: 'Binêre' });
      heard = [];
      const put = (await inChat(b, a, msg.id, { emoji: 'now', pictureKey: await picture(b, 'held') })).json() as MessageReactionPut;
      expect(put).toMatchObject({ reaction: 'now', checking: true, reactions: [{ emoji: 'now', count: 1, mine: true }], faces: [] });
      expect(events('dm_reaction').find((e) => e.to === a.id)!.event).toMatchObject({ emoji: null, face: null });
      expect(events('dm_reaction').find((e) => e.to === b.id)!.event).toMatchObject({ emoji: 'now' });
      expect((await chatOf(a, b)).find((m) => m.id === msg.id)).toMatchObject({ reactions: [], faces: [] });
      expect((await call(a, 'GET', `/chat/${b.id}/messages/${msg.id}/reactions`)).json()).toEqual({ people: [] });
    });

    it('in a group shows a face between adults and to friends, and to the others the emoji', async () => {
      const msg = await post(c, { body: 'Kî tê?' });
      heard = [];
      const key = await picture(b);
      const { faces } = await inGroup(b, msg.id, { emoji: '😍', pictureKey: key });
      const face = { userId: b.id, reaction: '😍', face: url(key), faceId: faces[0]!.faceId };
      expect((await groupOf(c)).find((m) => m.id === msg.id)).toMatchObject({ faces: [face] });
      expect((await groupOf(teen)).find((m) => m.id === msg.id)).toMatchObject({ reactions: [{ emoji: '😍', count: 1 }], faces: [] });
      const [all, less] = events('group_reaction').map((e) => e.event);
      expect(all).toMatchObject({ emoji: '😍', face: url(key), hiddenFrom: [teen.id] });
      expect(less).toMatchObject({ emoji: '😍', face: null, faceId: null, onlyFor: [teen.id] });

      // the teenager's own is for their friend alone
      const theirs = await inGroup(teen, msg.id, { emoji: '😲', pictureKey: await picture(teen) });
      expect((await groupOf(a)).find((m) => m.id === msg.id)!.faces!.map((f) => f.userId)).toContain(teen.id);
      expect((await groupOf(c)).find((m) => m.id === msg.id)!.faces!.map((f) => f.userId)).toEqual([b.id]);
      const report = (who: RojPersonRef, id: string) => call(who, 'POST', '/reports', { targetType: 'roj_face', targetId: id, category: 'harassment' });
      const teenFace = theirs.faces.find((f) => f.userId === teen.id)!.faceId!;
      expect((await report(c, teenFace)).statusCode).toBe(404);
      expect((await report(a, teenFace)).statusCode).toBeLessThan(300);
    });

    it('counts one taken on the spot only for those who see it, and lets it go with its message', async () => {
      const msg = await post(a, { body: 'Wêneyek' });
      const { faces } = await inGroup(b, msg.id, { emoji: 'now', pictureKey: await picture(b) });
      expect((await groupOf(c)).find((m) => m.id === msg.id)!.reactions).toEqual([{ emoji: 'now', count: 1, mine: false }]);
      expect((await groupOf(teen)).find((m) => m.id === msg.id)!.reactions).toEqual([]);
      const faceId = faces[0]!.faceId!;
      const kept = async () => (await pool.query(`SELECT 1 FROM roj_faces WHERE id = $1`, [faceId])).rowCount;
      await pool.query(`UPDATE roj_faces SET updated_at = now() - interval '2 hours' WHERE id = $1`, [faceId]);
      await deleteEndedRoj(pool, storage);
      expect(await kept()).toBe(1);
      await call(a, 'POST', `/groups/${gid}/chat/clear`, { for: 'everyone' });
      await deleteEndedRoj(pool, storage);
      expect(await kept()).toBe(0);
    });
  });
});
