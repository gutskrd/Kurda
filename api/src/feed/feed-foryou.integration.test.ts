/**
 * For you against real Postgres: what lifts a post, what does not, where the last days end, and that its pages fit
 * together. The wall is read as of a moment long ago, so only this test's posts are in its last days, and in one
 * rolled-back snapshot, so posts other tests make cannot move the pages.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { decodeCursor } from './cursor.js';
import { FeedService, type FeedItem, type FeedPage } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const NOW = new Date('1999-06-01T12:00:00Z');
const hoursAgo = (h: number): Date => new Date(NOW.getTime() - h * 3_600_000);

describe.skipIf(!DATABASE_URL)('community feed, For you (integration)', () => {
  let pool: pg.Pool;
  let client: pg.PoolClient;
  let feed: FeedService;
  const suffix = Date.now().toString(36);
  const people: Record<string, string> = {};
  /** this test's posts by name */
  const made = new Map<string, string>();

  async function person(tag: string): Promise<string> {
    const res = await client.query<{ id: string }>(
      `INSERT INTO users (email, username) VALUES ('ffy_' || $1 || '@it.kurda.app', 'ffy_' || $1) RETURNING id`,
      [`${tag}_${suffix}`.slice(0, 26)],
    );
    return (people[tag] = res.rows[0]!.id);
  }

  async function post(name: string, by: string, age: number, comments = 0): Promise<void> {
    const res = await client.query<{ id: string }>(
      `INSERT INTO library_posts (author_id, author_role, type, body, status, published_at, created_at, comment_count)
       VALUES ($1, 'user', 'gotin', 'Peyvên xweş.', 'published', $2, $2, $3) RETURNING id`,
      [people[by]!, hoursAgo(age), comments],
    );
    made.set(res.rows[0]!.id, name);
  }

  async function heart(who: string, name: string, at: Date): Promise<void> {
    const id = [...made].find(([, n]) => n === name)![0];
    await client.query(`INSERT INTO post_engagements (user_id, target_type, target_id, kind, created_at) VALUES ($1, 'library', $2, 'like', $3)`, [
      people[who]!,
      id,
      at,
    ]);
  }

  const names = (items: FeedItem[]): string[] => items.map((i) => made.get(i.id)).filter((n): n is string => n !== undefined);

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    client = await pool.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    feed = new FeedService({ query: (sql: string, params?: unknown[]) => client.query(sql, params) } as unknown as pg.Pool);
    for (const tag of ['reader', 'friend', 'sara', 'dilan', 'h1', 'h2', 'h3', 'grown']) await person(tag);
    await client.query(`UPDATE users SET birth_year = 1960, birth_month = 1 WHERE id = $1`, [people.grown!]);
    const [lo, hi] = [people.reader!, people.friend!].sort();
    await client.query(`INSERT INTO friendships (user_lo, user_hi, status) VALUES ($1, $2, 'accepted')`, [lo, hi]);

    await post('warm', 'dilan', 12, 8); // half a day old, met by eight comments
    await post('fresh', 'sara', 1);
    await post('friend', 'friend', 6);
    await post('mine', 'reader', 6);
    await post('twin', 'dilan', 6);
    await post('late', 'sara', 6);
    await post('old1', 'sara', 24 * 10);
    await post('old2', 'dilan', 24 * 20);
    // hearts given after the reader opened the wall do not move it
    for (const who of ['h1', 'h2', 'h3']) await heart(who, 'late', new Date(NOW.getTime() + 3_600_000));
  });

  afterAll(async () => {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  });

  it('lifts what was met warmly and what friends wrote, then gives the older posts newest first', async () => {
    const page = (await feed.page(people.reader!, { sort: 'foryou', limit: 50, now: NOW }))!;
    const order = names(page.items);
    expect(order).toHaveLength(8);
    // met by eight people half a day ago, above the newest post nobody has met yet
    expect(order.slice(0, 2)).toEqual(['warm', 'fresh']);
    // the reader's own and a friend's, above a stranger's from the same hour
    expect(order.slice(2, 4).sort()).toEqual(['friend', 'mine']);
    // hearts from after the wall was opened count for nothing yet
    expect(order.slice(4, 6).sort()).toEqual(['late', 'twin']);
    expect(order.slice(6)).toEqual(['old1', 'old2']);
    expect(page.items[page.olderFrom!]!.id).toBe([...made].find(([, n]) => n === 'old1')![0]);
  });

  it('does not show one person twice in a row while someone else can go between', async () => {
    const page = (await feed.page(people.reader!, { sort: 'foryou', limit: 50, now: NOW }))!;
    const ranked = page.items.slice(0, page.olderFrom!).map((i) => i.author.id);
    for (let at = 1; at < ranked.length; at++) expect(ranked[at]).not.toBe(ranked[at - 1]);
  });

  it('gives a guest the same posts, with nobody’s friends lifted', async () => {
    const page = (await feed.page(null, { sort: 'foryou', limit: 50, now: NOW }))!;
    const order = names(page.items);
    expect(order.slice(0, 2)).toEqual(['warm', 'fresh']);
    expect(order.slice(2, 6).sort()).toEqual(['friend', 'late', 'mine', 'twin']);
  });

  it('pages through every post once, saying once where the last days end', async () => {
    const whole = names((await feed.page(people.reader!, { sort: 'foryou', limit: 50, now: NOW }))!.items);
    const paged: string[] = [];
    let caughtUp = 0;
    let next: string | null = null;
    for (let turn = 0; turn < 40; turn++) {
      const page: FeedPage = (await feed.page(people.reader!, { sort: 'foryou', limit: 2, now: NOW, cursor: next ? decodeCursor(next, 'foryou') : null }))!;
      paged.push(...names(page.items));
      if (page.olderFrom !== null) {
        caughtUp++;
        expect(names(page.items.slice(page.olderFrom))[0]).toBe('old1');
      }
      next = page.next;
      if (!next) break;
    }
    expect(next).toBeNull();
    expect(caughtUp).toBe(1);
    expect(new Set(paged).size).toBe(paged.length);
    expect([...paged].sort()).toEqual([...whole].sort());
    expect(paged.slice(-2)).toEqual(['old1', 'old2']);
  });

  it('tells a reader not known to be an adult where the last days end on the newest-first wall, and nobody else', async () => {
    /** The post the line goes above, reading the whole wall from its newest post on. */
    const lineOver = async (reader: string | null): Promise<string | null> => {
      let next: string | null = null;
      for (let turn = 0; turn < 500; turn++) {
        const page: FeedPage = (await feed.page(reader, { sort: 'newest', limit: 50, now: NOW, cursor: next ? decodeCursor(next, 'newest') : null }))!;
        if (page.olderFrom !== null) return made.get(page.items[page.olderFrom]!.id) ?? null;
        next = page.next;
        if (!next) break;
      }
      return null;
    };
    expect(await lineOver(people.reader!)).toBe('old1');
    expect(await lineOver(people.grown!)).toBeNull();
    expect(await lineOver(null)).toBeNull();

    /** The page of one post after the post called `name`, made `age` hours before the wall was read. */
    const pageAfter = async (name: string, age: number): Promise<FeedPage> => {
      const id = [...made].find(([, n]) => n === name)![0];
      const cursor = { k: 't' as const, at: hoursAgo(age).toISOString().replace('Z', '000Z'), id };
      return (await feed.page(people.reader!, { sort: 'newest', limit: 1, now: NOW, cursor }))!;
    };
    // a page that starts just past the last days has the line over its first post
    const past = await pageAfter('warm', 12);
    expect([names(past.items), past.olderFrom]).toEqual([['old1'], 0]);
    // and one that starts further back has nothing to be caught up on
    const further = await pageAfter('old1', 240);
    expect([names(further.items), further.olderFrom]).toEqual([['old2'], null]);
  });

  it('opens on the older posts without a caught-up line when nothing is from the last days', async () => {
    const page = (await feed.page(people.reader!, { sort: 'foryou', limit: 50, now: new Date(NOW.getTime() + 30 * 86_400_000) }))!;
    expect(page.olderFrom).toBeNull();
    const order = names(page.items);
    expect(order[0]).toBe('fresh');
    expect(order.slice(1, 5).sort()).toEqual(['friend', 'late', 'mine', 'twin']);
    expect(order.slice(5)).toEqual(['warm', 'old1', 'old2']);
  });
});
