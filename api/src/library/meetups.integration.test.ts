/** A post that asks people to meet, over HTTP against real Postgres and Redis: who can put the tag on, and that only known adults come across it. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { visiblePostAuthor } from '../gifts/posts.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL || !REDIS_URL)('a post that asks people to meet (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'mee', 215);
  const { call } = kit;
  const people: Person[] = [];
  const TEEN = { birthYear: new Date().getUTCFullYear() - 16, birthMonth: 1 };

  const person = async (tag: string, birth?: typeof TEEN): Promise<Person> => {
    const p = await kit.person(tag, birth);
    people.push(p);
    await pool.query(`UPDATE users SET created_at = now() - interval '30 days' WHERE id = $1`, [p.id]);
    return p;
  };
  const posted = async (who: Person, body: Record<string, unknown>): Promise<{ id: string; tags: string[] }> => {
    const res = await call('POST', '/library/posts', who.token, body);
    expect(res.statusCode, res.body).toBe(201);
    return res.json();
  };
  const status = async (who: Person | null, path: string): Promise<number> => (await call('GET', path, who?.token ?? null)).statusCode;
  const listed = async (who: Person | null, path: string): Promise<string[]> => ((await call('GET', path, who?.token ?? null)).json().items as { id: string }[]).map((i) => i.id);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [people.map((p) => p.id)]);
    await pool.end();
    await app.close();
  });

  it('is found by adults, never by a teenager or a guest, not even from a friend', async () => {
    const [writer, adult, teen] = [await person('writer'), await person('adult'), await person('teen', TEEN)];
    await befriend(pool, writer.id, teen.id);
    const { id, tags } = await posted(writer, { body: 'Şemiyê li parkê kom dibin', tags: ['meetup', 'music'] });
    expect(tags).toEqual(['meetup', 'music']);
    const other = await posted(writer, { body: 'Dengê tembûrê', tags: ['music'] });
    const wall = '/feed?section=all&sort=newest&limit=50';
    const profile = `/users/${writer.id}/activity?kind=posts&limit=50`;
    for (const path of [wall, profile]) {
      expect(await listed(adult, path), path).toEqual(expect.arrayContaining([id, other.id]));
      expect(await listed(writer, path), path).toContain(id);
      const theirs = await listed(teen, path);
      expect(theirs, path).toContain(other.id);
      expect(theirs, path).not.toContain(id);
    }
    expect(await listed(null, wall)).not.toContain(id);
    // Its link opens for a visitor of the website, as any page there, but not for somebody known to be young.
    expect(await status(adult, `/library/posts/${id}`)).toBe(200);
    expect(await status(null, `/library/posts/${id}`)).toBe(200);
    expect(await status(teen, `/library/posts/${id}`)).toBe(404);
    expect((await call('POST', `/library/posts/${id}/comments`, teen.token, { body: 'Ez jî têm' })).statusCode).toBe(404);
    expect((await call('POST', `/posts/library/${id}/like`, teen.token, { on: true })).statusCode).toBe(404);
    expect(await visiblePostAuthor(pool, { type: 'library', id }, teen.id)).toBeNull();
    expect(await visiblePostAuthor(pool, { type: 'library', id }, adult.id)).toBe(writer.id);
  });

  it('cannot be written by a teenager, whose other tags stay', async () => {
    const teen = await person('young', TEEN);
    const { id, tags } = await posted(teen, { body: 'Werin em bilîzin', tags: ['meetup', 'sport'] });
    expect(tags).toEqual(['sport']);
    expect((await call('PATCH', `/library/posts/${id}`, teen.token, { tags: ['meetup'] })).json().tags).toEqual([]);
  });

  it('tells no teenager they are mentioned in one', async () => {
    const [writer, adult, teen] = [await person('teller'), await person('older'), await person('younger', TEEN)];
    for (const friend of [adult, teen]) await befriend(pool, writer.id, friend.id);
    const at = (p: Person): Promise<string> => pool.query<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [p.id]).then((r) => `@${r.rows[0]!.username}`);
    const { id } = await posted(writer, { body: `Silav ${await at(adult)} ${await at(teen)}`, tags: ['meetup'] });
    await expect.poll(async () => (await pool.query(`SELECT user_id FROM mentions WHERE post_id = $1 AND told_at IS NOT NULL`, [id])).rows.map((r) => r.user_id)).toEqual([adult.id]);
  });
});
