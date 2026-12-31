/**
 * Home against real Postgres: whose posts it shows and in what order, and how its pages go on and end. It is opened at a
 * moment long ago, so only this test's posts are in its days, in one rolled-back snapshot, so nothing other tests write
 * moves it. What the routes add, and two requests at once, are in home-routes.integration.test.ts.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { COMMUNITY_POSTS, HOME_FIRST_PAGES, HOME_PAGES, PAGE_TEXT_CHARS, PAUSE_AFTER, PAUSE_AFTER_YOUNG, type HomePages, type RojItem } from '@kurda/shared';
import { Cache } from '../cache/cache.js';
import { canonicalPair } from '../friends/pair.js';
import { seedLore } from '../test/lore.js';
import { HomeService, type HomeAsk, type HomeReader } from './home.js';
import { HomePlanner } from './homePlan.js';
import { HomeSeenService } from './homeSeen.js';
import { FeedService, type FeedItem } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const NOW = new Date('1999-06-15T12:00:00Z');
const hoursAgo = (h: number): Date => new Date(NOW.getTime() - h * 3_600_000);

describe.skipIf(!DATABASE_URL)('Home (integration)', () => {
  let pool: pg.Pool;
  let client: pg.PoolClient;
  let db: pg.Pool;
  let home: HomeService;
  let planner: HomePlanner;
  let seen: HomeSeenService;
  const suffix = Date.now().toString(36);
  let made = 0;
  /** posts by id, as this test names them */
  const names = new Map<string, string>();
  const ids = new Map<string, string>();

  interface Person {
    years?: number | null;
    /** hours since they joined */
    joined?: number;
    guest?: boolean;
    dialect?: string;
  }
  async function person(over: Person = {}): Promise<string> {
    const years = over.years === undefined ? 35 : over.years;
    const res = await client.query<{ id: string }>(
      `INSERT INTO users (email, username, birth_year, birth_month, guest, created_at)
       VALUES ('hm' || $1 || '@it.kurda.app', 'hm' || $1, $2, $3, $4, $5) RETURNING id`,
      [`${++made}_${suffix}`, years === null ? null : new Date().getUTCFullYear() - years - 1, years === null ? null : 1, over.guest ?? false,
        hoursAgo(over.joined ?? 24 * 365)],
    );
    const id = res.rows[0]!.id;
    if (over.dialect) {
      await client.query(`UPDATE users SET road_name = 'Nav', road_for = 'self', road_level = 'new', road_sealed_at = now(), road_dialect = $2 WHERE id = $1`, [id, over.dialect]);
    }
    return id;
  }
  const people = async (n: number, over: Person = {}): Promise<string[]> => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(await person(over));
    return out;
  };
  const befriend = async (a: string, b: string): Promise<void> => {
    const { lo, hi } = canonicalPair(a, b);
    await client.query(`INSERT INTO friendships (user_lo, user_hi, status) VALUES ($1, $2, 'accepted')`, [lo, hi]);
  };
  const follow = async (who: string, whom: string): Promise<void> => {
    const { lo, hi } = canonicalPair(who, whom);
    await client.query(`INSERT INTO friendships (user_lo, user_hi, status, requested_by) VALUES ($1, $2, 'pending', $3)`, [lo, hi, who]);
  };

  interface Post {
    by?: string;
    age?: number;
    type?: string;
    body?: string;
    status?: string;
    /** grown-ups Home has shown it to */
    views?: number;
    pictured?: boolean;
    tags?: string[];
  }
  /** A post by someone new unless `by` says who, old enough to have had its first views. */
  async function post(name: string, over: Post = {}): Promise<string> {
    const at = hoursAgo(over.age ?? 72);
    const res = await client.query<{ id: string }>(
      `INSERT INTO library_posts (author_id, author_role, type, title, body, status, published_at, created_at, seen_by_adults, tags)
       VALUES ($1, 'user', $2, 'Nav', $3, $4, $5, $5, $6, $7) RETURNING id`,
      [over.by ?? (await person()), over.type ?? 'gotin', over.body ?? 'Peyvên xweş.', over.status ?? 'published', at, over.views ?? 0, over.tags ?? []],
    );
    const id = res.rows[0]!.id;
    names.set(id, name);
    ids.set(name, id);
    if (over.pictured) await client.query(`INSERT INTO library_post_media (post_id, position, media_key) VALUES ($1, 0, $2)`, [id, `post/${id}.webp`]);
    return id;
  }
  const act = async (kind: 'like' | 'bookmark' | 'repost', who: string, name: string): Promise<void> => {
    await client.query(`INSERT INTO post_engagements (user_id, target_type, target_id, kind) VALUES ($1, 'library', $2, $3)`, [who, ids.get(name), kind]);
  };
  const comment = async (who: string, name: string, parent: string | null = null): Promise<string> =>
    (
      await client.query<{ id: string }>(
        `INSERT INTO library_comments (post_id, author_id, author_role, parent_comment_id, body) VALUES ($1, $2, 'user', $3, 'Belê') RETURNING id`,
        [ids.get(name), who, parent],
      )
    ).rows[0]!.id;

  const reads = (id: string, over: Partial<HomeReader> = {}): HomeReader => ({ id, guest: false, feedEnds: false, ...over });
  const open = async (reader: HomeReader | null, ask: Partial<HomeAsk> = {}): Promise<HomePages<FeedItem>> =>
    (await home.pages(reader, { scope: 'all', section: 'all', kind: 'all', publicUrl: () => null, now: NOW, ...ask }))!;
  /** A page as this test writes it: a post's name, L for one from Hevalo, P for a rest, END. */
  const show = (p: HomePages<FeedItem>['pages'][number]): string =>
    p.type === 'post' ? (names.get(p.post.id) ?? '?') : p.type === 'day' ? (names.get(p.day.item.id) ?? '?') : p.type === 'learn' ? 'L' : p.why === 'pause' ? 'P' : 'END';
  const shown = (answer: HomePages<FeedItem>): string[] => answer.pages.map(show);
  /** Everything Home has for the reader, answer by answer. */
  async function readOn(reader: HomeReader | null, ask: Partial<HomeAsk> = {}, between?: (page: HomePages<FeedItem>, turn: number) => Promise<void>): Promise<string[]> {
    const all: string[] = [];
    const keys: string[] = [];
    let cursor: string | undefined;
    for (let turn = 0; turn < 60; turn++) {
      const answer = await open(reader, { ...ask, cursor });
      expect(answer.pages.length).toBeLessThanOrEqual((cursor ? HOME_PAGES : HOME_FIRST_PAGES) + 1);
      all.push(...shown(answer));
      keys.push(...answer.pages.map((p) => p.key));
      await between?.(answer, turn);
      if (answer.next === null) {
        expect(new Set(keys).size).toBe(keys.length);
        return all;
      }
      cursor = answer.next;
    }
    throw new Error('Home never ended');
  }
  const posts = (pages: string[]): string[] => pages.filter((p) => !['L', 'P', 'END'].includes(p));
  const mark = (reader: string, ...which: string[]) => seen.mark(reader, which.map((n) => `library:${ids.get(n)}`));

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    client = await pool.connect();
    db = { query: (sql: string, params?: unknown[]) => client.query(sql, params) } as unknown as pg.Pool;
    // A draw held at its middle, so the Community grid is laid out alike each time.
    const somebody = { id: '', username: 'yek', displayName: null, avatarUrl: null };
    home = new HomeService(db, new Cache(null), () => 0.25, async (_, days) => days.filter((id) => names.get(id) !== 'closed by now').map((id) => ({ user: somebody, item: { id } as RojItem })));
    planner = new HomePlanner(db, new Cache(null));
    seen = new HomeSeenService(db);
  });
  beforeEach(async () => {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await client.query(`DELETE FROM game_content WHERE kind IN ('proverb', 'riddle')`);
    await seedLore(client as unknown as pg.Pool, `hm${suffix}`, 4);
  });
  afterEach(async () => {
    await client.query('ROLLBACK');
    names.clear();
    ids.clear();
  });
  afterAll(async () => {
    client.release();
    await pool.end();
  });

  describe('somebody’s day between the posts', () => {
    /** One shared with everyone unless `who` says otherwise, by somebody new. */
    async function day(name: string, over: { by?: string; age?: number; who?: string; status?: string; film?: boolean } = {}): Promise<string> {
      const by = over.by ?? (await person());
      const at = hoursAgo(over.age ?? 1);
      const keys = over.film ? [`roj-video/${name}.jpg`, `roj-video/${name}.mp4`] : [null, null];
      if (over.film) {
        await client.query(
          `INSERT INTO media_uploads (key, content_type, content_length, uploader_id, kind, scan_status, confirmed_at, sound_ms)
           VALUES ($1, 'image/jpeg', 1, $3, 'roj', 'cleared', now(), NULL), ($2, 'video/mp4', 1, $3, 'roj', 'cleared', now(), 15000)`,
          [...keys, by],
        );
      }
      const res = await client.query<{ id: string }>(
        `INSERT INTO roj_items (author_id, kind, picture_key, video_key, ground, layers, status, audience, answers, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, '{"word":"Roj baş","texts":[],"stickers":[]}', $6, $7, 'friends', $8, $8::timestamptz + interval '24 hours') RETURNING id`,
        [by, over.film ? 'video' : 'words', ...keys, over.film ? null : 'tea', over.status ?? 'published', over.who ?? 'everyone', at],
      );
      const id = res.rows[0]!.id;
      names.set(id, name);
      ids.set(name, id);
      return by;
    }
    const watch = async (who: string, name: string, over: { reaction?: string; ms?: number; ended?: boolean } = {}): Promise<void> => {
      await client.query(`INSERT INTO roj_seen (roj_id, viewer_id, reaction, reacted_at, watched_ms, ended) VALUES ($1, $2, $3, CASE WHEN $3::text IS NULL THEN NULL ELSE now() END, $4, $5)`,
        [ids.get(name), who, over.reaction ?? null, over.ms ?? null, over.ended ?? false]);
    };
    const some = async (n: number): Promise<void> => {
      for (let i = 0; i < n; i++) await post(`p${i}`, { age: 72 + i, views: 60 });
    };
    const daysOf = async (reader: HomeReader, ask: Partial<HomeAsk> = {}): Promise<string[]> =>
      (await readOn(reader, { days: true, ...ask })).filter((p) => !['L', 'P', 'END'].includes(p) && !/^p\d+$/.test(p));

    it('comes after three posts and then after every eight, one of a person, and goes on from one answer to the next', async () => {
      const reader = await person();
      await some(20);
      const twice = await day('first');
      // Old enough that the chance mixed into the order never puts it before the one of an hour ago.
      await day('first again', { by: twice, age: 9 });
      await day('second', { age: 6 });
      const pages = await readOn(reads(reader), { days: true });
      expect(pages.map((p) => (/^p\d+$/.test(p) ? '.' : p)).slice(0, 14)).toEqual(['.', '.', '.', 'first', '.', '.', '.', '.', '.', 'L', '.', '.', '.', 'second']);
      expect(pages).not.toContain('first again');
      expect(posts(pages)).toHaveLength(22);
    });

    it('is sent only to a grown-up whose app asks, on the whole of For You', async () => {
      await some(12);
      await day('a day');
      const [grownUp, young, noMonth] = [await person(), await person({ years: 16 }), await person({ years: null })];
      expect(await daysOf(reads(grownUp))).toEqual(['a day']);
      expect(await daysOf(reads(grownUp), { days: false })).toEqual([]);
      expect(await daysOf(reads(grownUp), { sort: 'newest' })).toEqual([]);
      expect(await daysOf(reads(grownUp), { section: 'gotin' })).toEqual([]);
      expect(await daysOf(reads(grownUp, { feedEnds: true }))).toEqual([]);
      expect(await daysOf(reads(young))).toEqual([]);
      expect(await daysOf(reads(noMonth))).toEqual([]);
    });

    it('is by nobody the reader follows, turned away or was turned away by, and not one they opened', async () => {
      const reader = await person();
      await some(30);
      await day('kept');
      await befriend(reader, await day('of a friend'));
      await follow(reader, await day('of one they follow'));
      await follow(await day('of one who follows them'), reader);
      await client.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2)`, [reader, await day('muted')]);
      await client.query(`INSERT INTO less_from (user_id, author_id) VALUES ($1, $2)`, [reader, await day('less from')]);
      const blocker = await day('blocked');
      await client.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [blocker, reader]);
      await day('opened');
      await watch(reader, 'opened');
      await day('for friends', { who: 'friends' });
      await day('held', { status: 'held' });
      await day('over', { age: 24 });
      await day('of a minor', { by: await person({ years: 16 }) });
      await day('their own', { by: reader });
      expect((await daysOf(reads(reader))).sort()).toEqual(['kept', 'of one who follows them']);
    });

    it('goes by how it was met: a video seen to its end before one left at once', async () => {
      const reader = await person();
      const viewers = await people(40);
      await some(20);
      await day('left at once', { film: true });
      await day('seen to the end', { film: true });
      for (const v of viewers) {
        await watch(v, 'left at once', { ms: 600 });
        await watch(v, 'seen to the end', { ms: 15_000, ended: true });
      }
      expect(await daysOf(reads(reader))).toEqual(['seen to the end', 'left at once']);
    });

    it('leaves out one that is closed by the time its page comes', async () => {
      const reader = await person();
      await some(12);
      await day('closed by now');
      const pages = await readOn(reads(reader), { days: true });
      expect(posts(pages)).toHaveLength(12);
    });
  });

  describe('a grown-up’s order', () => {
    it('weighs how well a post was met by how many saw it', async () => {
      const reader = await person();
      const fans = await people(12);
      await post('unloved', { views: 60 });
      await post('not seen yet', { age: 73 });
      await post('loved', { views: 60 });
      await post('loved by few of many', { views: 600, age: 71 });
      for (const f of fans) {
        await act('like', f, 'loved');
        await act('bookmark', f, 'loved');
        await act('like', f, 'loved by few of many');
      }
      expect(shown(await open(reads(reader)))).toEqual(['loved', 'not seen yet', 'loved by few of many', 'unloved', 'END']);
    });

    it('counts each thing people did openly once a person, by grown-ups other than the author', async () => {
      const reader = await person();
      const author = await person();
      const [a, b, c] = await people(3);
      const teen = await person({ years: 14 });
      const unasked = await person({ years: null });
      await post('one', { by: author });
      const id = ids.get('one')!;
      await act('like', a!, 'one');
      await act('bookmark', a!, 'one');
      await act('repost', b!, 'one');
      const first = await comment(a!, 'one');
      await comment(a!, 'one');
      const other = await comment(b!, 'one');
      await comment(author, 'one', first);
      await comment(author, 'one', first);
      await comment(author, 'one', other);
      await client.query(`INSERT INTO post_polls (post_id, choices, ends_at) VALUES ($1, ARRAY['Erê', 'Na'], now())`, [id]);
      await client.query(`INSERT INTO post_poll_votes (post_id, user_id, choice) VALUES ($1, $2, 0), ($1, $3, 1)`, [id, a, b]);
      await client.query(`INSERT INTO posts_not_interested (user_id, target_type, target_id, author_id) VALUES ($1, 'library', $2, $3)`, [c, id, author]);
      const report = (who: string, status: string) =>
        client.query(
          `INSERT INTO reports (reporter_id, reporter_hash, target_type, target_id, subject_user_id, category, priority, status) VALUES ($1::uuid, $1::uuid::text, 'library_post', $2::uuid::text, $3, 'spam', 1, $4)`,
          [who, id, author, status],
        );
      await report(c!, 'open');
      // One a moderator looked at and found nothing in says nothing about the post.
      await report(b!, 'no_violation');
      // None of these count: a teen’s, an account’s nobody knows the age of, the author’s own.
      for (const who of [teen, unasked, author]) await act('like', who, 'one');
      await comment(teen, 'one');
      const counted = await candidatesOf(reader);
      expect(counted).toEqual([
        expect.objectContaining({ id, likes: 1, saves: 1, reposts: 1, commenters: 2, answered: 2, votes: 2, refused: 1, reports: 1, seen: 0, own: false, friend: false, group: 'written', kind: 'gotin' }),
      ]);
    });

    it('knows friends, learning circles, new members and a member’s first posts', async () => {
      const [reader, friend, fellow, asked] = await people(4);
      const newcomer = await person({ joined: 24 * 13 });
      const teen = await person({ years: 15 });
      await befriend(reader!, friend!);
      await befriend(reader!, teen);
      const circle = (await client.query<{ id: string }>(`INSERT INTO together_circles (created_by) VALUES ($1) RETURNING id`, [reader])).rows[0]!.id;
      await client.query(
        `INSERT INTO together_members (circle_id, user_id, asked_by, joined_at) VALUES ($1, $2, $2, now()), ($1, $3, $2, now()), ($1, $4, $2, NULL)`,
        [circle, reader, fellow, asked],
      );
      await post('friend', { by: friend });
      await post('fellow', { by: fellow, pictured: true });
      await post('asked', { by: asked });
      await post('teen friend', { by: teen, age: 5 });
      for (const age of [500, 400, 3, 2, 1]) await post(`newcomer ${age}`, { by: newcomer, age });
      await post('newcomer draft', { by: newcomer, age: 450, status: 'draft' });
      const by = new Map((await candidatesOf(reader!)).map((c) => [names.get(c.id), c]));
      expect(by.get('friend')).toMatchObject({ friend: true, circle: false, newcomer: false, before: null });
      expect(by.get('fellow')).toMatchObject({ friend: false, circle: true, group: 'pictured', kind: 'wene' });
      expect(by.get('asked')).toMatchObject({ circle: false });
      // Only friends may see a teen’s post, so it is owed no strangers’ views.
      expect(by.get('teen friend')).toMatchObject({ friend: true, before: null });
      expect([1, 2, 3].map((age) => by.get(`newcomer ${age}`))).toEqual([
        expect.objectContaining({ newcomer: true, before: 3 }), expect.objectContaining({ before: 3 }), expect.objectContaining({ before: 2 }),
      ]);
      expect(by.has('newcomer 500')).toBe(false);
    });

    it('opens with a friend’s post and gives the fifth place to one nobody has seen', async () => {
      const reader = await person();
      const friend = await person();
      await befriend(reader, friend);
      const fans = await people(20);
      for (let i = 0; i < 8; i++) {
        await post(`loved ${i}`, { age: 30, views: 20, type: i % 2 ? 'poem' : 'gotin' });
        for (const f of fans) await act('like', f, `loved ${i}`);
      }
      await post('friend', { by: friend, age: 200, views: 40 });
      await post('nobody yet', { age: 23, type: 'story' });
      await client.query(`UPDATE users SET created_at = $2 WHERE id = (SELECT author_id FROM library_posts WHERE id = $1)`, [ids.get('nobody yet'), hoursAgo(1000)]);
      await client.query(`INSERT INTO user_activity_days (day, user_id) SELECT $1::date, unnest($2::uuid[])`, ['1999-06-14', fans]);
      const order = posts(shown(await open(reads(reader))));
      expect(order[0]).toBe('friend');
      expect(order[4]).toBe('nobody yet');
      // Two grown-ups in twenty readers a day, twice that for a first post: once four have seen it, it stands on its own.
      await client.query(`UPDATE library_posts SET seen_by_adults = 4 WHERE id = $1`, [ids.get('nobody yet')]);
      expect(posts(shown(await open(reads(reader)))).slice(0, 6)).not.toContain('nobody yet');
    });

    it('is not moved by a gift', async () => {
      const reader = await person();
      const giver = await person();
      await post('given', { age: 73 });
      await post('newer', { age: 72 });
      const given = await client.query(
        `INSERT INTO gifts (from_user_id, to_user_id, sku, price, currency, post_type, post_id)
         SELECT $1, l.author_id, s.sku, 100, 'zer', 'library', l.id FROM library_posts l, (SELECT sku FROM shop_items ORDER BY sku LIMIT 1) s WHERE l.id = $2`,
        [giver, ids.get('given')],
      );
      expect(given.rowCount).toBe(1);
      expect(shown(await open(reads(reader)))).toEqual(['newer', 'given', 'END']);
    });

    it('takes what is normal from the last weeks’ posts, written and pictured apart', async () => {
      const fans = await people(30);
      await post('written', { views: 400 });
      await post('pictured', { views: 400, pictured: true });
      // From before the counting: more people acted on it than were counted seeing it.
      await post('older', { views: 1 });
      for (const f of fans) for (const kind of ['like', 'bookmark', 'repost'] as const) await act(kind, f, 'pictured');
      for (const f of fans.slice(0, 5)) await act('like', f, 'older');
      await client.query(`INSERT INTO user_activity_days (day, user_id) SELECT $1::date, unnest($2::uuid[])`, ['1999-06-14', [...fans, await person({ years: 14 })]]);
      const pulse = await planner.pulse(NOW);
      expect(pulse.normal.written).toBeCloseTo(50 / 600);
      expect(pulse.normal.pictured).toBeCloseTo((150 + 50) / 600);
      expect(pulse.dailyReaders).toBe(30);
      expect(pulse.postsPerDay).toBeCloseTo(3 / 7);
    });
  });

  describe('the tags a grown-up likes and turns down', () => {
    it('are read from what they did with others’ posts, each worth half as much a month later', async () => {
      const [reader, other] = await people(2);
      for (const name of ['liked', 'saved', 'answered']) await post(name, { tags: ['music'] });
      await post('mine', { by: reader, tags: ['food'] });
      await post('theirs', { tags: ['food'] });
      await post('off', { tags: ['sport', 'travel'] });
      for (const [name, tags] of [['song', ['music', 'art']], ['bread', ['food']], ['run', ['sport']], ['plain', []]] as const) await post(name, { tags: [...tags] });
      await act('like', reader!, 'liked');
      await act('bookmark', reader!, 'saved');
      await comment(reader!, 'answered');
      await comment(reader!, 'answered');
      await act('like', reader!, 'mine');
      await act('like', other!, 'theirs');
      await client.query(`UPDATE post_engagements SET created_at = $1`, [hoursAgo(1)]);
      await client.query(`UPDATE post_engagements SET created_at = $1 WHERE kind = 'bookmark'`, [hoursAgo(30 * 24)]);
      await client.query(`UPDATE library_comments SET created_at = $1`, [hoursAgo(1)]);
      await client.query(
        `INSERT INTO posts_not_interested (user_id, target_type, target_id, author_id, created_at) SELECT $1, 'library', id, author_id, $3 FROM library_posts WHERE id = $2`,
        [reader, ids.get('off'), hoursAgo(1)],
      );
      const found = new Map((await candidatesOf(reader!)).map((c) => [names.get(c.id), c]));
      // One heart, one save a month ago and one conversation, however long.
      expect(found.get('song')).toMatchObject({ likedTag: expect.closeTo(1 + 1 + 2, 1), turnedTag: 0 });
      expect(found.get('run')).toMatchObject({ likedTag: 0, turnedTag: expect.closeTo(1, 1) });
      expect(found.get('bread')).toMatchObject({ likedTag: 0, turnedTag: 0 });
      expect(found.get('plain')).toMatchObject({ likedTag: 0, turnedTag: 0 });
    });
  });

  describe('anyone not known to be a grown-up', () => {
    it('reads the newest first, however well anything was met and whoever wrote it', async () => {
      const teen = await person({ years: 15 });
      const unasked = await person({ years: null });
      const friend = await person();
      for (const who of [teen, unasked]) await befriend(who, friend);
      await post('friend', { by: friend, age: 90 });
      await post('loved', { age: 60, views: 10 });
      for (const f of await people(9)) await act('bookmark', f, 'loved');
      const chatty = await person();
      for (const age of [10, 20, 30]) await post(`chatty ${age}`, { by: chatty, age });
      const newestFirst = ['chatty 10', 'chatty 20', 'chatty 30', 'loved', 'friend', 'END'];
      for (const who of [teen, unasked]) {
        expect(shown(await open(reads(who)))).toEqual(newestFirst);
        expect(shown(await open(reads(who), { sort: 'foryou' }))).toEqual(newestFirst);
        expect(shown(await open(reads(who), { sort: 'newest' }))).toEqual(newestFirst);
      }
    });

    it('is shown nothing twice, and counts for nothing in a grown-up’s order', async () => {
      const teen = await person({ years: 15 });
      const grown = await person();
      await post('a', { age: 10 });
      await post('b', { age: 20 });
      expect(await mark(teen, 'a')).toBe(1);
      expect(shown(await open(reads(teen)))).toEqual(['b', 'END']);
      const row = async () => (await client.query<{ v: number; s: number }>(`SELECT view_count AS v, seen_by_adults AS s FROM library_posts WHERE id = $1`, [ids.get('a')])).rows[0];
      expect(await row()).toEqual({ v: 1, s: 0 });
      await mark(grown, 'a');
      expect(await row()).toEqual({ v: 2, s: 1 });
    });

    it('rests sooner', async () => {
      const [teen, grown] = [await person({ years: 15 }), await person()];
      for (let i = 0; i < 35; i++) await post(`p${i}`, { age: 60 + i });
      const rest = (pages: string[]) => posts(pages.slice(0, pages.indexOf('P'))).length;
      expect(rest(await readOn(reads(teen)))).toBe(PAUSE_AFTER_YOUNG);
      expect(rest(await readOn(reads(grown)))).toBe(PAUSE_AFTER);
    });

    it('has a wall that ends after a week where a country asks that', async () => {
      const teen = await person({ years: 14 });
      await post('new', { age: 24 });
      await post('last week', { age: 24 * 8 });
      expect(shown(await open(reads(teen)))).toEqual(['new', 'last week', 'END']);
      for (const sort of [undefined, 'popular', 'oldest'] as const) expect(shown(await open(reads(teen, { feedEnds: true }), { sort }))).toEqual(['new', 'END']);
    });
  });

  describe('whose posts it shows', () => {
    it('keeps every rule of the wall', async () => {
      const reader = await person();
      const [blocked, blocker, muted, teen, teenFriend] = [await person(), await person(), await person(), await person({ years: 15 }), await person({ years: 15 })];
      await befriend(reader, teenFriend);
      await post('fine');
      await post('by a teen', { by: teen });
      await post('by a teen friend', { by: teenFriend });
      await post('blocked', { by: blocked });
      await post('blocker', { by: blocker });
      await post('muted', { by: muted });
      await post('not for me');
      await post('taken down', { status: 'removed' });
      await post('held', { status: 'held' });
      await post('too old', { age: 24 * 15 });
      await client.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2), ($3, $1)`, [reader, blocked, blocker]);
      await client.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2)`, [reader, muted]);
      await client.query(
        `INSERT INTO posts_not_interested (user_id, target_type, target_id, author_id) SELECT $1, 'library', id, author_id FROM library_posts WHERE id = $2`,
        [reader, ids.get('not for me')],
      );
      expect(shown(await open(reads(reader)))).toEqual(['by a teen friend', 'fine', 'END']);
      expect((await open(null, { sort: 'newest' })).pages.flatMap((p) => (p.type === 'post' ? [names.get(p.post.id)] : []))).not.toContain('by a teen');
    });

    it('shows only what the people one follows wrote and one’s own on the Following side, in either order', async () => {
      const reader = await person();
      const friend = await person();
      const followed = await person();
      const follower = await person();
      await befriend(reader, friend);
      await follow(reader, followed);
      await follow(follower, reader);
      await post('stranger', { age: 1 });
      await post('follower', { by: follower, age: 1 });
      await post('followed', { by: followed, age: 1 });
      await post('friend new', { by: friend, age: 2 });
      await post('friend old', { by: friend, age: 24 * 20 });
      await post('mine', { by: reader, age: 0.5 });
      expect(posts(await readOn(reads(reader), { scope: 'following' })).sort()).toEqual(['followed', 'friend new', 'mine']);
      expect(posts(await readOn(reads(reader), { scope: 'following', sort: 'newest' }))).toEqual(['mine', 'followed', 'friend new', 'friend old']);
      expect(posts(await readOn(reads(reader), { scope: 'following', sort: 'popular' })).sort()).toEqual(['followed', 'friend new', 'friend old', 'mine']);
    });

    it('narrows to a half and a kind as the wall does', async () => {
      const reader = await person();
      await post('words');
      await post('poem', { type: 'poem' });
      await post('photo', { pictured: true, body: '' });
      expect(shown(await open(reads(reader), { kind: 'helbest' }))).toEqual(['poem', 'END']);
      expect(shown(await open(reads(reader), { section: 'dimen' }))).toEqual(['photo', 'END']);
      expect(await home.pages(reads(reader), { scope: 'all', section: 'dimen', kind: 'helbest', publicUrl: () => null, now: NOW })).toBeNull();
    });

    it('shows a reader their own post for an hour, until they have seen it', async () => {
      const reader = await person();
      await post('mine now', { by: reader, age: 0.5 });
      await post('mine before', { by: reader, age: 2 });
      expect(posts(await readOn(reads(reader)))).toEqual(['mine now']);
      await mark(reader, 'mine now');
      expect(posts(await readOn(reads(reader)))).toEqual([]);
      // Their own look at it is nobody’s view.
      expect((await client.query(`SELECT view_count, seen_by_adults FROM library_posts WHERE id = $1`, [ids.get('mine now')])).rows[0]).toEqual({ view_count: 0, seen_by_adults: 0 });
    });
  });

  describe('a friend’s repost', () => {
    const repost = async (who: string, name: string, hours: number): Promise<void> => {
      await client.query(`INSERT INTO post_engagements (user_id, target_type, target_id, kind, created_at) VALUES ($1, 'library', $2, 'repost', $3)`, [who, ids.get(name), hoursAgo(hours)]);
    };
    /** Who stands over each post Home shows, by name. */
    const over = async (reader: string, ask: Partial<HomeAsk> = {}): Promise<Record<string, { by: string[]; count: number }>> =>
      Object.fromEntries(
        (await open(reads(reader), ask)).pages.flatMap((p) =>
          p.type === 'post' && p.post.repostedBy ? [[names.get(p.post.id)!, { by: p.post.repostedBy.people.map((who) => who.id), count: p.post.repostedBy.count }]] : [],
        ),
      );

    it('brings a post in on both sides, however old, and says who passed it on', async () => {
      const [reader, zelal, baran] = await people(3);
      const [narin, dilovan] = await people(2);
      for (const friend of [zelal, baran, narin, dilovan]) await befriend(reader!, friend!);
      await post('old and loved', { age: 24 * 90 });
      await post('new', { age: 2 });
      await post('too old', { age: 24 * 90 });
      await repost(zelal!, 'old and loved', 1);
      expect(shown(await open(reads(reader!)))).toEqual(['old and loved', 'new', 'END']);
      expect(shown(await open(reads(reader!), { scope: 'following' }))).toEqual(['old and loved', 'END']);
      expect(await over(reader!)).toEqual({ 'old and loved': { by: [zelal], count: 1 } });

      await repost(narin!, 'old and loved', 5);
      await repost(baran!, 'old and loved', 0.5);
      await repost(dilovan!, 'old and loved', 9);
      expect(await over(reader!, { scope: 'following' })).toEqual({ 'old and loved': { by: [baran, zelal, narin], count: 4 } });
    });

    it('stands where it was reposted for whoever reads the newest first', async () => {
      const teen = await person({ years: 15 });
      const friend = await person();
      await befriend(teen, friend);
      await post('this morning', { age: 5 });
      await post('last week', { age: 24 * 7 });
      await post('yesterday', { age: 24 });
      await repost(friend, 'last week', 10);
      expect(shown(await open(reads(teen)))).toEqual(['this morning', 'last week', 'yesterday', 'END']);
    });

    it('is told to the reposter’s friends alone, and opens nothing its author keeps to theirs', async () => {
      const [reader, friend, stranger] = await people(3);
      const teen = await person({ years: 15 });
      await befriend(reader!, friend!);
      await befriend(friend!, teen);
      await post('by a teen', { by: teen, age: 3 });
      await post('fine', { age: 4 });
      await repost(friend!, 'by a teen', 1);
      await repost(stranger!, 'fine', 1);
      expect(shown(await open(reads(reader!)))).toEqual(['fine', 'END']);
      expect(await over(reader!)).toEqual({});
      expect(await over(teen)).toEqual({});
    });

    it('comes from nobody the reader muted or wants less from, no author passing on their own, and nobody the author blocked', async () => {
      const reader = await person();
      const [muted, less, author, cut, banned] = await people(5);
      for (const friend of [muted, less, author, cut, banned]) await befriend(reader, friend!);
      await client.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2)`, [reader, muted]);
      await client.query(`INSERT INTO less_from (user_id, author_id) VALUES ($1, $2)`, [reader, less]);
      await client.query(`UPDATE users SET banned_at = now() WHERE id = $1`, [banned]);
      for (const name of ['one', 'two', 'four', 'five']) await post(name, { age: 24 * 30 });
      await post('three', { by: author, age: 24 * 30 });
      await client.query(`INSERT INTO blocks (blocker_id, blocked_id) SELECT author_id, $1 FROM library_posts WHERE id = $2`, [cut, ids.get('four')]);
      await repost(muted!, 'one', 1);
      await repost(less!, 'two', 1);
      await repost(author!, 'three', 1);
      await repost(cut!, 'four', 1);
      await repost(banned!, 'five', 1);
      expect(shown(await open(reads(reader))).at(-1)).toBe('END');
      expect(posts(shown(await open(reads(reader))))).toEqual([]);
    });

    it('shows a post once, leaves the reader’s own alone, and goes when it is taken back', async () => {
      const [reader, friend] = await people(2);
      await befriend(reader!, friend!);
      await post('mine', { by: reader, age: 24 * 3 });
      await post('met before', { age: 24 * 20 });
      await post('passed on', { age: 24 * 20 });
      for (const name of ['mine', 'met before', 'passed on']) await repost(friend!, name, 1);
      await seen.mark(reader!, [`library:${ids.get('met before')}`]);
      expect(shown(await open(reads(reader!)))).toEqual(['passed on', 'END']);
      await client.query(`DELETE FROM post_engagements WHERE user_id = $1`, [friend]);
      expect(posts(shown(await open(reads(reader!))))).toEqual([]);
    });

    it('lets nobody fill Home by passing on', async () => {
      const [reader, friend] = await people(2);
      await befriend(reader!, friend!);
      for (let i = 0; i < 24; i++) await post(`old ${i}`, { age: 24 * 40 });
      for (let i = 0; i < 24; i++) await repost(friend!, `old ${i}`, i + 1);
      for (let i = 0; i < 8; i++) await post(`new ${i}`, { age: 3 + i });
      const all = posts(await readOn(reads(reader!)));
      expect(all.filter((name) => name.startsWith('old'))).toHaveLength(20);
      // Between two of them stand others for as long as there are any.
      expect(all.slice(0, 8).filter((name) => name.startsWith('old'))).toHaveLength(1);
    });
  });

  describe('its pages', () => {
    const lots = async (n: number): Promise<void> => {
      for (let i = 0; i < n; i++) await post(`p${i}`, { age: 60 + i, type: ['gotin', 'poem', 'story'][i % 3] });
    };

    it('shows every post once, with pages from Hevalo and a rest between, and then says it was all', async () => {
      const reader = await person();
      await lots(40);
      const all = await readOn(reads(reader));
      expect(new Set(posts(all)).size).toBe(40);
      expect(posts(all)).toHaveLength(40);
      expect(all.map((p) => (posts([p]).length ? '.' : p)).join('')).toBe('........L........L........L......P.L.....L....END');
    });

    it('goes on where it was while posts are seen, met and written', async () => {
      const reader = await person();
      await lots(30);
      const plan = posts(await readOn(reads(reader)));
      const live = posts(
        await readOn(reads(reader), {}, async (answer, turn) => {
          // The phone tells of what it showed a while later; hearts arrive for posts still to come, and a new one is written.
          const told = answer.pages.flatMap((p) => (p.type === 'post' ? [p.key] : []));
          await seen.mark(reader, told.slice(0, -2));
          for (const f of await people(2)) await act('like', f, plan.at(-1)!);
          if (turn === 0) await post('written meanwhile', { age: 0.1 });
        }),
      );
      expect(live).toEqual([...plan, 'written meanwhile']);
    });

    it('does not show again what was flicked past, though the phone never told of it', async () => {
      const reader = await person();
      await lots(130);
      const all = posts(await readOn(reads(reader)));
      expect(all).toHaveLength(130);
      expect(new Set(all).size).toBe(130);
    }, 30_000);

    it('leaves out what was taken down, muted or seen elsewhere since, and still fills its pages', async () => {
      const reader = await person();
      await lots(40);
      const plan = posts(await readOn(reads(reader)));
      const first = await open(reads(reader));
      const [down, muted, elsewhere] = plan.slice(HOME_FIRST_PAGES);
      await client.query(`UPDATE library_posts SET status = 'removed' WHERE id = $1`, [ids.get(down!)]);
      await client.query(`INSERT INTO muted_users (user_id, muted_id) SELECT $1, author_id FROM library_posts WHERE id = $2`, [reader, ids.get(muted!)]);
      await mark(reader, elsewhere!);
      const second = await open(reads(reader), { cursor: first.next! });
      expect(second.pages).toHaveLength(HOME_PAGES);
      expect(posts(shown(second))).toEqual(plan.slice(HOME_FIRST_PAGES + 3, HOME_FIRST_PAGES + 3 + 10));
    });

    it('keeps a stranger away for a day after a post of theirs was turned down, on the very next pages', async () => {
      const [reader, friend, teen] = [await person(), await person(), await person({ years: 15 })];
      await befriend(reader, friend);
      await lots(24);
      const [author, other] = [await person(), await person()];
      await post('theirs', { by: author, age: 61 });
      await post('theirs too', { by: author, age: 95 });
      await post('the friend’s', { by: friend, age: 62 });
      await post('the friend’s too', { by: friend, age: 96 });
      await post('somebody’s', { by: other, age: 97 });
      const first = await open(reads(reader));
      const refuse = (who: string, name: string) =>
        client.query(
          `INSERT INTO posts_not_interested (user_id, target_type, target_id, author_id, created_at) SELECT $1, 'library', id, author_id, $3 FROM library_posts WHERE id = $2`,
          [who, ids.get(name), NOW],
        );
      for (const name of ['theirs', 'the friend’s']) await refuse(reader, name);
      await refuse(teen, 'theirs');
      const rest: string[] = [];
      for (let cursor = first.next; cursor; ) {
        const answer = await open(reads(reader), { cursor });
        rest.push(...posts(shown(answer)));
        cursor = answer.next;
      }
      expect(rest).toEqual(expect.arrayContaining(['the friend’s too', 'somebody’s']));
      expect(rest).not.toContain('theirs too');
      // A day later they may come again, as often as the marks leave them.
      const candidate = (await planner.candidates({ section: 'all', dbType: null, followed: false, ranked: true, readerId: reader, days: 14, now: new Date(NOW.getTime() + 25 * 3_600_000) }, [])).find(
        (c) => c.id === ids.get('theirs too'),
      );
      expect(candidate).toMatchObject({ less: false, turnedAuthor: expect.closeTo(0.976, 2), turnedKind: expect.any(Number) });
      // Whoever’s Home is in order of time has that one post taken off and nothing more.
      expect(posts(await readOn(reads(teen)))).toContain('theirs too');
    });

    it('ends with two pages from Hevalo for who has seen everything', async () => {
      const reader = await person();
      await lots(3);
      expect(await mark(reader, 'p0', 'p1', 'p2')).toBe(3);
      const answer = await open(reads(reader));
      expect(shown(answer)).toEqual(['L', 'L', 'END']);
      expect(answer.next).toBeNull();
      expect(new Set(answer.pages.flatMap((p) => (p.type === 'learn' ? [p.learn.type] : [])))).toEqual(new Set(['proverb', 'riddle']));
      // Seen posts stay on a wall the reader put in an order themselves.
      expect(shown(await open(reads(reader), { sort: 'newest' }))).toEqual(['p0', 'p1', 'p2', 'END']);
    });

    it('shows a post again to nobody for as long as it could come', async () => {
      const reader = await person();
      await lots(2);
      await mark(reader, 'p0', 'p1');
      await client.query(`UPDATE home_seen SET day = $2::date WHERE user_id = $1`, [reader, '1999-06-01']);
      expect(posts(shown(await open(reads(reader))))).toEqual([]);
    });

    it('gives another order the wall’s own pages, the lessons and rests between them', async () => {
      const reader = await person();
      await lots(40);
      await act('like', reader, 'p17');
      await mark(reader, 'p0');
      const oldest = await readOn(reads(reader), { sort: 'popular', period: 'month' });
      expect(posts(oldest)[0]).toBe('p17');
      expect(new Set(posts(oldest)).size).toBe(40);
      expect(oldest.slice(0, 9).at(-1)).toBe('L');
      expect(oldest.indexOf('P')).toBe(30 + 3);
      expect(oldest.at(-1)).toBe('END');
    });

    it('refuses a cursor made for another Home', async () => {
      const reader = await person();
      await lots(20);
      const { next } = await open(reads(reader));
      for (const [who, ask] of [[reads(reader), { sort: 'newest' }], [null, {}]] as const) {
        await expect(open(who, { ...ask, cursor: next! })).rejects.toMatchObject({ code: 'BAD_CURSOR', statusCode: 400 });
      }
      await expect(open(reads(reader), { cursor: 'x' })).rejects.toMatchObject({ code: 'BAD_CURSOR' });
    });
  });

  describe('a visitor', () => {
    it('reads the wall newest first with no record of them, signed out or as a guest', async () => {
      for (let i = 0; i < 25; i++) await post(`p${i}`, { age: 60 + i });
      const guest = await person({ guest: true, years: null });
      for (const who of [null, reads(guest, { guest: true })]) {
        let pages: string[] = [];
        let cursor: string | undefined;
        for (let turn = 0; turn < 3; turn++) {
          const answer = await open(who, { cursor });
          pages = [...pages, ...shown(answer)];
          cursor = answer.next!;
        }
        expect(posts(pages).slice(0, 25)).toEqual(Array.from({ length: 25 }, (_, i) => `p${i}`));
        expect(pages.indexOf('P')).toBe(PAUSE_AFTER_YOUNG + 2);
      }
    });
  });

  describe('what a page holds', () => {
    it('sends a post as the wall does, with its words as its page sets them', async () => {
      const reader = await person();
      const poem = 'Çiya bilind e\n\n\n\nba   sar e\n';
      await post('poem', { type: 'poem', body: poem });
      await post('long', { body: 'peyv '.repeat(400), age: 73 });
      const pages = (await open(reads(reader))).pages.flatMap((p) => (p.type === 'post' ? [p.post] : []));
      expect(pages[0]).toMatchObject({ title: 'Nav', excerpt: 'Çiya bilind e ba sar e', words: { text: 'Çiya bilind e\n\nba sar e', goesOn: false } });
      expect(pages[1]!.words.goesOn).toBe(true);
      expect([...pages[1]!.words.text!].length).toBeLessThanOrEqual(PAGE_TEXT_CHARS);
      const { words, ...card } = pages[0]!;
      expect(words).toBeDefined();
      expect(card).toEqual((await new FeedService(db).page(reader, { now: NOW, limit: 1, sort: 'newest' }))!.items[0]);
    });

    it('teaches in the reader’s own written form', async () => {
      await seedLore(client as unknown as pg.Pool, `hm${suffix}`, 2, 'ckb');
      const learnt = async (reader: HomeReader | null, ask: Partial<HomeAsk> = {}) =>
        (await open(reader, ask)).pages.flatMap((p) => (p.type === 'learn' ? [p.learn] : []));
      const soranî = await learnt(reads(await person({ dialect: 'ckb' })), { dialect: 'kmr' });
      expect(soranî.map((l) => l.dialect)).toEqual(['ckb', 'ckb']);
      expect((await learnt(reads(await person({ dialect: 'unsure' })))).map((l) => l.dialect)).toEqual(['kmr', 'kmr']);
      // An empty wall gives a visitor the same.
      await client.query(`UPDATE library_posts SET status = 'draft'`);
      expect((await learnt(null, { dialect: 'ckb' })).map((l) => l.dialect)).toEqual(['ckb', 'ckb']);
      const [one, two] = await learnt(null);
      const [proverb, riddle] = one!.type === 'proverb' ? [one, two] : [two, one];
      expect(proverb).toEqual({
        type: 'proverb', slug: expect.stringContaining('kmr-'), dialect: 'kmr', text: 'Peyveke xweş.', translations: { en: { translation: 'A kind word.', meaning: 'Words can warm.' } },
      });
      expect(riddle).toEqual({
        type: 'riddle', slug: expect.stringContaining('kmr-'), dialect: 'kmr', question: 'Peyveke xweş?', answer: 'Peyveke xweş', translations: { en: { question: 'What is it?', answer: 'a word' } },
      });
    });

    it('goes on with the day’s lessons on a second visit', async () => {
      const lessons = async (reader: string) => (await open(reads(reader))).pages.flatMap((p) => (p.type === 'learn' ? [p.learn.slug] : []));
      const reader = await person();
      const first = await lessons(reader);
      // Seventeen posts earlier today, and so two lessons.
      await client.query(`INSERT INTO home_seen (user_id, day, posts, added) SELECT $1, '1999-06-15', ARRAY(SELECT gen_random_uuid() FROM generate_series(1, 17)), 17`, [reader]);
      const second = await lessons(reader);
      expect(new Set([...first, ...second]).size).toBe(4);
    });

    it('does with posts alone where there is nothing to teach', async () => {
      await client.query(`UPDATE game_content SET status = 'archived' WHERE kind IN ('proverb', 'riddle')`);
      const reader = await person();
      for (let i = 0; i < 20; i++) await post(`p${i}`, { age: 60 + i });
      const pages = await readOn(reads(reader));
      expect(pages).toHaveLength(21);
      expect(pages.at(-1)).toBe('END');
    });
  });

  describe('the Community grid', () => {
    const GRID: Partial<HomeAsk> = { scope: 'community' };
    /** Every post of the grid, answer by answer, and how it ends. */
    async function grid(reader: HomeReader | null, ask: Partial<HomeAsk> = {}): Promise<{ names: string[]; answers: number[]; kinds?: string[] }> {
      const names: string[] = [];
      const answers: number[] = [];
      let kinds: string[] | undefined;
      let cursor: string | undefined;
      do {
        const answer = await open(reader, { ...GRID, ...ask, cursor });
        if (!cursor) kinds = answer.kinds;
        else expect(answer.kinds).toBeUndefined();
        answers.push(posts(shown(answer)).length);
        names.push(...shown(answer));
        cursor = answer.next ?? undefined;
      } while (cursor);
      return { names, answers, kinds };
    }

    it('shows a grown-up what was met well over the last weeks, seen or not, and ends', async () => {
      const [reader, ...fans] = await people(13);
      for (let i = 0; i < 22; i++) await post(`p${i}`, { age: 24 + i, views: 60 });
      await post('loved', { age: 24 * 12, views: 60 });
      for (const fan of fans) await act('like', fan, 'loved');
      await mark(reader!, 'p0');
      const got = await grid(reads(reader!));
      expect(got.answers).toEqual([COMMUNITY_POSTS, 23 - COMMUNITY_POSTS]);
      expect(got.names.at(-1)).toBe('END');
      expect(new Set(got.names).size).toBe(24);
      expect(got.names.indexOf('loved')).toBeLessThan(4);
      // Home has shown it, so it stands far back, but it is there to be found.
      expect(got.names.indexOf('p0')).toBeGreaterThan(18);
    });

    it('leaves out whom and what the reader turned down, at once and on every answer', async () => {
      const [reader, muted, less, stranger, blocked] = await people(5);
      await post('muted', { by: muted });
      await post('less', { by: less });
      await post('turned', { by: stranger, type: 'story' });
      await post('same', { by: stranger });
      await post('blocked', { by: blocked });
      for (let i = 0; i < 20; i++) await post(`p${i}`);
      await client.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2)`, [reader, muted]);
      await client.query(`INSERT INTO less_from (user_id, author_id) VALUES ($1, $2)`, [reader, less]);
      await client.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [blocked, reader]);
      await client.query(
        `INSERT INTO posts_not_interested (user_id, target_type, target_id, author_id, created_at) VALUES ($1, 'library', $2, $3, $4)`,
        [reader, ids.get('turned'), stranger, hoursAgo(1)],
      );
      const got = await grid(reads(reader!));
      expect(posts(got.names).sort()).toEqual(Array.from({ length: 20 }, (_, i) => `p${i}`).sort());

      // Somebody muted between two answers is gone from the second.
      const first = await open(reads(reader!), GRID);
      const later = posts(await grid(reads(reader!)).then((g) => g.names));
      const next = later.find((name) => !shown(first).includes(name))!;
      await client.query(`INSERT INTO muted_users (user_id, muted_id) SELECT $1, author_id FROM library_posts WHERE id = $2`, [reader, ids.get(next)]);
      const second = await open(reads(reader!), { ...GRID, cursor: first.next! });
      expect(shown(second)).not.toContain(next);
    });

    it('never shows a grown-up what a minor wrote, unless they are friends', async () => {
      const [reader] = await people(1);
      const [teen, friend] = await people(2, { years: 15 });
      await befriend(reader!, friend!);
      await post('teen', { by: teen });
      await post('friend', { by: friend });
      await post('open');
      expect(posts((await grid(reads(reader!))).names).sort()).toEqual(['friend', 'open']);
      expect(posts((await grid(null)).names)).toEqual(['open']);
    });

    it('is newest first for anyone not known to be a grown-up, whatever others did with it', async () => {
      const fans = await people(8);
      for (let i = 0; i < 6; i++) await post(`p${i}`, { age: 10 + i, views: 60 });
      for (const fan of fans) await act('like', fan, 'p5');
      const newest = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'END'];
      const teen = await person({ years: 15 });
      expect((await grid(reads(teen))).names).toEqual(newest);
      expect((await grid(reads(await person({ years: null })))).names).toEqual(newest);
      expect((await grid(null)).names).toEqual(newest);
      // A grown-up who asks for the newest gets the same.
      expect((await grid(reads(fans[0]!), { sort: 'newest' })).names).toEqual(newest);
      // Where the law wants a wall with an end, it ends with the last days.
      await post('old', { age: 24 * 40 });
      expect((await grid(reads(teen, { feedEnds: true }))).names).toEqual(newest);
      expect((await grid(reads(teen))).names).toContain('old');
    });

    it('is narrowed to one kind, and says which kinds there is enough of', async () => {
      const reader = await person();
      for (let i = 0; i < 6; i++) await post(`poem${i}`, { type: 'poem' });
      for (let i = 0; i < 7; i++) await post(`pic${i}`, { pictured: true });
      for (let i = 0; i < 5; i++) await post(`story${i}`, { type: 'story' });
      const all = await grid(reads(reader));
      expect(all.kinds).toEqual(['wene', 'helbest']);
      const poems = await grid(reads(reader), { section: 'gotin', kind: 'helbest' });
      expect(posts(poems.names).sort()).toEqual(['poem0', 'poem1', 'poem2', 'poem3', 'poem4', 'poem5']);
      expect(posts((await grid(reads(reader), { section: 'dimen', kind: 'all' })).names)).toHaveLength(7);
    });

    it('is narrowed to one tag for everybody, and says which tags there is enough of', async () => {
      const reader = await person();
      const songs = Array.from({ length: 20 }, (_, i) => `song${i}`);
      for (const [i, name] of songs.entries()) await post(name, { tags: i % 2 ? ['music'] : ['celebration', 'music'], age: 20 + i });
      for (let i = 0; i < 5; i++) await post(`bread${i}`, { tags: ['food'] });
      await post('plain');
      const first = await open(reads(reader), GRID);
      expect(first.tags).toEqual(['music', 'celebration']);
      const music = await grid(reads(reader), { tag: 'music' });
      expect(posts(music.names).sort()).toEqual([...songs].sort());
      expect(music.answers).toEqual([COMMUNITY_POSTS, 20 - COMMUNITY_POSTS]);
      // Newest first for who is not known to be a grown-up, and for who asks for it, page after page.
      expect((await grid(reads(await person({ years: 15 })), { tag: 'music' })).names).toEqual([...songs, 'END']);
      expect((await grid(reads(reader), { tag: 'music', sort: 'newest' })).names).toEqual([...songs, 'END']);
      expect((await grid(null, { tag: 'food' })).names).toHaveLength(6);
      expect((await open(null, { ...GRID, tag: 'music' })).pages[0]).toMatchObject({ post: { tags: ['celebration', 'music'] } });
      expect((await grid(reads(reader), { tag: 'sport' })).names).toEqual(['END']);
    });

    it('finds a post written as a poem under Poems, beside those that carry the tag', async () => {
      const reader = await person();
      for (let i = 0; i < 5; i++) await post(`verse${i}`, { type: 'poem', age: 10 + i });
      await post('tagged', { tags: ['poem'], age: 20 });
      await post('plain');
      expect((await open(reads(reader), GRID)).tags).toEqual(['poem']);
      const poems = ['verse0', 'verse1', 'verse2', 'verse3', 'verse4', 'tagged'];
      expect(posts((await grid(reads(reader), { tag: 'poem' })).names).sort()).toEqual([...poems].sort());
      expect((await grid(reads(await person({ years: 15 })), { tag: 'poem' })).names).toEqual([...poems, 'END']);
    });

    it('goes on only from a cursor of its own kind', async () => {
      const reader = await person();
      for (let i = 0; i < 20; i++) await post(`p${i}`);
      const { next } = await open(reads(reader), GRID);
      await expect(open(reads(reader), { ...GRID, sort: 'newest', cursor: next! })).rejects.toMatchObject({ code: 'BAD_CURSOR' });
    });

    it('is empty and at its end where nobody has written', async () => {
      expect(await grid(reads(await person()))).toMatchObject({ names: ['END'], kinds: [] });
    });
  });

  /** What the order is worked out from, as read for this reader. */
  const candidatesOf = (reader: string) => planner.candidates({ section: 'all', dbType: null, followed: false, ranked: true, readerId: reader, days: 14, now: NOW }, []);
});
