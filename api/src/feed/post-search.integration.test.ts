/**
 * GET /home/search: finding posts by their words. What counts as the same word, in both scripts and without the letters a
 * keyboard lacks; that every word has to be there; that the newest come first and the pages go on; and that a search shows
 * nobody a post the wall would not.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { COMMUNITY_POSTS, type HomePages } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { block } from '../test/social.js';
import type { FeedItem } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('Finding posts (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL: process.env.REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'fnd', 238);
  const { person, call } = kit;
  let writer: RojPersonRef;
  let reader: RojPersonRef;
  /** A word no other suite writes. */
  const mark = `zq${Math.random().toString(36).replace(/[^a-z]/g, '').replace(/[aeiou]/g, 'z').slice(0, 6)}`;
  let minutes = 0;

  const write = async (by: RojPersonRef, body: string, more: { title?: string; status?: string } = {}): Promise<string> => {
    const r = await pool.query<{ id: string }>(
      `INSERT INTO library_posts (author_id, author_role, type, title, body, status, published_at, created_at)
       VALUES ($1, 'user', 'gotin', $2, $3, $4, now() - $5 * interval '1 minute', now() - $5 * interval '1 minute') RETURNING id`,
      [by.id, more.title ?? null, body, more.status ?? 'published', (minutes += 1)],
    );
    return r.rows[0]!.id;
  };
  const search = async (words: string, who: RojPersonRef | null = reader, cursor?: string): Promise<{ ids: string[]; next: string | null }> => {
    const url = `/home/search?words=${encodeURIComponent(words)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const res = who ? await call(who, 'GET', url) : await app.inject({ method: 'GET', url });
    expect(res.statusCode, res.body).toBe(200);
    const { pages, next } = res.json<HomePages<FeedItem>>();
    return { ids: pages.flatMap((p) => (p.type === 'post' ? [p.post.id] : [])), next };
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    writer = await person('writer');
    reader = await person('reader');
  });
  afterAll(async () => {
    await kit.clean();
    await pool.end();
    await app.close();
  });

  it('finds a word by any part of it, without its accents, in the title or the words', async () => {
    const [titled, inside, other] = [await write(writer, 'Em hatin.', { title: `Newroza ${mark}` }), await write(writer, `Çaya şîrîn, ${mark}!`), await write(writer, 'Baran dibare.')];
    expect((await search(mark)).ids).toEqual([titled, inside]);
    expect((await search(mark.toUpperCase())).ids).toEqual([titled, inside]);
    expect((await search(`sirin ${mark}`)).ids).toEqual([inside]);
    expect((await search(`${mark} NEWROZ`)).ids).toEqual([titled]);
    expect((await search(`newroz şîrîn ${mark}`)).ids).toEqual([]);
    expect((await search(mark, null)).ids).toEqual([titled, inside]);
    expect((await search(mark)).ids).not.toContain(other);
  });

  it('reads Kurdish in Arabic letters as people type it on other keyboards', async () => {
    const id = await write(writer, `هەڤاڵەکەم لە ماڵێ ${mark}س`);
    for (const typed of ['هەڤاڵ', 'هه‌ڤال', 'مالى']) expect((await search(`${typed} ${mark}س`)).ids, typed).toEqual([id]);
  });

  it('takes a short word as a whole word, and asks for two letters', async () => {
    const [water, air] = [await write(writer, `Av sar e ${mark}av1x`), await write(writer, `Hava sar e ${mark}av1x`)];
    expect((await search(`av ${mark}av1x`)).ids).toEqual([water]);
    expect((await search(`ava ${mark}av1x`)).ids).toEqual([air]);
    expect((await search('a')).ids).toEqual([]);
    expect((await search('%')).ids).toEqual([]);
  });

  it('goes on where it stopped, the newest first, to an end', async () => {
    const ids: string[] = [];
    for (let i = 0; i < COMMUNITY_POSTS + 3; i++) ids.push(await write(writer, `Rêz ${mark}pages`));
    const first = await search(`${mark}pages`);
    expect(first.ids).toEqual(ids.slice(0, COMMUNITY_POSTS));
    const rest = await search(`${mark}pages`, reader, first.next!);
    expect(rest).toEqual({ ids: ids.slice(COMMUNITY_POSTS), next: null });
  });

  it('shows nobody a post the wall would not', async () => {
    const [young, away] = [await person('young', { years: 15 }), await person('away')];
    const words = `${mark}who`;
    const open = await write(writer, words);
    await write(writer, words, { status: 'removed' });
    const theirs = await write(young, words);
    const blocked = await write(away, words);
    expect((await search(words)).ids).toEqual([open, blocked]);
    expect((await search(words, young)).ids).toContain(theirs);
    await block(pool, away.id, reader.id);
    expect((await search(words)).ids).toEqual([open]);
  });
});
