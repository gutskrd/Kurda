/**
 * News of people end to end against real Postgres: who hears that somebody follows them, that a friend shared a post or a
 * day, that somebody commented, answered or reacted; who never does; and how often.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { releasePicture } from '../moderation/picture-release.js';
import { inTransaction } from '../moderation/tx.js';
import { InboxService } from '../notifications/inbox-service.js';
import type { Notification, PushService } from '../push/service.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import { COMMENTS_TOLD_PER_DAY, setFriendNews } from './friend-news.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('friends’ news (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'fn', 221);
  const { call } = kit;
  let writer: RojPersonRef;
  let friend: RojPersonRef;
  let quiet: RojPersonRef;
  let phoneless: RojPersonRef;
  let stranger: RojPersonRef;
  let teen: RojPersonRef;
  const pushed: Array<{ userId: string; notification: Notification }> = [];

  const ok = async (res: Awaited<ReturnType<typeof call>>, code = 200) => {
    expect(res.statusCode, res.body).toBe(code);
    return res.json();
  };
  const post = async (from: RojPersonRef, body: string, more: object = {}) => ok(await call(from, 'POST', '/library/posts', { body, ...more }), 201);
  const comment = async (from: RojPersonRef, postId: string, body: string, more: object = {}) =>
    ok(await call(from, 'POST', `/library/posts/${postId}/comments`, { body, ...more }), 201);
  const react = async (from: RojPersonRef, postId: string, emoji: string | null) => ok(await call(from, 'PUT', `/posts/library/${postId}/reaction`, { emoji }));
  /** What somebody was pushed since the test began, each as its kind and, where there is one, what it is about. */
  const heard = (who: RojPersonRef) => pushed.filter((p) => p.userId === who.id).map((p) => p.notification.data!);
  const kinds = (who: RojPersonRef) => heard(who).map((d) => d.kind);
  const listed = async (who: RojPersonRef) =>
    (await pool.query<{ kind: string }>(`SELECT data->>'kind' AS kind FROM notifications WHERE user_id = $1 ORDER BY created_at`, [who.id])).rows.map((r) => r.kind);
  const phone = (who: RojPersonRef) =>
    pool.query(`INSERT INTO device_tokens (user_id, platform, token) VALUES ($1, 'ios', $2)`, [who.id, `news-${who.id}`]);
  /** Starts counting afresh, as if the limits had run out. */
  const fresh = () => {
    pushed.length = 0;
    setFriendNews({
      pool,
      inbox: new InboxService(pool),
      push: { deliver: async (userId: string, notification: Notification) => void pushed.push({ userId, notification }) } as unknown as PushService,
      log: app.log,
    });
  };

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', kit.storage as never);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [writer, friend, quiet, phoneless, stranger, teen] = await Promise.all([
      kit.person('w'), kit.person('f'), kit.person('q'), kit.person('p'), kit.person('s'), kit.person('t', { years: 15 }),
    ]);
    for (const one of [friend, quiet, phoneless]) await befriend(pool, writer.id, one.id);
    for (const one of [writer, friend, quiet, stranger, teen]) await phone(one);
    await pool.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2)`, [quiet.id, writer.id]);
  });
  beforeEach(async () => {
    fresh();
    await pool.query(`DELETE FROM notifications WHERE user_id = ANY($1::uuid[])`, [[writer, friend, quiet, phoneless, stranger, teen].map((p) => p.id)]);
  });
  afterAll(async () => {
    setFriendNews(null);
    await kit.clean();
    await pool.end();
    await app.close();
  });

  describe('following', () => {
    it('tells an adult who followed them, and whoever began it that they are friends, each once', async () => {
      const follow = async (from: RojPersonRef, to: RojPersonRef) => ok(await call(from, 'POST', `/users/${to.id}/follow`));
      const stop = async (from: RojPersonRef, to: RojPersonRef) => expect((await call(from, 'DELETE', `/users/${to.id}/follow`)).statusCode).toBeLessThan(300);
      await follow(stranger, friend);
      expect(heard(friend)).toEqual([{ kind: 'followed', fromUserId: stranger.id, fromName: stranger.username }]);
      await stop(stranger, friend);
      await follow(stranger, friend);
      expect(kinds(friend)).toEqual(['followed']);
      await follow(friend, stranger);
      expect(kinds(stranger)).toEqual(['friends_now']);
      // the followers' own list has them, so the notification list does not
      expect(await listed(friend)).toEqual([]);
      await stop(friend, stranger);
      await stop(stranger, friend);
    });

    it('never tells a minor that somebody follows them, only that whom they followed follows back', async () => {
      await ok(await call(stranger, 'POST', `/users/${teen.id}/follow`));
      expect(heard(teen)).toEqual([]);
      await pool.query(`DELETE FROM friendships WHERE user_lo IN ($1, $2) AND user_hi IN ($1, $2)`, [stranger.id, teen.id]);
      await ok(await call(teen, 'POST', `/users/${stranger.id}/follow`));
      await ok(await call(stranger, 'POST', `/users/${teen.id}/follow`));
      expect(kinds(teen)).toEqual(['friends_now']);
      await pool.query(`DELETE FROM friendships WHERE user_lo IN ($1, $2) AND user_hi IN ($1, $2)`, [stranger.id, teen.id]);
    });
  });

  describe('what a friend shares', () => {
    it('tells friends with a phone who have not muted them, in the writer’s words, once a day', async () => {
      const made = await post(writer, 'Rojbaş ji çiyayan!');
      expect(pushed.map((p) => p.userId)).toEqual([friend.id]);
      expect(heard(friend)).toEqual([
        { kind: 'friend_post', what: 'words', fromUserId: writer.id, fromName: writer.username, words: 'Rojbaş ji çiyayan!', postId: made.id, postType: 'library' },
      ]);
      await post(writer, 'Careke din.');
      expect(kinds(friend)).toEqual(['friend_post']);
      expect(await listed(friend)).toEqual([]);
    });

    it('says a photo, a question or a day for what it is, and a photo that waits only once it is cleared', async () => {
      const key = await kit.picture(writer, 'held');
      const held = await post(writer, '', { media: [{ mediaKey: key }] });
      expect(pushed).toEqual([]);
      await inTransaction(pool, (db) => releasePicture(db, key));
      expect(heard(friend)).toEqual([expect.objectContaining({ kind: 'friend_post', what: 'photo', postId: held.id })]);
      expect(heard(friend)[0]).not.toHaveProperty('words');
      fresh();
      await post(writer, 'Çay an qehwe?', { poll: { choices: ['Çay', 'Qehwe'], days: 1 } });
      expect(heard(friend)).toEqual([expect.objectContaining({ what: 'poll', words: 'Çay an qehwe?' })]);
      fresh();
      await ok(await call(writer, 'POST', '/roj', { kind: 'words', ground: 'tea', layers: saying('Silav') }), 201);
      expect(heard(friend)).toEqual([{ kind: 'friend_day', what: 'day', fromUserId: writer.id, fromName: writer.username }]);
    });

    it('keeps an adults’ meet-up from a younger friend', async () => {
      await befriend(pool, writer.id, teen.id);
      await post(writer, 'Li parkê hevdîtinek.', { tags: ['meetup'] });
      expect(kinds(friend)).toEqual(['friend_post']);
      expect(heard(teen)).toEqual([]);
      await pool.query(`DELETE FROM friendships WHERE user_lo IN ($1, $2) AND user_hi IN ($1, $2)`, [writer.id, teen.id]);
    });
  });

  describe('a comment', () => {
    it('tells the post’s writer, and whoever it answers, with a friend’s words and without a stranger’s', async () => {
      const made = await post(writer, 'Nan û çay.');
      fresh();
      const first = await comment(friend, made.id, 'Noş be!');
      expect(heard(writer)).toEqual([
        { kind: 'commented', fromUserId: friend.id, fromName: friend.username, postId: made.id, postType: 'library', commentId: first.id, words: 'Noş be!' },
      ]);
      const answer = await comment(stranger, made.id, 'Ez jî dixwazim.', { parentId: first.id });
      expect(heard(friend)).toEqual([
        { kind: 'answered', fromUserId: stranger.id, fromName: stranger.username, postId: made.id, postType: 'library', commentId: answer.id },
      ]);
      expect(kinds(writer)).toEqual(['commented', 'commented']);
      // the list says who and where, never the words
      const rows = await pool.query<{ data: Record<string, string>; body: string }>(`SELECT data, body FROM notifications WHERE user_id = $1`, [writer.id]);
      expect(rows.rows).toHaveLength(2);
      expect(JSON.stringify(rows.rows)).not.toContain('Noş be');
      // one's own comment is no news
      pushed.length = 0;
      await comment(writer, made.id, 'Spas!');
      expect(pushed).toEqual([]);
    });

    it('reaches the phone when it is a sticker, which has no words to tell', async () => {
      const made = await post(writer, 'Çaya êvarê.');
      fresh();
      const first = await ok(await call(friend, 'POST', `/library/posts/${made.id}/comments`, { sticker: 'tea' }), 201);
      expect(heard(writer)).toEqual([
        { kind: 'commented', fromUserId: friend.id, fromName: friend.username, postId: made.id, postType: 'library', commentId: first.id },
      ]);
    });

    it('is told once where it also mentions them, never past a block, and ten times a day at most', async () => {
      const made = await post(writer, 'Kî tê?');
      fresh();
      await comment(friend, made.id, `Ez têm @${writer.username}`);
      expect(heard(writer)).toEqual([]);
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO library_comments (post_id, author_id, author_role, depth, body) SELECT $1, $2, 'user', 0, 'x' || n FROM generate_series(1, $3::int) n RETURNING id`,
        [made.id, friend.id, COMMENTS_TOLD_PER_DAY + 2],
      );
      const { tellCommented } = await import('./friend-news.js');
      for (const { id } of rows) await tellCommented('library', id);
      expect(heard(writer)).toHaveLength(COMMENTS_TOLD_PER_DAY);
      fresh();
      await block(pool, writer.id, stranger.id);
      const late = await pool.query<{ id: string }>(`INSERT INTO library_comments (post_id, author_id, author_role, depth, body) VALUES ($1, $2, 'user', 0, 'x') RETURNING id`, [made.id, stranger.id]);
      await tellCommented('library', late.rows[0]!.id);
      expect(heard(writer)).toEqual([]);
      await pool.query(`DELETE FROM blocks WHERE blocker_id = $1`, [writer.id]);
    });
  });

  describe('a reaction', () => {
    it('tells the writer who reacted and how, once a post for some hours, and nothing when it is taken back', async () => {
      const made = await post(writer, 'Berf barî!');
      fresh();
      await react(friend, made.id, '😂');
      expect(heard(writer)).toEqual([{ kind: 'reacted', where: 'post', emoji: '😂', fromUserId: friend.id, fromName: friend.username, postId: made.id, postType: 'library' }]);
      await react(friend, made.id, null);
      await react(friend, made.id, '😍');
      expect(kinds(writer)).toEqual(['reacted']);
      expect(await listed(writer)).toEqual(['reacted']);
    });

    it('tells of one on a day, and names nobody the owner is not told of', async () => {
      const day = await kit.shared(writer);
      await ok(await call(friend, 'PUT', `/roj/${day}/reaction`, { emoji: '👍' }));
      expect(heard(writer)).toEqual([expect.objectContaining({ kind: 'reacted', where: 'day', emoji: '👍', rojId: day })]);
      const made = await post(teen, 'Silav');
      await befriend(pool, teen.id, friend.id);
      fresh();
      // a stranger's reaction on a young person's post has a number and no name
      await pool.query(`INSERT INTO post_engagements (user_id, target_type, target_id, kind) VALUES ($1, 'library', $2, 'like')`, [stranger.id, made.id]);
      const { tellReacted } = await import('./friend-news.js');
      await tellReacted('library', made.id, stranger.id);
      expect(heard(teen)).toEqual([]);
      await react(friend, made.id, '😲');
      expect(kinds(teen)).toEqual(['reacted']);
    });
  });
});
