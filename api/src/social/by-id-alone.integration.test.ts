/**
 * What an id alone gets somebody, against real Postgres: a person's face, when they were here, the comments under a post
 * that is gone, and how a post they may not open was received.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('an id alone (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'bi', 228);
  const { call } = kit;
  let me: RojPersonRef;
  let friend: RojPersonRef;
  let friendsFriend: RojPersonRef;
  let teen: RojPersonRef;

  const ok = async (res: Awaited<ReturnType<typeof call>>, code = 200) => {
    expect(res.statusCode, res.body).toBe(code);
    return res.json();
  };

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', kit.storage as never);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [me, friend, friendsFriend, teen] = await Promise.all([kit.person('m'), kit.person('f'), kit.person('g'), kit.person('t', { years: 14 })]);
    await befriend(pool, me.id, friend.id);
    await befriend(pool, friend.id, friendsFriend.id);
    await pool.query(`UPDATE users SET last_seen_at = now() WHERE id = ANY($1::uuid[])`, [[friend.id, friendsFriend.id]]);
  });
  afterAll(async () => {
    await kit.clean();
    await pool.end();
    await app.close();
  });

  it('names nobody under 18 to a stranger who asks for the people of a chat they never had', async () => {
    expect((await ok(await call(me, 'GET', `/mentions/people?with=${teen.id}`))).people).toEqual([]);
    await pool.query(`INSERT INTO dm_messages (user_lo, user_hi, sender_id, body) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), $2, 'Silav')`, [me.id, teen.id]);
    expect((await ok(await call(me, 'GET', `/mentions/people?with=${teen.id}`))).people).toEqual([expect.objectContaining({ userId: teen.id })]);
  });

  it('says when somebody was here to their friends only', async () => {
    const theirs = (await ok(await call(me, 'GET', `/users/${friend.id}/friends`))).friends as Array<{ userId: string; online: boolean; lastSeenAt: string | null }>;
    expect(theirs.find((f) => f.userId === friendsFriend.id)).toMatchObject({ online: false, lastSeenAt: null });
    const mine = (await ok(await call(friend, 'GET', `/users/${friend.id}/friends`))).friends as typeof theirs;
    expect(mine.find((f) => f.userId === friendsFriend.id)).toMatchObject({ online: true, lastSeenAt: expect.any(String) });
    const suggested = (await ok(await call(me, 'GET', '/friends/suggestions'))).suggestions as typeof theirs;
    expect(suggested.find((f) => f.userId === friendsFriend.id)).toMatchObject({ online: false, lastSeenAt: null });
  });

  it('shows neither the comments nor the counts of a post that is down', async () => {
    const post = await ok(await call(friend, 'POST', '/library/posts', { body: 'Roj baş' }), 201);
    await ok(await call(me, 'POST', `/library/posts/${post.id}/comments`, { body: 'Roj xweş' }), 201);
    await ok(await call(me, 'POST', `/posts/library/${post.id}/like`, { on: true }));
    const read = async () => ({
      comments: ((await ok(await call(me, 'GET', `/library/posts/${post.id}/comments`))).comments as unknown[]).length,
      likes: (await ok(await call(me, 'GET', `/posts/library/${post.id}/engagement`))).engagement.likes as number,
    });
    expect(await read()).toEqual({ comments: 1, likes: 1 });
    await ok(await call(friend, 'DELETE', `/library/posts/${post.id}`));
    expect(await read()).toEqual({ comments: 0, likes: 0 });
  });

  it('puts no new words on a comment that was removed', async () => {
    const post = await ok(await call(friend, 'POST', '/library/posts', { body: 'Êvar baş' }), 201);
    const comment = await ok(await call(me, 'POST', `/library/posts/${post.id}/comments`, { body: 'Şev baş' }), 201);
    await pool.query(`UPDATE library_comments SET status = 'removed', body = NULL WHERE id = $1`, [comment.id]);
    await ok(await call(me, 'PATCH', `/library/comments/${comment.id}`, { body: 'Dîsa ez' }), 404);
    expect((await pool.query(`SELECT body FROM library_comments WHERE id = $1`, [comment.id])).rows[0]).toEqual({ body: null });
  });

  it('leaves no notice naming the other once one blocks the other', async () => {
    const notice = `INSERT INTO notifications (user_id, category, title, body, data) VALUES ($1, 'friends', 'x', 'y', jsonb_build_object('kind', 'comment', 'fromUserId', $2::text))`;
    await pool.query(notice, [me.id, friendsFriend.id]);
    await pool.query(notice, [me.id, friend.id]);
    expect((await call(friendsFriend, 'POST', `/friends/${me.id}/block`)).statusCode).toBeLessThan(300);
    const left = await pool.query<{ from: string }>(`SELECT data->>'fromUserId' AS from FROM notifications WHERE user_id = $1 AND data->>'fromUserId' = ANY($2::text[])`, [me.id, [friend.id, friendsFriend.id]]);
    expect(new Set(left.rows.map((r) => r.from))).toEqual(new Set([friend.id]));
  });
});
