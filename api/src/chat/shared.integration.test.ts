/** The posts and days passed on in chats, end to end against real Postgres: each reader's cards are read by their own right. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { sharedCardsPath, SHARED_CARDS_PER_READ, type SharedCards } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('posts and days passed on in chats (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'sh', 231);
  const { call } = kit;
  let author: RojPersonRef;
  let friend: RojPersonRef;
  let other: RojPersonRef;
  let blocked: RojPersonRef;
  const MISSING = '0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10';

  const cardsOf = async (reader: RojPersonRef, of: { posts?: string[]; days?: string[] }): Promise<SharedCards> => {
    const res = await call(reader, 'GET', sharedCardsPath({ posts: of.posts ?? [], days: of.days ?? [] }));
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as SharedCards;
  };

  beforeAll(async () => {
    app = buildApp(config);
    app.decorate('storage', kit.storage as never);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [author, friend, other, blocked] = await Promise.all([kit.person('a'), kit.person('f'), kit.person('o'), kit.person('b')]);
    await befriend(pool, author.id, friend.id);
    await befriend(pool, friend.id, other.id);
    await block(pool, author.id, blocked.id);
  });
  afterAll(async () => {
    await kit.clean();
    await pool.end();
    await app.close();
  });

  it('shows a post as its card, and as gone to somebody its writer blocked or when there is none', async () => {
    const made = await pool.query<{ id: string }>(
      `INSERT INTO library_posts (author_id, author_role, type, title, body, status, published_at) VALUES ($1, 'user', 'gotin', 'Baran', 'Baran dibare.', 'published', now()) RETURNING id`,
      [author.id],
    );
    const id = made.rows[0]!.id;
    expect((await cardsOf(other, { posts: [id, MISSING] })).posts).toEqual([
      expect.objectContaining({ gone: false, id, title: 'Baran', excerpt: 'Baran dibare.', author: expect.objectContaining({ username: author.username }) }),
      { gone: true, id: MISSING },
    ]);
    expect((await cardsOf(blocked, { posts: [id] })).posts).toEqual([{ gone: true, id }]);
  });

  it('opens a day to its owner and their friends, and says nothing about it to the friend it was sent to', async () => {
    const day = await kit.shared(author);
    const card = (await cardsOf(friend, { days: [day] })).days[0]!;
    expect(card).toMatchObject({ id: day, open: true, by: { id: author.id, username: author.username } });
    expect((await cardsOf(author, { days: [day] })).days[0]).toMatchObject({ open: true, by: { id: author.id } });
    // a friend of the friend: passing it on opens it to nobody
    expect((await cardsOf(other, { days: [day] })).days).toEqual([{ id: day, kind: null, picture: null, ground: null, card: null, open: false, memoryId: null, by: null }]);
  });

  it('opens a day shared with everyone, until it is over', async () => {
    const day = await kit.shared(author, { who: { audience: 'everyone', answers: 'friends' } });
    expect((await cardsOf(other, { days: [day] })).days[0]).toMatchObject({ open: true, by: { id: author.id } });
    expect((await cardsOf(blocked, { days: [day] })).days[0]).toMatchObject({ open: false, by: null });
    await pool.query(`UPDATE roj_items SET created_at = now() - interval '2 days', expires_at = now() - interval '1 day' WHERE id = $1`, [day]);
    expect((await cardsOf(other, { days: [day] })).days[0]).toMatchObject({ open: false, by: null });
  });

  it('refuses anything but a few ids', async () => {
    expect((await call(friend, 'GET', '/chat/shared?posts=nope')).statusCode).toBe(400);
    const many = Array.from({ length: SHARED_CARDS_PER_READ + 1 }, (_, i) => MISSING.slice(0, -2) + String(i + 10));
    expect((await call(friend, 'GET', sharedCardsPath({ posts: many, days: [] }))).statusCode).toBe(400);
    expect(await cardsOf(friend, {})).toEqual({ posts: [], days: [] });
  });
});
