/** Hearts on comments over HTTP: set and unset, counted on the lists, and only on comments the liker can read. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { block } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('comment likes (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const userIds: string[] = [];
  let authorTok: string, fanTok: string, otherTok: string, postId: string, commentId: string, imageCommentId: string;

  async function register(tag: string, ip: string): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `clk_${tag}_${suffix}@it.kurda.app`, username: `clk_${tag}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    userIds.push(res.json().user.id);
    return res.json().tokens.accessToken;
  }

  const call = (method: 'POST' | 'GET' | 'DELETE', url: string, token?: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {}, remoteAddress: '10.41.0.9' });
  const like = (kind: string, id: string, token: string | undefined, on: boolean) => call('POST', `/comments/${kind}/${id}/like`, token, { on });
  const listed = async (token?: string) =>
    ((await call('GET', `/library/posts/${postId}/comments`, token)).json().comments as Array<{ id: string; likes: number; liked: boolean }>).find((c) => c.id === commentId)!;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    authorTok = await register('author', '10.41.0.1');
    fanTok = await register('fan', '10.41.0.2');
    otherTok = await register('other', '10.41.0.3');
    postId = (await call('POST', '/library/posts', authorTok, { type: 'story', title: 'Post', body: 'A tale.' })).json().id;
    commentId = (await call('POST', `/library/posts/${postId}/comments`, authorTok, { body: 'Spas!' })).json().id;
    await pool.query(
      `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status) VALUES ($1, 'image/webp', 1024, now(), 'cleared')`,
      [`clk/${suffix}.webp`],
    );
    const picture = await pool.query<{ id: string }>(
      `INSERT INTO image_posts (author_id, author_role, image_media_id, caption, category) VALUES ($1, 'user', $2, 'A picture', 'image') RETURNING id`,
      [userIds[0], `clk/${suffix}.webp`],
    );
    imageCommentId = (await call('POST', `/images/${picture.rows[0]!.id}/comments`, authorTok, { body: 'Xweş e' })).json().id;
  });

  afterAll(async () => {
    if (userIds.length) await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [userIds]);
    await pool.query(`DELETE FROM media_uploads WHERE key = $1`, [`clk/${suffix}.webp`]);
    await pool.end();
    await app.close();
  });

  it('puts a heart on and takes it off, and a repeat changes nothing', async () => {
    const on = await like('library', commentId, fanTok, true);
    expect(on.statusCode).toBe(200);
    expect(on.json()).toEqual({ on: true, likes: 1, liked: true });
    expect((await like('library', commentId, fanTok, true)).json()).toEqual({ on: true, likes: 1, liked: true });
    expect((await like('library', commentId, otherTok, true)).json().likes).toBe(2);

    expect(await listed(fanTok)).toMatchObject({ likes: 2, liked: true });
    expect(await listed()).toMatchObject({ likes: 2, liked: false });
    expect(await listed(authorTok)).toMatchObject({ likes: 2, liked: false });

    expect((await like('library', commentId, fanTok, false)).json()).toEqual({ on: false, likes: 1, liked: false });
    expect((await like('library', commentId, fanTok, false)).json()).toEqual({ on: false, likes: 1, liked: false });
    await like('library', commentId, otherTok, false);
    expect(await listed(fanTok)).toMatchObject({ likes: 0, liked: false });
  });

  it('counts hearts on picture comments and their replies too', async () => {
    expect((await like('image', imageCommentId, fanTok, true)).json()).toEqual({ on: true, likes: 1, liked: true });
    const picture = (await pool.query<{ post_id: string }>(`SELECT post_id FROM image_comments WHERE id = $1`, [imageCommentId])).rows[0]!.post_id;
    const listedImage = (await call('GET', `/images/${picture}/comments`, fanTok)).json().comments as Array<{ id: string; likes: number; liked: boolean }>;
    expect(listedImage.find((c) => c.id === imageCommentId)).toMatchObject({ likes: 1, liked: true });

    const reply = (await call('POST', `/library/posts/${postId}/comments`, otherTok, { body: 'Erê', parentId: commentId })).json().id as string;
    await like('library', reply, fanTok, true);
    const replies = (await call('GET', `/library/comments/${commentId}/replies`, fanTok)).json().comments as Array<{ id: string; likes: number; liked: boolean }>;
    expect(replies.find((c) => c.id === reply)).toMatchObject({ likes: 1, liked: true });
  });

  it('needs an account, a known kind, and a comment the liker can read', async () => {
    expect((await like('library', commentId, undefined, true)).statusCode).toBe(401);
    expect((await like('poems', commentId, fanTok, true)).statusCode).toBe(400);
    expect((await like('library', '00000000-0000-4000-8000-000000000000', fanTok, true)).statusCode).toBe(404);
    // a comment under a picture is not one under a story, whatever its id
    expect((await like('image', commentId, fanTok, true)).statusCode).toBe(404);

    const gone = (await call('POST', `/library/posts/${postId}/comments`, authorTok, { body: 'Soon gone' })).json().id as string;
    await call('DELETE', `/library/comments/${gone}`, authorTok);
    expect((await like('library', gone, fanTok, true)).statusCode).toBe(404);

    // a block either way hides the comment, so it cannot be liked by id
    await block(pool, userIds[0]!, userIds[2]!);
    expect((await like('library', commentId, otherTok, true)).statusCode).toBe(404);
    // taking a heart off always works, even on a comment since out of reach
    expect((await like('library', commentId, otherTok, false)).statusCode).toBe(200);
  });

  it('lets the hearts go with the comment’s post', async () => {
    await like('library', commentId, fanTok, true);
    await call('DELETE', `/library/posts/${postId}`, authorTok);
    await pool.query(`DELETE FROM library_posts WHERE id = $1`, [postId]);
    expect((await pool.query(`SELECT 1 FROM comment_likes WHERE library_comment_id = $1`, [commentId])).rowCount).toBe(0);
  });
});
