/**
 * Slideshows on written posts, end to end against real Postgres with an in-memory bucket and a stub checker: ten
 * pictures for everyone and thirty with Hevalo+ (kept when it ends), every picture's owner, order and single use, a post
 * shown to others only once each picture is cleared or taken down, pictures taken down later dropping out, the day's
 * checks set aside all or none, and every picture in an export, an erased account and a ban's takedown.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import sharp from 'sharp';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { FeedService } from '../feed/service.js';
import { GdprService } from '../gdpr/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { memoryStorage, seedPictureUpload } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface Media {
  mediaKey: string;
  url: string | null;
  state?: string;
}

/** A picture of its own colour, so every upload stores different bytes. */
let shade = Math.floor(Math.random() * 100_000);
const photo = async (): Promise<Buffer> => {
  shade++;
  return sharp({ create: { width: 640, height: 420, channels: 3, background: { r: (shade * 37) % 256, g: (shade * 91) % 256, b: (shade * 53) % 256 } } })
    .composite([{ input: Buffer.from(`<svg width="200" height="120"><circle cx="${40 + (shade % 100)}" cy="60" r="40" fill="#fff"/></svg>`), left: 60, top: 60 }])
    .png()
    .toBuffer();
};

describe.skipIf(!DATABASE_URL)('slideshows on posts (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  const storage = memoryStorage();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'ssw', 176);
  const people: Person[] = [];
  let mod: Person;
  let second: Person;
  const seeded = `image-post/ssw-${kit.suffix}-`;
  let k = 0;

  const person = async (tag: string): Promise<Person> => {
    const p = await kit.person(tag);
    people.push(p);
    return p;
  };
  /** Hevalo+ until a month from now, or ended yesterday. */
  const plus = (who: Person, on: boolean) =>
    pool.query(`UPDATE users SET premium_until = now() + ($2::text)::interval WHERE id = $1`, [who.id, on ? '30 days' : '-1 day']);
  /** Uploads as the upload step leaves them, cleared. */
  const uploads = async (who: Person, n: number): Promise<string[]> => {
    const keys: string[] = [];
    for (let i = 0; i < n; i++) keys.push(await seedPictureUpload(pool, `${seeded}${++k}.webp`, who.id));
    return keys;
  };
  /** A real upload through the check; `held` has the stub find something a person must look at. */
  const upload = async (who: Person, held = false): Promise<string> => {
    if (held) stub.queue({ suggestive: 'possible' });
    const res = await app.inject({
      method: 'POST',
      url: '/images/upload',
      headers: { authorization: `Bearer ${who.token}`, 'content-type': 'image/png' },
      payload: await photo(),
      remoteAddress: kit.ip(),
    });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().review).toBe(held ? 'held' : 'clear');
    return res.json().imageMediaId as string;
  };
  const post = (who: Person, keys: string[], body = '') =>
    kit.call('POST', '/library/posts', who.token, { body, media: keys.map((mediaKey) => ({ mediaKey })) });
  const edit = (who: Person, id: string, keys: string[]) =>
    kit.call('PATCH', `/library/posts/${id}`, who.token, { media: keys.map((mediaKey) => ({ mediaKey })) });
  const read = (id: string, who: Person | null) => kit.call('GET', `/library/posts/${id}`, who?.token ?? null);
  const keysOf = (media: Media[]): string[] => media.map((m) => m.mediaKey);
  const claimed = async (keys: string[]): Promise<number> =>
    (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM media_uploads WHERE key = ANY($1) AND confirmed_at IS NOT NULL`, [keys])).rows[0]!.n;
  const status = async (id: string): Promise<string> =>
    (await pool.query<{ status: string }>(`SELECT status FROM library_posts WHERE id = $1`, [id])).rows[0]!.status;
  const caseOf = async (key: string): Promise<string> =>
    (
      await pool.query<{ id: string }>(
        `SELECT id FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = $1 ORDER BY created_at DESC LIMIT 1`,
        [key],
      )
    ).rows[0]!.id;
  const decide = async (key: string, decision: 'approve' | 'remove') => {
    const res = await kit.call(
      'POST',
      `/admin/pictures/${await caseOf(key)}/decide`,
      mod.token,
      decision === 'approve' ? { decision } : { decision, policy: 'violence' },
    );
    expect(res.statusCode, res.body).toBe(200);
  };
  /** Three reporters whose accounts are old enough to count, reporting a post about violence. */
  const report = async (postId: string) => {
    const reporters = [await person(`r${++k}a`), await person(`r${k}b`), await person(`r${k}c`)];
    await pool.query(`UPDATE users SET created_at = now() - interval '3 days' WHERE id = ANY($1::uuid[])`, [reporters.map((r) => r.id)]);
    for (const r of reporters) {
      const filed = await kit.call('POST', '/reports', r.token, { targetType: 'library_post', targetId: postId, category: 'violence' });
      expect(filed.statusCode, filed.body).toBeLessThan(300);
    }
  };
  /** Checks this person's account made today, as Postgres counts them when there is no Redis. */
  const checkedToday = (who: Person, n: number) =>
    pool.query(
      `INSERT INTO image_scans (media_key, surface, action, model_version, uploader_id, checked_by, status)
       SELECT $2 || g || '.webp', 'post', 'allow', 'test', $1, 'auto', 'clear' FROM generate_series(1, $3::int) g`,
      [who.id, `${seeded}scan-${who.id}-`, n],
    );

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: stub, moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    mod = await kit.admin('mod', ['moderator']);
    second = await kit.admin('mod2', ['moderator']);
    people.push(mod, second);
  });

  afterAll(async () => {
    const ids = people.map((p) => p.id);
    const keys = (await pool.query<{ key: string }>(`SELECT key FROM media_uploads WHERE uploader_id = ANY($1::uuid[])`, [ids])).rows.map((r) => r.key);
    await pool.query(`DELETE FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = ANY($1::text[])`, [keys]);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM image_scans WHERE media_key = ANY($1::text[]) OR uploader_id = ANY($2::uuid[])`, [keys, ids]);
    await pool.query(`DELETE FROM reports WHERE reporter_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM appeals WHERE user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM sanctions WHERE user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key = ANY($1::text[]) OR key LIKE $2`, [keys, `${seeded}%`]);
    await pool.end();
    await app.close();
  });

  it('lets everyone post a slideshow of ten pictures and someone with Hevalo+ thirty, in order', async () => {
    const free = await person('free');
    const keys = await uploads(free, 11);
    const eleven = await post(free, keys);
    expect([eleven.statusCode, eleven.json().code, eleven.json().max]).toEqual([422, 'TOO_MANY_PICTURES', 10]);
    expect(await claimed(keys)).toBe(0);
    expect((await post(free, keys.slice(0, 10))).statusCode).toBe(201);

    const member = await person('member');
    const reader = await person('memberreader');
    await plus(member, true);
    const many = await uploads(member, 31);
    const over = await post(member, many);
    expect([over.statusCode, over.json().code, over.json().max]).toEqual([422, 'TOO_MANY_PICTURES', 30]);
    expect(await claimed(many)).toBe(0);
    const thirty = await post(member, many.slice(0, 30), 'Rêwîtiya me');
    expect(thirty.statusCode, thirty.body).toBe(201);
    const id = thirty.json().id as string;

    // read back by someone else in the order posted, on its page and on the wall
    const theirs = (await read(id, reader)).json();
    expect(keysOf(theirs.media)).toEqual(many.slice(0, 30));
    expect(theirs.media[0]).not.toHaveProperty('state');
    const wall = await new FeedService(pool).byAuthor(member.id, { viewerId: reader.id, publicUrl: (key) => `https://cdn.test/${key}` });
    const card = wall.find((i) => i.id === id)!;
    expect(card.images.map((i) => i.url)).toEqual(many.slice(0, 30).map((key) => `https://cdn.test/${key}`));
    expect(card.imageUrl).toBe(card.images[0]!.url);
  });

  it('keeps a slideshow made with Hevalo+ when it ends, and holds the next one to ten', async () => {
    const member = await person('lapsed');
    const reader = await person('lapsedreader');
    await plus(member, true);
    const keys = await uploads(member, 25);
    const made = await post(member, keys);
    expect(made.statusCode).toBe(201);
    const id = made.json().id as string;
    await plus(member, false);

    expect(keysOf((await read(id, reader)).json().media)).toHaveLength(25);
    // reordering and trimming what it has is fine; growing past it is not
    const reversed = keys.slice().reverse();
    const reordered = await edit(member, id, reversed);
    expect(reordered.statusCode, reordered.body).toBe(200);
    expect(keysOf(reordered.json().media)).toEqual(reversed);
    const [extra] = await uploads(member, 1);
    const grown = await edit(member, id, [...reversed, extra!]);
    expect([grown.statusCode, grown.json().code, grown.json().max]).toEqual([422, 'TOO_MANY_PICTURES', 25]);
    expect(await claimed([extra!])).toBe(0);
    expect((await edit(member, id, reversed.slice(0, 24))).json().media).toHaveLength(24);

    const next = await post(member, await uploads(member, 11));
    expect([next.statusCode, next.json().max]).toEqual([422, 10]);
  });

  it('takes only the author’s own unused uploads, each once and on one post', async () => {
    const me = await person('owner');
    const other = await person('notowner');
    const mine = await uploads(me, 3);
    const [theirs] = await uploads(other, 1);

    const foreign = await post(me, [mine[0]!, theirs!]);
    expect([foreign.statusCode, foreign.json().code, foreign.json().mediaKey]).toEqual([422, 'INVALID_MEDIA', theirs]);
    const twice = await post(me, [mine[0]!, mine[1]!, mine[0]!]);
    expect([twice.statusCode, twice.json().code]).toEqual([422, 'MEDIA_IN_USE']);
    expect(await claimed(mine)).toBe(0);

    expect((await post(me, mine)).statusCode).toBe(201);
    const again = await post(me, [mine[2]!]);
    expect([again.statusCode, again.json().code]).toEqual([422, 'MEDIA_IN_USE']);
    expect((await post(other, [mine[1]!])).json().code).toBe('INVALID_MEDIA');
  });

  it('shows a slideshow to others only once each picture is cleared or taken down, and its author where each stands', async () => {
    const author = await person('held');
    const reader = await person('heldreader');
    const a = await upload(author);
    const b = await upload(author, true);
    const c = await upload(author, true);
    const made = await post(author, [a, b, c], 'Sê wêne');
    expect(made.statusCode, made.body).toBe(201);
    expect(made.json()).toMatchObject({ status: 'held', review: 'held' });
    expect(made.json().media.map((m: Media) => m.state)).toEqual(['clear', 'held', 'held']);
    const id = made.json().id as string;
    expect((await read(id, reader)).statusCode).toBe(404);
    expect((await read(id, null)).statusCode).toBe(404);

    // one approved, one still waiting: nobody else sees it yet
    await decide(b, 'approve');
    expect(await status(id)).toBe('held');
    expect((await read(id, reader)).statusCode).toBe(404);

    // the last one taken down: it goes up without it, and its author is told where each stands
    await decide(c, 'remove');
    expect(await status(id)).toBe('published');
    const theirs = (await read(id, reader)).json();
    expect(keysOf(theirs.media)).toEqual([a, b]);
    const mine = (await read(id, author)).json();
    expect(mine.media.map((m: Media) => [m.mediaKey, m.state])).toEqual([
      [a, 'clear'],
      [b, 'clear'],
      [c, 'removed'],
    ]);
    expect(mine.media[2].url).toBeNull();
    const wall = await new FeedService(pool).byAuthor(author.id, { viewerId: reader.id, publicUrl: (key) => `https://cdn.test/${key}` });
    expect(wall.find((i) => i.id === id)!.images).toHaveLength(2);

    // an edit cannot let the taken-down picture go, since the appeal needs it
    const edited = await edit(author, id, [b, a]);
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json().media.map((m: Media) => [m.mediaKey, m.state])).toEqual([
      [b, 'clear'],
      [a, 'clear'],
      [c, 'removed'],
    ]);

    // the same removal and appeal as any picture: overturned, it is back in the slideshow
    const sanction = (await pool.query<{ id: string }>(`SELECT id FROM sanctions WHERE user_id = $1 AND kind = 'content_removal'`, [author.id])).rows[0]!;
    const appeal = await kit.call('POST', '/me/appeals', author.token, { sanctionId: sanction.id, text: 'It is a film still.' });
    expect(appeal.statusCode, appeal.body).toBe(201);
    const overturned = await kit.call('POST', `/admin/appeals/${appeal.json().id}/decide`, second.token, { outcome: 'overturned', note: 'Fine.' });
    expect(overturned.statusCode, overturned.body).toBe(200);
    expect(keysOf((await read(id, reader)).json().media)).toEqual([b, a, c]);
  });

  it('drops a picture taken down after reports out of the slideshow, and takes the post down with the last one', async () => {
    const author = await person('reported');
    const reader = await person('reportedreader');
    const [a, b, c] = [await upload(author), await upload(author), await upload(author)];
    const id = (await post(author, [a, b, c], 'Li çiyê')).json().id as string;
    await report(id);
    // every picture is hidden until a person decides
    expect(await status(id)).toBe('held');
    expect((await read(id, reader)).statusCode).toBe(404);
    await decide(a, 'remove');
    await decide(b, 'approve');
    expect(await status(id)).toBe('held');
    await decide(c, 'approve');
    expect(await status(id)).toBe('published');
    expect(keysOf((await read(id, reader)).json().media)).toEqual([b, c]);

    const [d, e] = [await upload(author), await upload(author)];
    const gone = (await post(author, [d, e])).json().id as string;
    await report(gone);
    await decide(d, 'remove');
    expect(await status(gone)).toBe('held');
    await decide(e, 'remove');
    expect(await status(gone)).toBe('removed');
    expect((await read(gone, author)).statusCode).toBe(404);
  });

  it('refuses a slideshow asking for more checks than are left today, whole, with how many are left', async () => {
    const free = await person('checks');
    await checkedToday(free, 97);
    const over = await kit.call('POST', '/images/checks', free.token, { count: 5 });
    expect(over.statusCode).toBe(429);
    expect(over.json()).toMatchObject({ code: 'RATE_LIMITED', details: { left: 3, limit: 100 } });
    expect(Number(over.headers['retry-after'])).toBeGreaterThan(0);
    expect((await kit.call('POST', '/images/checks', free.token, { count: 3 })).json()).toEqual({ left: 0, limit: 100 });
    // and the uploads themselves stop at the limit
    await checkedToday(free, 3);
    const past = await app.inject({
      method: 'POST',
      url: '/images/upload',
      headers: { authorization: `Bearer ${free.token}`, 'content-type': 'image/png' },
      payload: await photo(),
      remoteAddress: kit.ip(),
    });
    expect([past.statusCode, past.json().code]).toEqual([429, 'RATE_LIMITED']);

    const member = await person('checksplus');
    await plus(member, true);
    await checkedToday(member, 290);
    expect((await kit.call('POST', '/images/checks', member.token, { count: 11 })).json()).toMatchObject({ code: 'RATE_LIMITED', details: { left: 10, limit: 300 } });
    expect((await kit.call('POST', '/images/checks', member.token, { count: 10 })).json()).toEqual({ left: 0, limit: 300 });
    // Hevalo+ ended: back to everyone's hundred, which this account is far past
    await plus(member, false);
    expect((await kit.call('POST', '/images/checks', member.token, { count: 1 })).json()).toMatchObject({ code: 'RATE_LIMITED', details: { left: 0, limit: 100 } });

    // a count outside a slideshow's bounds is not a request
    expect((await kit.call('POST', '/images/checks', free.token, { count: 31 })).statusCode).toBe(400);
    expect((await kit.call('POST', '/images/checks', null, { count: 1 })).statusCode).toBe(401);
  });

  it('exports, erases and takes down for a ban every picture of a slideshow', async () => {
    const shown = await person('exported');
    const keys = await uploads(shown, 10);
    const id = (await post(shown, keys, 'Deh wêne')).json().id as string;
    const doc = await new GdprService(pool, { storage: memoryStorage('https://cdn.test') }).buildExport(shown.id);
    const written = (doc.posts as { written: Array<{ id: string; pictures: Array<{ url: string }> }> }).written.find((p) => p.id === id)!;
    expect(written.pictures.map((p) => p.url)).toEqual(keys.map((key) => `https://cdn.test/${key}`));

    const banned = await person('banned');
    const theirs = await uploads(banned, 10);
    expect((await post(banned, theirs)).statusCode).toBe(201);
    const ban = await kit.call('POST', `/admin/users/${banned.id}/sanctions`, mod.token, {
      policy: 'violence',
      statement: 'You kept posting violent pictures.',
      kind: 'suspension',
      durationHours: 1,
      content: { choice: 'remove' },
    });
    expect(ban.statusCode, ban.body).toBe(201);
    expect(ban.json().takedown).toMatchObject({ posts: 1, pictures: 10 });
    const withdrawn = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM media_uploads WHERE key = ANY($1) AND scan_status = 'withdrawn'`, [theirs]);
    expect(withdrawn.rows[0]!.n).toBe(10);

    const closing = await person('erased');
    const gone = await uploads(closing, 10);
    expect((await post(closing, gone)).statusCode).toBe(201);
    await new GdprService(pool, { storage: memoryStorage() }).closeNow(closing.id, 'never_confirmed');
    expect((await pool.query(`SELECT 1 FROM media_uploads WHERE key = ANY($1)`, [gone])).rowCount).toBe(0);
  });
});

describe.skipIf(!DATABASE_URL || !REDIS_URL)('checks set aside for a slideshow, counted in Redis (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const storage = memoryStorage();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'ssr', 177);
  const people: Person[] = [];

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: new StubImageScanner(), moderatorCount: async () => 1, mailer: { send: async () => undefined } } });
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    const ids = people.map((p) => p.id);
    const keys = (await pool.query<{ key: string }>(`SELECT key FROM media_uploads WHERE uploader_id = ANY($1::uuid[])`, [ids])).rows.map((r) => r.key);
    await pool.query(`DELETE FROM image_scans WHERE media_key = ANY($1::text[])`, [keys]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key = ANY($1::text[])`, [keys]);
    await pool.end();
    await app.close();
  });

  it('sets checks aside all or none, and the uploads that follow use them', async () => {
    const me = await kit.person('aside');
    people.push(me);
    const ask = (count: number) => kit.call('POST', '/images/checks', me.token, { count });
    expect((await ask(30)).json()).toEqual({ left: 70, limit: 100 });
    expect((await ask(30)).json()).toEqual({ left: 40, limit: 100 });
    expect((await ask(30)).json()).toEqual({ left: 10, limit: 100 });
    // more than is left takes nothing
    const over = await ask(30);
    expect(over.statusCode).toBe(429);
    expect(over.json()).toMatchObject({ code: 'RATE_LIMITED', details: { left: 10, limit: 100 } });
    // an upload uses a check already set aside rather than counting another, so all ten are still there
    const up = await app.inject({
      method: 'POST',
      url: '/images/upload',
      headers: { authorization: `Bearer ${me.token}`, 'content-type': 'image/png' },
      payload: await photo(),
      remoteAddress: kit.ip(),
    });
    expect(up.statusCode, up.body).toBe(201);
    expect((await ask(10)).json()).toEqual({ left: 0, limit: 100 });
    expect((await ask(1)).json()).toMatchObject({ code: 'RATE_LIMITED', details: { left: 0 } });
  });
});
