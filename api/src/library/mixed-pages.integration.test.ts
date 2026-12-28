/**
 * Posts whose pages are of several kinds, over HTTP against real Postgres and Redis: words, pictures and a poll each on a
 * page of their own, read as such on Home, the wall and the post's page; without the page of a picture that was taken
 * down; the refusals; and edits, which keep the pages unless they send others.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { PAGE_BREAK, mixedPages, type HomePages, type LetterDecor, type PaperPage, type PaperSticker } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import type { FeedItem } from '../feed/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { memoryStorage, seedPictureUpload } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL || !REDIS_URL)('posts with pages of several kinds (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'mxp', 232);
  const { call } = kit;
  let me: Person;
  let friend: Person;

  const pages = (...words: string[]): string => words.join(PAGE_BREAK);
  const bare: PaperPage = { strokes: [], notes: [] };
  const paper = { style: 'lined', tone: 'sage', ink: 'forest' } as const;
  const rose = (on: number): PaperSticker => ({ kind: 'rose', x: 500, y: 400, size: 170, turn: 0, on });
  const body = pages('Silav!', 'Baxçeyê min', 'Kîjan xweştir e?', '');
  const decor: LetterDecor = { paper, ...bare, pages: [{ ...bare, stickers: [rose(0)], picture: 0 }, { ...bare, poll: true }, { ...bare, stickers: [rose(1)], picture: 1 }] };
  const poll = { choices: ['Çay', 'Qehwe'], days: 1 };
  let k = 0;
  const media = async (n: number) => Promise.all(Array.from({ length: n }, async () => ({ mediaKey: await seedPictureUpload(pool, `image-post/mxp-${kit.suffix}-${++k}.webp`, me.id) })));

  const write = (over: Record<string, unknown> = {}) => call('POST', '/library/posts', me.token, { body, decor, poll, ...over });
  const edit = (id: string, patch: Record<string, unknown>) => call('PATCH', `/library/posts/${id}`, me.token, patch);
  const made = async (over: Record<string, unknown> = {}): Promise<{ id: string; keys: string[] }> => {
    const pictures = await media(2);
    const res = await write({ media: pictures, ...over });
    expect(res.statusCode, res.body).toBe(201);
    return { id: res.json<{ id: string }>().id, keys: pictures.map((p) => p.mediaKey) };
  };
  const stored = async (id: string) =>
    (await pool.query<{ body: string; pages: number; decor: LetterDecor | null }>(`SELECT body, pages, decor FROM library_posts WHERE id = $1`, [id])).rows[0]!;
  const read = async (who: Person, id: string) =>
    (await call('GET', `/library/posts/${id}`, who.token)).json<{ body: string; decor: LetterDecor; media: Array<{ mediaKey: string }>; poll?: { choices: unknown[] } }>();
  const onHome = async (who: Person, id: string) =>
    (await call('GET', '/home?scope=friends', who.token)).json<HomePages<FeedItem>>().pages.flatMap((p) => (p.type === 'post' && p.post.id === id ? [p.post] : []))[0]!;
  const onWall = async (who: Person, id: string) => (await call('GET', '/feed?limit=50', who.token)).json<{ items: FeedItem[] }>().items.find((i) => i.id === id)!;
  const holds = (d: LetterDecor | null): Array<number | 'poll' | null> => (mixedPages(body, d) ?? []).map(({ on }) => on.picture ?? (on.poll ? 'poll' : null));

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: new StubImageScanner(), moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', memoryStorage());
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [me, friend] = [await kit.person('writer'), await kit.person('friend')];
    await pool.query(`UPDATE users SET created_at = now() - interval '8 days' WHERE id = ANY($1::uuid[])`, [[me.id, friend.id]]);
    await befriend(pool, me.id, friend.id);
  });

  afterAll(async () => {
    const ids = [me.id, friend.id];
    const like = `image-post/mxp-${kit.suffix}-%`;
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM image_scans WHERE media_key LIKE $1 OR uploader_id = ANY($2::uuid[])`, [like, ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key LIKE $1`, [like]);
    await pool.end();
    await app.close();
  });

  it('are kept, and read page by page on Home, on the wall and on their own page', async () => {
    const { id } = await made();
    expect(await stored(id)).toEqual({ body: pages('Silav!', 'Baxçeyê min', 'Kîjan xweştir e?'), pages: 4, decor });

    const post = await onHome(friend, id);
    expect(holds(post.decor)).toEqual([null, 0, 'poll', 1]);
    expect([post.words.text, ...post.words.more!.map((w) => w.text)]).toEqual(['Silav!', 'Baxçeyê min', 'Kîjan xweştir e?', null]);
    expect([post.pages, post.images.length, post.poll?.choices.length]).toEqual([4, 2, 2]);

    const card = await onWall(friend, id);
    expect([card.excerpt, card.pages, card.images.length]).toEqual(['Silav!', 4, 2]);
    const whole = await read(friend, id);
    expect([whole.decor, whole.media.length, whole.poll?.choices.length]).toEqual([decor, 2, 2]);
  });

  it('are shown without a picture that was taken down, whose words stay', async () => {
    const { id, keys } = await made();
    const down = (key: string) => pool.query(`UPDATE media_uploads SET scan_status = 'blocked' WHERE key = $1`, [key]);
    await down(keys[1]!);
    const last = await onHome(friend, id);
    expect([last.pages, last.words.more!.length, holds(last.decor)]).toEqual([3, 2, [null, 0, 'poll']]);
    expect((await read(friend, id)).decor.pages).toHaveLength(2);
    // Its author still has every page.
    expect(holds((await read(me, id)).decor)).toEqual([null, 0, 'poll', 1]);

    await down(keys[0]!);
    const none = await onHome(friend, id);
    expect([none.pages, none.images, holds(none.decor)]).toEqual([3, [], [null, null, 'poll']]);
    expect(none.words.more!.map((w) => w.text)).toEqual(['Baxçeyê min', 'Kîjan xweştir e?']);
  });

  it('are refused where a picture or the poll has no page, or stands on two', async () => {
    const pictures = await media(2);
    const refused = async (over: Record<string, unknown>) => (await write({ media: pictures, ...over })).json<{ code: string }>().code;
    expect(await refused({ media: pictures.slice(0, 1) })).toBe('DECOR_SHAPE');
    expect(await refused({ poll: undefined })).toBe('DECOR_SHAPE');
    expect(await refused({ decor: { ...decor, pages: [...decor.pages!, { ...bare, picture: 0 }] } })).toBe('DECOR_SHAPE');
    expect(await refused({ decor: null, body: 'Silav!' })).toBe('POLL_WITH_PICTURES');
    expect(await refused({ body: pages('Silav!', 'Baxçeyê min') })).toBe('POLL_NEEDS_QUESTION');
  });

  it('keep their pages in an edit of the words, and take new ones with the pictures for them', async () => {
    const { id, keys } = await made();
    const words = pages('Rojbaş!', 'Baxçeyê min', 'Kîjan xweştir e?');
    expect((await edit(id, { body: words })).statusCode).toBe(200);
    expect(await stored(id)).toEqual({ body: words, pages: 4, decor });

    const [first, second] = keys.map((mediaKey) => ({ mediaKey }));
    expect((await edit(id, { media: [second, first] })).json()).toMatchObject({ code: 'DECOR_SHAPE' });
    const turned: LetterDecor = { paper, ...bare, stickers: [rose(0)], picture: 0, pages: [{ ...bare, poll: true }] };
    const res = await edit(id, { body: pages('Baxçeyê min', 'Kîjan xweştir e?'), media: [second], decor: turned });
    expect(res.statusCode, res.body).toBe(200);
    expect(await stored(id)).toEqual({ body: pages('Baxçeyê min', 'Kîjan xweştir e?'), pages: 2, decor: turned });
    expect((await read(friend, id)).media.map((m) => m.mediaKey)).toEqual([keys[1]]);
  });
});
