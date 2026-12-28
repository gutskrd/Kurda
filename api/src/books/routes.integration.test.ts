/**
 * The Hevalo book against real Postgres: what is in it for anyone signed in, its pages for members only and only while
 * they are members, in the language they learn in, and no chapter before the road has it out.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { lessonAudioKey, type BookChapter } from '@kurda/shared';
import { buildApp } from '../app.js';
import { issueAccessToken } from '../auth/tokens.js';
import { loadConfig } from '../config/env.js';
import { makeLearner, removeLearners, type TestLearner } from '../test/progress.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('the Hevalo book (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const suffix = Date.now().toString(36);
  let app: FastifyInstance;
  let pool: pg.Pool;
  let member: TestLearner;
  let other: TestLearner;
  let ipCount = 0;
  const get = async (who: TestLearner | null, url: string) =>
    app.inject({
      method: 'GET',
      url,
      headers: who ? { authorization: `Bearer ${await issueAccessToken(config, { sub: who.id, ver: 0 })}` } : {},
      remoteAddress: `10.227.0.${++ipCount}`,
    });
  const until = (who: TestLearner, days: number, lang = 'en') =>
    pool.query(`UPDATE users SET premium_until = now() + make_interval(days => $2), lesson_locale = $3 WHERE id = $1`, [who.id, days, lang]);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    // chapters 1 and 2 are out, the second without its story, whatever this database's own road has
    const kept = app.cache.withCache.bind(app.cache);
    vi.spyOn(app.cache, 'withCache').mockImplementation(async (domain, id, ttl, fn) => (domain === 'book' && id === 'out' ? ([[1, true], [2, false]] as never) : kept(domain, id, ttl, fn)));
    member = await makeLearner(pool, `book1${suffix}`, { age: 30 });
    other = await makeLearner(pool, `book2${suffix}`, { age: 30 });
    await until(member, 10);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM lesson_audio WHERE media_key = $1`, [`test/book-${suffix}`]);
    await removeLearners(pool, `book%${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('shows anyone signed in what is in it, and whether it is open to them', async () => {
    expect((await get(null, '/books/road')).statusCode).toBe(401);
    const shut = await get(other, '/books/road');
    expect(shut.json()).toMatchObject({ open: false, chapters: [{ number: 1, titleKu: 'Silav', title: 'Hello' }, { number: 2 }] });
    expect(shut.json().chapters).toHaveLength(2);
    expect((await get(member, '/books/road')).json().open).toBe(true);
  });

  it('gives its pages to members alone, and no longer once the membership has ended', async () => {
    for (const page of ['1', 'back']) {
      const refused = await get(other, `/books/road/${page}`);
      expect(refused.statusCode).toBe(403);
      expect(refused.json().code).toBe('BOOK_PLUS');
      expect((await get(member, `/books/road/${page}`)).statusCode).toBe(200);
    }
    await until(member, -1);
    expect((await get(member, '/books/road/1')).json().code).toBe('BOOK_PLUS');
    await until(member, 10);
  });

  it('has no chapter that is not out, and sends nobody to a story that is not', async () => {
    expect((await get(member, '/books/road/3')).statusCode).toBe(404);
    expect((await get(member, '/books/road/1')).json<BookChapter>().tale?.slug).toMatch(/^road-01-/);
    const second = (await get(member, '/books/road/2')).json<BookChapter>();
    expect(second.tale?.slug).toBeNull();
    expect(second.tale?.paragraphs.length).toBeGreaterThan(1);
  });

  it('speaks the language the reader learns in, with the recordings there are', async () => {
    const word = 'silav';
    await pool.query(
      `INSERT INTO lesson_audio (key, text, media_key, url, content_type, duration_ms) VALUES ($1, $2, $3, 'https://cdn.example/silav.wav', 'audio/wav', 900) ON CONFLICT (key) DO NOTHING`,
      [lessonAudioKey(word), word, `test/book-${suffix}`],
    );
    await app.cache.del('book', 'sv:1');
    await until(member, 10, 'sv');
    const page = (await get(member, '/books/road/1')).json<BookChapter>();
    expect(page.lang).toBe('sv');
    expect(page.title).not.toBe('Hello');
    expect(page.parts[0]!.lessons[0]!.words.find((w) => w.ku === word)?.audio).toBeTruthy();
    await app.cache.del('book', 'sv:1');
  });
});
