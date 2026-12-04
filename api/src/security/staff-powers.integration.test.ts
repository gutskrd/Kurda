/**
 * Staff powers outside the console ask what the console asks. Member routes let staff edit and remove anyone's posts,
 * pictures and comments without asking for a role, so the console gate (admin/admin-gate.ts) never saw them. A staff
 * account now acts on others' content only from a session that entered its two-step code; until then it is an
 * ordinary member. Every such action is in the audit log, as a console change is.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('staff powers over the content of others (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36);
  const ids: string[] = [];
  let staff = { id: '', token: '' };
  let member = { id: '', token: '' };

  async function register(name: string, address: string): Promise<{ id: string; token: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${s}@it.kurda.app`,
        username: `${name}_${s}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: address,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    ids.push(id);
    return { id, token: res.json().tokens.accessToken as string };
  }

  /** Reads until `ok` holds, for rows an onResponse hook writes after the answer has gone. */
  async function eventually<T>(read: () => Promise<T>, ok: (v: T) => boolean): Promise<T> {
    let value = await read();
    for (let i = 0; i < 40 && !ok(value); i++) {
      await new Promise((r) => setTimeout(r, 25));
      value = await read();
    }
    return value;
  }

  const call = (token: string, method: 'PATCH' | 'POST' | 'DELETE', url: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload ? { payload } : {}), remoteAddress: '10.186.0.9' });

  /** One of each: a post, a comment on it, a picture and a comment on that, all the member's. */
  async function memberContent(): Promise<{ post: string; comment: string; picture: string; caption: string }> {
    const one = async (sql: string, params: unknown[]) => (await pool.query<{ id: string }>(sql, params)).rows[0]!.id;
    const post = await one(
      `INSERT INTO library_posts (author_id, author_role, type, title, body, status, published_at)
       VALUES ($1, 'user', 'story', 'Çîroka min', 'Rojek ji rojan', 'published', now()) RETURNING id`,
      [member.id],
    );
    const comment = await one(`INSERT INTO library_comments (post_id, author_id, author_role, body) VALUES ($1, $2, 'user', 'Pir xweş e') RETURNING id`, [
      post,
      member.id,
    ]);
    const picture = await one(
      `INSERT INTO image_posts (author_id, author_role, image_media_id, caption) VALUES ($1, 'user', 'images/staff-test.png', 'Wêneyê min') RETURNING id`,
      [member.id],
    );
    const caption = await one(`INSERT INTO image_comments (post_id, author_id, author_role, body) VALUES ($1, $2, 'user', 'Bedew e') RETURNING id`, [
      picture,
      member.id,
    ]);
    return { post, comment, picture, caption };
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    member = await register('spmember', '10.186.0.1');
    staff = await register('spstaff', '10.186.0.2');
    await pool.query(`UPDATE users SET roles = '{admin}' WHERE id = $1`, [staff.id]);
  });

  afterAll(async () => {
    if (ids.length) await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
    await pool.end();
    await app.close();
  });

  it('refuses a staff password alone on the posts, pictures and comments of a member', async () => {
    const c = await memberContent();
    const refused = [
      await call(staff.token, 'PATCH', `/library/posts/${c.post}`, { language: 'ckb' }),
      await call(staff.token, 'POST', `/library/posts/${c.post}/unpublish`),
      await call(staff.token, 'DELETE', `/library/posts/${c.post}`),
      await call(staff.token, 'PATCH', `/library/comments/${c.comment}`, { body: 'Nivîsa nû' }),
      await call(staff.token, 'DELETE', `/library/comments/${c.comment}`),
      await call(staff.token, 'PATCH', `/images/${c.picture}`, { caption: 'Nivîsa nû' }),
      await call(staff.token, 'DELETE', `/images/${c.picture}`),
      await call(staff.token, 'PATCH', `/images/comments/${c.caption}`, { body: 'Nivîsa nû' }),
      await call(staff.token, 'DELETE', `/images/comments/${c.caption}`),
    ];
    expect(refused.map((r) => r.statusCode)).toEqual(Array(refused.length).fill(403));

    // And nothing was written.
    const post = await pool.query(`SELECT status, language FROM library_posts WHERE id = $1`, [c.post]);
    expect(post.rows[0]).toMatchObject({ status: 'published' });
    expect(post.rows[0].language).not.toBe('ckb');
    const row = async (sql: string, id: string) => (await pool.query(sql, [id])).rows[0];
    expect(await row(`SELECT status, body FROM library_comments WHERE id = $1`, c.comment)).toEqual({ status: 'visible', body: 'Pir xweş e' });
    expect(await row(`SELECT status, caption FROM image_posts WHERE id = $1`, c.picture)).toEqual({ status: 'published', caption: 'Wêneyê min' });
    expect(await row(`SELECT status, body FROM image_comments WHERE id = $1`, c.caption)).toEqual({ status: 'visible', body: 'Bedew e' });
  });

  it('still lets a staff account edit and take down its own without the code', async () => {
    const own = await pool.query<{ id: string }>(
      `INSERT INTO library_posts (author_id, author_role, type, title, body, status, published_at)
       VALUES ($1, 'admin', 'story', 'Ya min', 'Rojek ji rojan', 'published', now()) RETURNING id`,
      [staff.id],
    );
    const id = own.rows[0]!.id;
    expect((await call(staff.token, 'PATCH', `/library/posts/${id}`, { language: 'ckb' })).statusCode).toBe(200);
    expect((await call(staff.token, 'DELETE', `/library/posts/${id}`)).statusCode).toBe(200);
  });

  it('lets the same staff account act once its session has entered the console code', async () => {
    await pass2fa(app, staff.token, '10.186.0.3');
    const c = await memberContent();
    expect((await call(staff.token, 'PATCH', `/library/posts/${c.post}`, { language: 'ckb' })).statusCode).toBe(200);
    expect((await call(staff.token, 'DELETE', `/library/comments/${c.comment}`)).statusCode).toBe(200);
    expect((await call(staff.token, 'PATCH', `/images/${c.picture}`, { caption: 'Nivîsa nû' })).statusCode).toBe(200);
    expect((await call(staff.token, 'DELETE', `/images/comments/${c.caption}`)).statusCode).toBe(200);
    expect((await call(staff.token, 'DELETE', `/library/posts/${c.post}`)).statusCode).toBe(200);
    expect((await call(staff.token, 'DELETE', `/images/${c.picture}`)).statusCode).toBe(200);
  });

  it('puts every staff action on a member’s content in the audit log, and none on its own', async () => {
    const auditor = await register('spaudit', '10.186.0.5');
    await pool.query(`UPDATE users SET roles = '{admin}' WHERE id = $1`, [auditor.id]);
    await pass2fa(app, auditor.token, '10.186.0.6');
    const own = (
      await pool.query<{ id: string }>(
        `INSERT INTO library_posts (author_id, author_role, type, title, body, status, published_at)
         VALUES ($1, 'admin', 'story', 'Ya min', 'Rojek ji rojan', 'published', now()) RETURNING id`,
        [auditor.id],
      )
    ).rows[0]!.id;
    const ownActs = [
      await call(auditor.token, 'PATCH', `/library/posts/${own}`, { language: 'ckb' }),
      await call(auditor.token, 'POST', `/library/posts/${own}/unpublish`),
      await call(auditor.token, 'POST', `/library/posts/${own}/publish`),
      await call(auditor.token, 'DELETE', `/library/posts/${own}`),
    ];
    expect(ownActs.map((r) => r.statusCode)).toEqual([200, 200, 200, 200]);
    // a member on their own post is not staff at all
    const mine = await memberContent();
    expect((await call(member.token, 'PATCH', `/library/posts/${mine.post}`, { language: 'ckb' })).statusCode).toBe(200);

    const c = await memberContent();
    const acts: Array<[number, string, string, string]> = [
      [(await call(auditor.token, 'PATCH', `/library/posts/${c.post}`, { language: 'ckb' })).statusCode, 'PATCH /library/posts/:id', 'library_post', c.post],
      [(await call(auditor.token, 'POST', `/library/posts/${c.post}/unpublish`)).statusCode, 'POST /library/posts/:id/unpublish', 'library_post', c.post],
      [(await call(auditor.token, 'POST', `/library/posts/${c.post}/publish`)).statusCode, 'POST /library/posts/:id/publish', 'library_post', c.post],
      [(await call(auditor.token, 'PATCH', `/library/comments/${c.comment}`, { body: 'Nivîsa nû' })).statusCode, 'PATCH /library/comments/:id', 'library_comment', c.comment],
      [(await call(auditor.token, 'DELETE', `/library/comments/${c.comment}`)).statusCode, 'DELETE /library/comments/:id', 'library_comment', c.comment],
      [(await call(auditor.token, 'PATCH', `/images/${c.picture}`, { caption: 'Nivîsa nû' })).statusCode, 'PATCH /images/:id', 'image_post', c.picture],
      [(await call(auditor.token, 'PATCH', `/images/comments/${c.caption}`, { body: 'Nivîsa nû' })).statusCode, 'PATCH /images/comments/:id', 'image_comment', c.caption],
      [(await call(auditor.token, 'DELETE', `/images/comments/${c.caption}`)).statusCode, 'DELETE /images/comments/:id', 'image_comment', c.caption],
      [(await call(auditor.token, 'DELETE', `/library/posts/${c.post}`)).statusCode, 'DELETE /library/posts/:id', 'library_post', c.post],
      [(await call(auditor.token, 'DELETE', `/images/${c.picture}`)).statusCode, 'DELETE /images/:id', 'image_post', c.picture],
    ];
    expect(acts.map(([status]) => status)).toEqual(Array(acts.length).fill(200));

    // The hook writes after the answer has gone, so the trail is read once every row has landed.
    const touched = [own, mine.post, c.post, c.comment, c.picture, c.caption];
    const trail = async () =>
      (
        await pool.query<{ admin_id: string; action: string; target_type: string; target_id: string }>(
          `SELECT admin_id, action, target_type, target_id FROM admin_audit_log WHERE target_id = ANY($1::text[])`,
          [touched],
        )
      ).rows;
    const rows = await eventually(trail, (r) => r.length >= acts.length);
    const key = (r: { action: string; target_type: string; target_id: string }) => `${r.action} ${r.target_type} ${r.target_id}`;
    expect(rows.map(key).sort()).toEqual(acts.map(([, action, type, id]) => key({ action, target_type: type, target_id: id })).sort());
    expect(rows.every((r) => r.admin_id === auditor.id)).toBe(true);
  });

  it('never lets a member act on the content of another', async () => {
    const c = await memberContent();
    const other = await register('spother', '10.186.0.4');
    expect((await call(other.token, 'DELETE', `/library/posts/${c.post}`)).statusCode).toBe(403);
    expect((await call(other.token, 'DELETE', `/images/${c.picture}`)).statusCode).toBe(403);
  });
});
