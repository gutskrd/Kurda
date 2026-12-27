/** Threaded library comments over HTTP. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('library comments (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const userIds: string[] = [];
  let authorTok: string, otherTok: string, postId: string;

  async function register(tag: string, ip: string): Promise<string> {
    const res = await app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: `cmt_${tag}_${suffix}@it.kurda.app`, username: `cmt_${tag}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    userIds.push(res.json().user.id);
    return res.json().tokens.accessToken;
  }

  const call = (method: 'POST' | 'GET' | 'PATCH' | 'DELETE', url: string, token?: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {}, remoteAddress: '10.40.0.9' });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    authorTok = await register('author', '10.40.0.1');
    otherTok = await register('other', '10.40.0.2');
    postId = (await call('POST', '/library/posts', authorTok, { type: 'story', title: 'Post', body: 'A tale.' })).json().id;
  });

  afterAll(async () => {
    if (userIds.length) await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [userIds]);
    await pool.end();
    await app.close();
  });

  it('lets users comment (text/audio/both) but blocks guests; empty is rejected', async () => {
    expect((await call('POST', `/library/posts/${postId}/comments`, undefined, { body: 'hi' })).statusCode).toBe(401);
    expect((await call('POST', `/library/posts/${postId}/comments`, authorTok, {})).statusCode).toBe(422);

    // A voice comment must reference a confirmed audio upload of the commenter's own.
    expect((await call('POST', `/library/posts/${postId}/comments`, otherTok, { audioMediaId: 'media/unconfirmed.mp3' })).statusCode).toBe(422);
    const [author, other] = userIds;
    const [a, b] = [`voice-note/cmt-a-${suffix}.mp3`, `voice-note/cmt-b-${suffix}.mp3`];
    await pool.query(
      `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status, uploader_id, kind)
       VALUES ($1,'audio/mpeg',2048,now(),'cleared',$3,'voice-note'), ($2,'audio/mpeg',2048,now(),'cleared',$4,'voice-note')`,
      [a, b, other, author],
    );

    expect((await call('POST', `/library/posts/${postId}/comments`, authorTok, { body: 'text only' })).statusCode).toBe(201);
    expect((await call('POST', `/library/posts/${postId}/comments`, otherTok, { audioMediaId: a })).statusCode).toBe(201);
    const both = await call('POST', `/library/posts/${postId}/comments`, authorTok, { body: 'text + audio', audioMediaId: b });
    expect(both.statusCode).toBe(201);
    expect(both.json().body).toBe('text + audio');
    expect(both.json().audioMediaId).toBe(b);
    await pool.query(`DELETE FROM media_uploads WHERE key = ANY($1)`, [[a, b]]);
  });

  it('takes only the commenter’s own recording, whatever key is sent', async () => {
    const [author, other] = userIds;
    const [theirs, course] = [`voice-note/cmt-theirs-${suffix}.mp3`, `lesson-audio/cmt-course-${suffix}.wav`];
    await pool.query(
      `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status, uploader_id, kind)
       VALUES ($1,'audio/mpeg',2048,now(),'cleared',$3,'voice-note'), ($2,'audio/wav',2048,now(),'cleared',NULL,'lesson-audio')`,
      [theirs, course, other],
    );
    const mine = `voice-note/cmt-mine-${suffix}.mp3`;
    await pool.query(
      `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status, uploader_id, kind)
       VALUES ($1,'audio/mpeg',2048,now(),'cleared',$2,'voice-note')`,
      [mine, author],
    );
    try {
      const refused = [
        theirs, // another member's recording: its key is in its public address
        course, // the course's own audio
        `../${mine}`,
        `/${mine}`,
        `${mine}/../../${theirs}`,
        `https://cdn.test/${mine}`,
        `other-bucket/${mine}`,
      ];
      for (const audioMediaId of refused) {
        const res = await call('POST', `/library/posts/${postId}/comments`, authorTok, { audioMediaId });
        expect(res.statusCode, audioMediaId).toBe(422);
        expect(res.json().code).toBe('INVALID_AUDIO');
      }
      const post = await call('POST', '/library/posts', authorTok, { type: 'story', title: 'Deng', body: 'Bi deng.', audioMediaId: theirs });
      expect(post.statusCode).toBe(422);
      expect((await call('POST', `/library/posts/${postId}/comments`, authorTok, { audioMediaId: mine })).statusCode).toBe(201);
    } finally {
      await pool.query(`DELETE FROM library_comments WHERE audio_media_id = $1`, [mine]);
      await pool.query(`DELETE FROM media_uploads WHERE key = ANY($1)`, [[theirs, course, mine]]);
    }
  });

  it('nests replies to arbitrary depth with per-branch load-more', async () => {
    let parentId: string | undefined;
    const ids: string[] = [];
    for (let d = 0; d < 4; d++) {
      const res = await call('POST', `/library/posts/${postId}/comments`, authorTok, { body: `depth ${d}`, parentId });
      expect(res.statusCode).toBe(201);
      expect(res.json().depth).toBe(d);
      parentId = res.json().id;
      ids.push(parentId!);
    }
    // each level exposes its direct replies + a reply_count, each with its author’s chosen name
    await pool.query(`UPDATE users SET display_name = 'Nûdem' WHERE id = $1`, [userIds[0]]);
    const lvl0Replies = await call('GET', `/library/comments/${ids[0]}/replies`);
    expect(lvl0Replies.json().comments.map((c: { id: string }) => c.id)).toContain(ids[1]);
    expect(lvl0Replies.json().comments[0].author.displayName).toBe('Nûdem');
    // the Hevalo+ seal comes with the name while the membership runs, and leaves with it
    const seal = async (until: string): Promise<unknown> => {
      await pool.query(`UPDATE users SET premium_until = ${until} WHERE id = $1`, [userIds[0]]);
      return (await call('GET', `/library/comments/${ids[0]}/replies`)).json().comments[0].author.member;
    };
    expect(lvl0Replies.json().comments[0].author).not.toHaveProperty('member');
    expect(await seal(`now() + interval '1 day'`)).toBe(true);
    expect(await seal(`now() - interval '1 minute'`)).toBeUndefined();
    await seal('NULL');
    const parentRow = await pool.query<{ reply_count: number }>(`SELECT reply_count FROM library_comments WHERE id = $1`, [ids[0]]);
    expect(parentRow.rows[0]!.reply_count).toBe(1);
  });

  it('enforces ownership on edit and delete; delete tombstones + keeps the subtree', async () => {
    const parent = (await call('POST', `/library/posts/${postId}/comments`, authorTok, { body: 'parent' })).json();
    const child = (await call('POST', `/library/posts/${postId}/comments`, otherTok, { body: 'child', parentId: parent.id })).json();

    // another user can't edit/delete the author's comment
    expect((await call('PATCH', `/library/comments/${parent.id}`, otherTok, { body: 'hijack' })).statusCode).toBe(403);
    expect((await call('DELETE', `/library/comments/${parent.id}`, otherTok)).statusCode).toBe(403);

    const edit = await call('PATCH', `/library/comments/${parent.id}`, authorTok, { body: 'parent (edited)' });
    expect(edit.json().body).toBe('parent (edited)');

    // delete the parent → tombstone, child preserved
    expect((await call('DELETE', `/library/comments/${parent.id}`, authorTok)).statusCode).toBe(200);
    const dead = await pool.query<{ status: string; body: string | null }>(`SELECT status, body FROM library_comments WHERE id = $1`, [parent.id]);
    expect(dead.rows[0]!.status).toBe('removed');
    expect(dead.rows[0]!.body).toBeNull();
    const alive = await pool.query<{ status: string }>(`SELECT status FROM library_comments WHERE id = $1`, [child.id]);
    expect(alive.rows[0]!.status).toBe('visible'); // subtree kept
  });

  it('keeps the post comment count in step (create ++ / remove --)', async () => {
    const fresh = (await call('POST', '/library/posts', authorTok, { type: 'poem', title: 'Counted', body: 'x' })).json();
    const c1 = (await call('POST', `/library/posts/${fresh.id}/comments`, authorTok, { body: 'one' })).json();
    await call('POST', `/library/posts/${fresh.id}/comments`, otherTok, { body: 'two' });
    let post = (await call('GET', `/library/posts/${fresh.id}`)).json();
    expect(post.commentCount).toBe(2);

    await call('DELETE', `/library/comments/${c1.id}`, authorTok);
    post = (await call('GET', `/library/posts/${fresh.id}`)).json();
    expect(post.commentCount).toBe(1);
  });
});
