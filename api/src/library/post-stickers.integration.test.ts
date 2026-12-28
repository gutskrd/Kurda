/**
 * Stickers on posts, over HTTP against real Postgres and Redis: on a written post's paper, where stickers alone are a
 * post; on a post's pictures, following them through an edit that moves or drops them, and counted along the pictures
 * each reader is sent; and the refusals, with the codes the apps show.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { DEFAULT_PAPER, JOINT_SHEET, STICKERS_MAX, type LetterDecor, type PaperSticker } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { memoryStorage, seedPictureUpload } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface Item {
  id: string;
  decor: LetterDecor | null;
  images?: unknown[];
}

describe.skipIf(!DATABASE_URL || !REDIS_URL)('stickers on posts (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'pst', 191);
  const { call } = kit;
  const people: Person[] = [];

  /** Somebody whose account is old enough that the hour's posts never decide an outcome. */
  const person = async (tag: string): Promise<Person> => {
    const p = await kit.person(tag);
    people.push(p);
    await pool.query(`UPDATE users SET created_at = now() - interval '8 days' WHERE id = $1`, [p.id]);
    return p;
  };

  const paper = { style: 'lined', tone: 'sky', ink: 'teal' } as const;
  const sticker = (over: Partial<PaperSticker> = {}): PaperSticker => ({ kind: 'heart', x: 500, y: 400, size: 170, turn: 0, ...over });
  const write = (who: Person, body: Record<string, unknown>) => call('POST', '/library/posts', who.token, body);
  const edit = (who: Person, id: string, body: Record<string, unknown>) => call('PATCH', `/library/posts/${id}`, who.token, body);
  const read = (id: string, who: Person | null) => call('GET', `/library/posts/${id}`, who?.token ?? null);
  const wall = async (who: Person, section = 'all'): Promise<Item[]> =>
    (await call('GET', `/feed?section=${section}&limit=50`, who.token)).json().items as Item[];
  const stored = async (id: string): Promise<LetterDecor | null> =>
    (await pool.query<{ decor: LetterDecor | null }>(`SELECT decor FROM library_posts WHERE id = $1`, [id])).rows[0]!.decor;
  let k = 0;
  const upload = (who: Person) => seedPictureUpload(pool, `image-post/pst-${kit.suffix}-${++k}.webp`, who.id);
  const media = (...keys: string[]) => keys.map((mediaKey) => ({ mediaKey }));
  /** Where each sticker is, by its kind, for comparing without caring about the order they are listed in. */
  const places = (decor: LetterDecor | null | undefined): Record<string, number | undefined> =>
    Object.fromEntries((decor?.stickers ?? []).map((s) => [s.kind, s.on]));

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: stub, moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', memoryStorage());
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    const ids = people.map((p) => p.id);
    const keys = (await pool.query<{ key: string }>(`SELECT key FROM media_uploads WHERE uploader_id = ANY($1::uuid[])`, [ids])).rows.map((r) => r.key);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM image_scans WHERE media_key = ANY($1::text[]) OR uploader_id = ANY($2::uuid[])`, [keys, ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key = ANY($1::text[]) OR key LIKE $2`, [keys, `image-post/pst-${kit.suffix}-%`]);
    await pool.end();
    await app.close();
  });

  it('posts stickers on a written post’s paper, alone as well as with words, and shows them wherever it is read', async () => {
    const me = await person('paper');
    const reader = await person('reader');
    const decor = { paper, strokes: [], notes: [], stickers: [sticker(), sticker({ kind: 'tea', x: 200, y: 900, size: 260, turn: -20 })] };
    const worded = await write(me, { body: 'Silav', decor });
    expect(worded.statusCode, worded.body).toBe(201);
    expect(worded.json().decor).toEqual(decor);

    // stickers alone are something to post, as a drawing is, on the written half of the wall; nothing is sent to be checked
    const alone = await write(me, { decor: { paper: DEFAULT_PAPER, stickers: [sticker({ kind: 'rose' })] } });
    expect(alone.statusCode, alone.body).toBe(201);
    expect(alone.json()).toMatchObject({ status: 'published', type: 'gotin', body: '', decor: { stickers: [sticker({ kind: 'rose' })] } });
    expect(stub.calls).toBe(0);
    expect((await read(alone.json().id, reader)).json().decor.stickers).toEqual([sticker({ kind: 'rose' })]);
    expect((await wall(reader, 'gotin')).find((i) => i.id === alone.json().id)?.decor?.stickers).toEqual([sticker({ kind: 'rose' })]);

    // nothing at all is still nothing to post
    const empty = await write(me, { decor: { paper, stickers: [] } });
    expect([empty.statusCode, empty.json().code]).toEqual([422, 'EMPTY_POST']);
    // taking the last sticker off a post with no words leaves nothing either
    const bare = await edit(me, alone.json().id, { decor: { paper: DEFAULT_PAPER } });
    expect([bare.statusCode, bare.json().code]).toEqual([422, 'EMPTY_POST']);
  });

  it('sticks stickers on pictures, and they follow the pictures through an edit that moves or drops them', async () => {
    const me = await person('pictures');
    const reader = await person('picreader');
    const [a, b, c, d] = [await upload(me), await upload(me), await upload(me), await upload(me)];
    const decor = { paper, stickers: [sticker({ kind: 'tea', on: 0 }), sticker({ kind: 'moon', on: 1 }), sticker({ kind: 'star', on: 2, x: 900, y: 500 })] };
    const made = await write(me, { media: media(a, b, c), decor });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    expect(places(made.json().decor)).toEqual({ tea: 0, moon: 1, star: 2 });
    expect(places((await read(id, reader)).json().decor)).toEqual({ tea: 0, moon: 1, star: 2 });

    // c goes first, b is let go and d comes in: the stickers go with their pictures, and b's comes off
    const moved = await edit(me, id, { media: media(c, a, d) });
    expect(moved.statusCode, moved.body).toBe(200);
    expect(places(moved.json().decor)).toEqual({ star: 0, tea: 1 });
    expect(moved.json().decor.stickers.find((s: PaperSticker) => s.kind === 'star')).toMatchObject({ x: 900, y: 500 });
    expect(places(await stored(id))).toEqual({ star: 0, tea: 1 });

    // with no pictures left, none of their stickers is either, and plain paper is kept as none
    const plainMade = await write(me, { media: media(await upload(me)), decor: { paper: DEFAULT_PAPER, stickers: [sticker({ on: 0 })] } });
    expect(plainMade.statusCode, plainMade.body).toBe(201);
    const cleared = await edit(me, plainMade.json().id, { body: 'Tenê gotin', media: [] });
    expect(cleared.statusCode, cleared.body).toBe(200);
    expect(cleared.json().decor).toBeNull();
  });

  it('counts the stickers along the pictures each reader is sent, keeping those on a picture taken down for its author', async () => {
    const me = await person('hidden');
    const reader = await person('hidreader');
    const [a, b, c] = [await upload(me), await upload(me), await upload(me)];
    const made = await write(me, {
      media: media(a, b, c),
      decor: { paper, stickers: [sticker({ kind: 'tea', on: 0 }), sticker({ kind: 'moon', on: 1 }), sticker({ kind: 'star', on: 2 })] },
    });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    // moderation takes b down: it drops out of what readers are sent, and so does its sticker
    await pool.query(`UPDATE media_uploads SET scan_status = 'blocked' WHERE key = $1`, [b]);
    const seen = (await read(id, reader)).json();
    expect(seen.media.map((m: { mediaKey: string }) => m.mediaKey)).toEqual([a, c]);
    expect(places(seen.decor)).toEqual({ tea: 0, star: 1 });
    const card = (await wall(reader)).find((i) => i.id === id)!;
    expect(card.images).toHaveLength(2);
    expect(places(card.decor)).toEqual({ tea: 0, star: 1 });
    // its author is sent every picture, the one taken down marked, and the stickers as they are
    expect(places((await read(id, me)).json().decor)).toEqual({ tea: 0, moon: 1, star: 2 });

    // a decor sent without pictures counts along the pictures its author edits, which leave out the one taken down
    const restuck = await edit(me, id, { decor: { paper, stickers: [sticker({ kind: 'rainbow', on: 1 })] } });
    expect(restuck.statusCode, restuck.body).toBe(200);
    expect(places(await stored(id))).toEqual({ rainbow: 2 });
    expect(places((await read(id, reader)).json().decor)).toEqual({ rainbow: 1 });
  });

  it('refuses stickers on a picture post’s paper, too many stickers, and one on a picture the post does not have', async () => {
    const me = await person('refused');
    const [a, b] = [await upload(me), await upload(me)];
    const onPaper = await write(me, { media: media(a), decor: { paper, stickers: [sticker()] } });
    expect([onPaper.statusCode, onPaper.json().code]).toEqual([422, 'DECOR_DRAWING_NOT_HERE']);
    const many = Array.from({ length: STICKERS_MAX + 1 }, (_, i) => sticker({ x: 60 + i * 70 }));
    const tooMany = await write(me, { body: 'Gelek', decor: { paper, stickers: many } });
    expect([tooMany.statusCode, tooMany.json().code]).toEqual([422, 'DECOR_TOO_MANY_STICKERS']);
    const manyOnPictures = await write(me, { media: media(a), decor: { paper, stickers: many.map((s) => ({ ...s, on: 0 })) } });
    expect([manyOnPictures.statusCode, manyOnPictures.json().code]).toEqual([422, 'DECOR_TOO_MANY_STICKERS']);
    const missing = await write(me, { media: media(a), decor: { paper, stickers: [sticker({ on: 1 })] } });
    expect([missing.statusCode, missing.json().code]).toEqual([422, 'DECOR_SHAPE']);
    const noPictures = await write(me, { body: 'Rêz', decor: { paper, stickers: [sticker({ on: 0 })] } });
    expect([noPictures.statusCode, noPictures.json().code]).toEqual([422, 'DECOR_SHAPE']);

    // a post with stickers on its paper takes no pictures while it keeps them, and can once it gives them up
    const post = (await write(me, { body: 'Rêz', decor: { paper, stickers: [sticker()] } })).json();
    const adding = await edit(me, post.id, { media: media(b) });
    expect([adding.statusCode, adding.json().code]).toEqual([422, 'DECOR_DRAWING_NOT_HERE']);
    const moved = await edit(me, post.id, { media: media(b), decor: { paper, stickers: [sticker({ on: 0 })] } });
    expect(moved.statusCode, moved.body).toBe(200);
    expect(places(moved.json().decor)).toEqual({ heart: 0 });

    // and the database holds the line too, at the most a page several people make may have
    const over = { paper, strokes: [], notes: [], stickers: Array.from({ length: JOINT_SHEET.stickers + 1 }, () => sticker({})) };
    await expect(pool.query(`UPDATE library_posts SET decor = $2::jsonb WHERE id = $1`, [post.id, JSON.stringify(over)])).rejects.toThrow(/library_posts_decor_shape/);
  });
});
