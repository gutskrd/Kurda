/**
 * Private accounts end to end against real Postgres: following one is asked for, what it posts is for the people it let
 * in, a refusal is never told, and opening up lets in whoever waits.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { InboxService } from '../notifications/inbox-service.js';
import type { Notification, PushService } from '../push/service.js';
import { setFriendNews } from '../social/friend-news.js';
import { rojKit, saying, type RojPersonRef } from '../test/roj.js';
import { block } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('private accounts (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'pa', 222);
  const { call } = kit;
  let owner: RojPersonRef;
  let asker: RojPersonRef;
  let other: RojPersonRef;
  let teen: RojPersonRef;
  const pushed: Array<{ userId: string; notification: Notification }> = [];

  const ok = async (res: Awaited<ReturnType<typeof call>>, code = 200) => {
    expect(res.statusCode, res.body).toBe(code);
    return res.json();
  };
  const follow = async (from: RojPersonRef, to = owner) => (await ok(await call(from, 'POST', `/users/${to.id}/follow`))).status;
  const profile = async (as: RojPersonRef, of = owner) => ok(await call(as, 'GET', `/users/${of.id}`));
  const waiting = async (who = owner) => (await ok(await call(who, 'GET', '/me/follow-requests'))).people.map((p: { userId: string }) => p.userId);
  const letIn = (from: RojPersonRef) => call(owner, 'POST', `/me/follow-requests/${from.id}`);
  const setPrivate = (who: RojPersonRef, on: boolean) => call(who, 'PUT', '/me/privacy', { privateAccount: on });
  const kinds = (who: RojPersonRef) => pushed.filter((p) => p.userId === who.id).map((p) => p.notification.data!.kind);
  const wall = async (as: RojPersonRef) => (await ok(await call(as, 'GET', `/users/${owner.id}/activity?kind=posts`))).items.map((p: { id: string }) => p.id);

  /** How many pictures of the owner's day somebody finds. */
  const days = async (as: RojPersonRef) => (await ok(await call(as, 'GET', `/roj/of/${owner.id}`))).day?.items.length ?? 0;

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', kit.storage as never);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [owner, asker, other, teen] = await Promise.all([kit.person('o'), kit.person('a'), kit.person('b'), kit.person('t', { years: 15 })]);
    for (const one of [owner, asker, other]) await pool.query(`INSERT INTO device_tokens (user_id, platform, token) VALUES ($1, 'ios', $2)`, [one.id, `private-${one.id}`]);
  });
  beforeEach(async () => {
    pushed.length = 0;
    setFriendNews({
      pool,
      inbox: new InboxService(pool),
      push: { deliver: async (userId: string, notification: Notification) => void pushed.push({ userId, notification }) } as unknown as PushService,
      log: app.log,
    });
    const ids = [[owner, asker, other, teen].map((p) => p.id)];
    for (const table of ['friendships WHERE user_lo', 'follow_requests WHERE to_id', 'blocks WHERE blocker_id', 'notifications WHERE user_id', 'library_posts WHERE author_id', 'roj_items WHERE author_id']) {
      await pool.query(`DELETE FROM ${table} = ANY($1::uuid[])`, ids);
    }
    await pool.query(`UPDATE users SET private_account = (id = $1) WHERE id = ANY($2::uuid[])`, [owner.id, ids[0]]);
  });
  afterAll(async () => {
    setFriendNews(null);
    await kit.clean();
    await pool.end();
    await app.close();
  });

  it('is asked, and lets in who may follow it, which they hear', async () => {
    expect(await follow(asker)).toBe('requested');
    expect(await follow(asker)).toBe('requested');
    expect(kinds(owner)).toEqual(['follow_request']);
    expect(await waiting()).toEqual([asker.id]);
    expect((await ok(await call(owner, 'GET', '/me/followers/new'))).asked).toMatchObject({ total: 1, people: [{ userId: asker.id, status: 'none' }] });
    expect(await ok(await letIn(asker))).toEqual({ status: 'follower' });
    expect(kinds(asker)).toEqual(['let_in']);
    expect((await pool.query(`SELECT data->>'kind' AS kind FROM notifications WHERE user_id = $1`, [asker.id])).rows).toEqual([{ kind: 'let_in' }]);
    expect(await waiting()).toEqual([]);
    expect((await profile(asker)).friendStatus).toBe('following');
    // let in, they are no new follower to look at
    expect(await ok(await call(owner, 'GET', '/me/followers/new'))).toMatchObject({ total: 0, asked: { total: 0 } });
    expect((await letIn(asker)).json().code).toBe('REQUEST_GONE');
  });

  it('makes friends when it follows them already, and is asked even so', async () => {
    expect(await follow(owner, asker)).toBe('following');
    expect(await follow(asker)).toBe('requestedBack');
    expect(await ok(await letIn(asker))).toEqual({ status: 'friends' });
  });

  it('shows what it posts, its day and its people only to those it let in', async () => {
    const post = (await ok(await call(owner, 'POST', '/library/posts', { body: 'Tenê ji bo we' }), 201)).id;
    await ok(await call(owner, 'POST', '/roj', { kind: 'words', ground: 'tea', layers: saying('Silav') }), 201);
    await pool.query(`UPDATE roj_items SET audience = 'everyone', answers = 'everyone' WHERE author_id = $1`, [owner.id]);
    const front = await profile(asker);
    expect(front).toMatchObject({ private: true, asks: true, friendStatus: 'none', counts: { posts: 1, followers: 0 } });
    expect(front.sections).toBeNull();
    expect(front.day).toBeFalsy();
    expect((await call(asker, 'GET', `/library/posts/${post}`)).statusCode).toBe(404);
    expect(await days(asker)).toBe(0);
    expect(await wall(asker)).toEqual([]);
    expect(await ok(await call(asker, 'GET', `/users/${owner.id}/people/followers`))).toEqual({ people: [], total: 0, next: null });
    await follow(asker);
    expect(await wall(asker)).toEqual([]);
    await letIn(asker);
    expect(await wall(asker)).toEqual([post]);
    expect(await days(asker)).toBe(1);
    expect(await profile(asker)).toMatchObject({ private: false, asks: true, friendStatus: 'following' });
    expect((await call(asker, 'GET', `/library/posts/${post}`)).statusCode).toBe(200);
  });

  it('lets a comment under somebody else’s post be read by that post’s readers', async () => {
    const post = (await ok(await call(other, 'POST', '/library/posts', { body: 'Çawa ye?' }), 201)).id;
    await ok(await call(owner, 'POST', `/library/posts/${post}/comments`, { body: 'Xweş e' }), 201);
    expect((await ok(await call(asker, 'GET', `/library/posts/${post}/comments`))).comments).toHaveLength(1);
  });

  it('never tells anybody that they were turned down, nor puts them before it again soon', async () => {
    await follow(asker);
    await ok(await call(owner, 'DELETE', `/me/follow-requests/${asker.id}`));
    expect(await waiting()).toEqual([]);
    expect((await profile(asker)).friendStatus).toBe('requested');
    // a slip is put right within the hour
    await ok(await call(owner, 'PUT', `/me/follow-requests/${asker.id}`));
    expect(await waiting()).toEqual([asker.id]);
    await ok(await call(owner, 'DELETE', `/me/follow-requests/${asker.id}`));
    expect(await ok(await call(asker, 'DELETE', `/users/${owner.id}/follow`))).toEqual({ status: 'none' });
    pushed.length = 0;
    expect(await follow(asker)).toBe('requested');
    expect(await waiting()).toEqual([]);
    expect(kinds(owner)).toEqual([]);
    await pool.query(`UPDATE follow_requests SET declined_at = now() - interval '31 days' WHERE to_id = $1`, [owner.id]);
    await follow(asker);
    expect(await waiting()).toEqual([asker.id]);
  });

  it('takes a request back when asked to, and lets a block end it', async () => {
    await follow(asker);
    expect(await ok(await call(asker, 'DELETE', `/users/${owner.id}/follow`))).toEqual({ status: 'none' });
    expect(await waiting()).toEqual([]);
    await follow(asker);
    await block(pool, owner.id, asker.id);
    expect(await waiting()).toEqual([]);
  });

  it('keeps who follows already, and lets in whoever waits when it opens', async () => {
    await ok(await setPrivate(owner, false));
    expect(await follow(asker)).toBe('following');
    await ok(await setPrivate(owner, true));
    expect((await profile(asker)).private).toBe(false);
    expect(await follow(other)).toBe('requested');
    await ok(await setPrivate(owner, false));
    expect((await profile(other)).friendStatus).toBe('following');
    expect((await pool.query(`SELECT 1 FROM follow_requests WHERE to_id = $1`, [owner.id])).rowCount).toBe(0);
  });

  it('is not told by a young account that somebody follows it, and cannot be opened by one', async () => {
    await follow(owner, teen);
    expect(await follow(teen)).toBe('requested');
    expect(await ok(await letIn(teen))).toEqual({ status: 'friends' });
    expect((await setPrivate(teen, false)).statusCode).toBe(403);
    expect((await setPrivate(teen, true)).statusCode).toBe(200);
    // following somebody under 18 answers as it always did
    expect(await follow(asker, teen)).toBe('following');
    expect(await ok(await call(teen, 'GET', '/me/follow-requests'))).toMatchObject({ total: 0 });
  });
});
