/** Contact details in private chats with someone under 18 in them, direct and in groups, against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ChatService } from './service.js';
import { FriendService } from '../friends/service.js';
import { GroupService } from '../groups/service.js';
import { GroupChatService } from '../groups/chat-service.js';
import { ModerationService } from '../moderation/service.js';
import { ModerationQueueService } from '../moderation/queue-service.js';
import { CONTACT_MODEL } from '../moderation/sources.js';
import { bornYearsAgo } from '../test/age.js';
import { addFriendsToGroup } from '../test/groups.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('contact details in private chats (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let chat: ChatService;
  let groupChat: GroupChatService;
  let groups: GroupService;
  const suffix = Date.now().toString(36);
  const id: Record<string, string> = {};
  const hub = { publish: async () => undefined, invite: async () => undefined };

  const register = async (tag: string, ip: string, birth = { birthYear: 1990, birthMonth: 6 }): Promise<string> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `cc_${tag}_${suffix}@it.kurda.app`, username: `cc_${tag}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, ...birth },
      remoteAddress: ip,
    });
    return res.json().user.id as string;
  };
  const flagsBy = async (userId: string) =>
    (
      await pool.query<{ id: string; content_type: string; content_ref: string | null; action: string; top_category: string; matched: string[]; minor_target: boolean }>(
        `SELECT id, content_type, content_ref, action, top_category, matched, minor_target FROM moderation_flags WHERE author_id = $1 AND model_version = $2`,
        [userId, CONTACT_MODEL],
      )
    ).rows;
  const dmCount = async (from: string): Promise<number> =>
    (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM dm_messages WHERE sender_id = $1`, [from])).rows[0]!.n;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const moderation = new ModerationService(pool);
    chat = new ChatService(pool, new FriendService(pool), { notifyUser: async () => undefined }, moderation);
    groups = new GroupService(pool);
    groupChat = new GroupChatService(pool, groups, hub, moderation);
    id.adult = await register('adult', '10.86.1.1');
    id.other = await register('other', '10.86.2.1');
    id.teen = await register('teen', '10.86.3.1', bornYearsAgo(14));
    id.teen2 = await register('teen2', '10.86.4.1', bornYearsAgo(17));
    await befriend(pool, id.adult!, id.other!);
    await befriend(pool, id.adult!, id.teen!);
    await befriend(pool, id.teen!, id.teen2!);
    await befriend(pool, id.other!, id.teen!);
  });

  afterAll(async () => {
    const people = Object.values(id);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [people]);
    await pool.query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, [people]);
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
    it('lets adults share a number or a link between themselves', async () => {
      const sent = await chat.send(id.adult!, id.other!, 'Hejmara min 0612 345 678 e, binêre example.com');
      expect(sent.body).toContain('0612 345 678');
      expect(await flagsBy(id.adult!)).toEqual([]);
    });

    it('holds back contact details sent to a minor, tells the writer why, and flags it without its words', async () => {
      const before = await dmCount(id.adult!);
      const refused = await chat.send(id.adult!, id.teen!, 'Li ser @rojda_99 binivîse an jî 0612 345 678').catch((err: unknown) => err);
      expect(refused).toMatchObject({ code: 'CHAT_CONTACT', statusCode: 422 });
      expect(await dmCount(id.adult!)).toBe(before);
      const flags = await flagsBy(id.adult!);
      expect(flags).toEqual([
        { id: expect.any(String), content_type: 'dm', content_ref: null, action: 'auto_block', top_category: 'private_info', matched: ['handle', 'phone'], minor_target: true },
      ]);
      // a second try makes no second waiting flag: the first says the same
      await expect(chat.send(id.adult!, id.teen!, 'rojda@example.org')).rejects.toMatchObject({ code: 'CHAT_CONTACT' });
      expect(await flagsBy(id.adult!)).toHaveLength(1);
      // the words without the contact details still go
      expect((await chat.send(id.adult!, id.teen!, 'Silav, tu çawa yî?')).body).toBe('Silav, tu çawa yî?');
    });

    it('holds back a minor’s own contact details, to an adult or another minor', async () => {
      await expect(chat.send(id.teen!, id.adult!, 'www.example.net')).rejects.toMatchObject({ code: 'CHAT_CONTACT' });
      const flags = await flagsBy(id.teen!);
      expect(flags).toEqual([expect.objectContaining({ content_type: 'dm', matched: ['link'], minor_target: false })]);
      await expect(chat.send(id.teen!, id.teen2!, '+964 750 123 4567')).rejects.toMatchObject({ code: 'CHAT_CONTACT' });
      expect((await chat.send(id.teen!, id.teen2!, 'Sibê em dibînin')).body).toBe('Sibê em dibînin');
    });

    it('puts the flag before a moderator as a case about the writer, raised for a minor', async () => {
      const [flag] = await flagsBy(id.adult!);
      await new ModerationQueueService(pool).sync();
      const opened = await pool.query<{ subject_user_id: string; category: string; summary: string; minor_involved: boolean }>(
        `SELECT subject_user_id, category, summary, minor_involved FROM moderation_cases WHERE source = 'text_flag' AND source_ref = $1`,
        [flag!.id],
      );
      expect(opened.rows).toEqual([
        { subject_user_id: id.adult, category: 'private_info', summary: 'Contact details held back: a direct message', minor_involved: true },
      ]);
    });
  });

  describe('group messages', () => {
    it('holds back contact details in a group with a minor in it, from anyone', async () => {
      const { id: gid } = await groups.create(id.adult!, { name: `With a teen ${suffix}` });
      await addFriendsToGroup(pool, gid, id.adult!, id.other!, id.teen!);
      const before = (await pool.query(`SELECT count(*)::int AS n FROM group_messages WHERE group_id = $1`, [gid])).rows[0].n;
      await expect(groupChat.send(id.other!, gid, 'Binivîse: other@example.org')).rejects.toMatchObject({ code: 'CHAT_CONTACT', statusCode: 422 });
      await expect(groupChat.send(id.teen!, gid, '@teen_elsewhere')).rejects.toMatchObject({ code: 'CHAT_CONTACT' });
      expect((await pool.query(`SELECT count(*)::int AS n FROM group_messages WHERE group_id = $1`, [gid])).rows[0].n).toBe(before);
      expect(await flagsBy(id.other!)).toEqual([expect.objectContaining({ content_type: 'group', matched: ['email'], minor_target: true })]);
      expect((await groupChat.send(id.other!, gid, 'Silav li hemûyan')).body).toBe('Silav li hemûyan');
    });

    it('lets a group of adults share a link', async () => {
      const { id: gid } = await groups.create(id.other!, { name: `Adults ${suffix}` });
      await addFriendsToGroup(pool, gid, id.other!, id.adult!);
      expect((await groupChat.send(id.other!, gid, 'binêre https://example.org/ders')).body).toContain('example.org');
    });
  });
});
