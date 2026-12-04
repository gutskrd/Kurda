/**
 * Staff taking down someone else's library post make a moderation decision, as with a picture: the post's case is
 * decided with a content removal, so its author is told why and can appeal, and the case history shows who took it
 * down. An author deleting their own post is a plain status change, with no case.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('staff taking down a library post (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'lsr', 181);
  const { call } = kit;
  const people: Person[] = [];
  let staff: Person;
  let second: Person;

  const person = async (tag: string): Promise<Person> => {
    const p = await kit.person(tag);
    people.push(p);
    return p;
  };
  const write = async (author: Person, title: string): Promise<string> => {
    const res = await call('POST', '/library/posts', author.token, { type: 'story', title, body: 'Rojek ji rojan, li gundekî.' });
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as string;
  };
  const casesOf = async (postId: string) =>
    (
      await pool.query<{
        id: string; status: string; resolved_by: string | null; subject_user_id: string | null; removed_content: { type: string; id: string } | null;
        evidence: { staffRemoval?: boolean; title?: string };
      }>(
        `SELECT id, status, resolved_by, subject_user_id, removed_content, evidence FROM moderation_cases
          WHERE source_ref = 'library_post:' || $1 ORDER BY created_at`,
        [postId],
      )
    ).rows;
  const statusOf = async (postId: string) => (await pool.query<{ status: string }>(`SELECT status FROM library_posts WHERE id = $1`, [postId])).rows[0]!.status;

  beforeAll(async () => {
    app = buildApp(config, { moderation: { moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    staff = await kit.admin('staff', ['admin']);
    second = await kit.admin('second', ['admin']);
    people.push(staff, second);
  });

  afterAll(async () => {
    const ids = people.map((p) => p.id);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
    await app.close();
  });

  it('decides a case with a removal notice for the author, who can appeal it', async () => {
    const author = await person('author');
    const postId = await write(author, 'Çîroka min');

    const del = await call('DELETE', `/library/posts/${postId}`, staff.token);
    expect(del.statusCode, del.body).toBe(200);
    // the answer the apps already read: the post, now removed
    expect(del.json()).toMatchObject({ id: postId, authorId: author.id, status: 'removed', title: 'Çîroka min', audioUrl: null, media: [] });
    expect(await statusOf(postId)).toBe('removed');

    // a decided case about the post, opened by the takedown, holding what the post said
    const [c, ...others] = await casesOf(postId);
    expect(others).toEqual([]);
    expect(c).toMatchObject({ status: 'actioned', resolved_by: staff.id, subject_user_id: author.id, removed_content: { type: 'library_post', id: postId } });
    expect(c!.evidence).toMatchObject({ staffRemoval: true, title: 'Çîroka min' });

    // the case's history, as the console shows it, names who took it down
    const detail = await call('GET', `/admin/moderation/cases/${c!.id}`, second.token);
    expect(detail.statusCode, detail.body).toBe(200);
    expect(detail.json().case).toMatchObject({ status: 'actioned', resolvedBy: staff.id, contentRemoved: true });
    expect(detail.json().audit).toContainEqual(expect.objectContaining({ adminId: staff.id, action: 'case_decision' }));

    // the author is told why, by a moderator, and how to ask for a review
    const sanction = await pool.query<{ id: string; origin: string; case_id: string }>(
      `SELECT id, origin, case_id FROM sanctions WHERE user_id = $1 AND kind = 'content_removal'`,
      [author.id],
    );
    expect(sanction.rows).toEqual([{ id: expect.any(String), origin: 'moderator', case_id: c!.id }]);
    const notice = await pool.query<{ body: string }>(
      `SELECT body FROM notifications WHERE user_id = $1 AND data->>'kind' = 'sanction' AND data->>'sanctionId' = $2`,
      [author.id, sanction.rows[0]!.id],
    );
    expect(notice.rows).toHaveLength(1);
    expect(notice.rows[0]!.body).toContain('This came from a Hevalo moderator');
    expect(notice.rows[0]!.body).toContain('ask for a review');

    // and an appeal another admin upholds for them brings the post back
    const appeal = await call('POST', '/me/appeals', author.token, { sanctionId: sanction.rows[0]!.id, text: 'Ev çîroka min e, tiştek xirab tê de tune.' });
    expect(appeal.statusCode, appeal.body).toBe(201);
    const overturned = await call('POST', `/admin/appeals/${appeal.json().id}/decide`, second.token, { outcome: 'overturned', note: 'Nothing wrong with it.' });
    expect(overturned.statusCode, overturned.body).toBe(200);
    expect(await statusOf(postId)).toBe('published');
  });

  it('decides the post’s open report case rather than opening another, and tells its reporter', async () => {
    const [author, reporter] = [await person('rauthor'), await person('reporter')];
    const postId = await write(author, 'Gotinên min');
    const report = await call('POST', '/reports', reporter.token, { targetType: 'library_post', targetId: postId, category: 'harassment' });
    expect(report.statusCode, report.body).toBeLessThan(300);
    const [reported] = await casesOf(postId);
    expect(reported).toMatchObject({ status: 'open' });

    expect((await call('DELETE', `/library/posts/${postId}`, staff.token)).statusCode).toBe(200);
    const after = await casesOf(postId);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: reported!.id, status: 'actioned', resolved_by: staff.id, removed_content: { type: 'library_post', id: postId } });
    // this case came from a report, and its author is told so
    expect((await pool.query(`SELECT origin FROM sanctions WHERE case_id = $1 AND kind = 'content_removal'`, [reported!.id])).rows).toEqual([{ origin: 'report' }]);
    const closed = await pool.query<{ status: string }>(`SELECT status FROM reports WHERE case_id = $1`, [reported!.id]);
    expect(closed.rows).toEqual([{ status: 'actioned' }]);
    const told = await pool.query(`SELECT 1 FROM notifications WHERE user_id = $1 AND data->>'kind' = 'report_outcome'`, [reporter.id]);
    expect(told.rowCount).toBe(1);
  });

  it('leaves an author deleting their own post a status change, with no case', async () => {
    const author = await person('own');
    const postId = await write(author, 'Ya min');
    const del = await call('DELETE', `/library/posts/${postId}`, author.token);
    expect(del.statusCode, del.body).toBe(200);
    expect(del.json()).toMatchObject({ id: postId, status: 'removed' });
    expect(await casesOf(postId)).toEqual([]);
    expect((await pool.query(`SELECT 1 FROM sanctions WHERE user_id = $1`, [author.id])).rowCount).toBe(0);
  });

  it('answers a post already gone as before', async () => {
    const author = await person('gone');
    const postId = await write(author, 'Çûyî');
    expect((await call('DELETE', `/library/posts/${postId}`, author.token)).statusCode).toBe(200);
    expect((await call('DELETE', `/library/posts/${postId}`, staff.token)).json()).toMatchObject({ code: 'NOT_FOUND' });
    expect(await casesOf(postId)).toEqual([]);
  });
});
