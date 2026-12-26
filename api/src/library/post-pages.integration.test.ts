/**
 * Texts written over several pages, over HTTP against real Postgres and Redis: their pages kept in order and sent to
 * Home, the wall, the post's page, the data export and a report's evidence; every page's words, notes and lines checked;
 * the limits a writer's plan sets; and edits that add, change and drop pages.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import sharp from 'sharp';
import {
  PAGE_BREAK, POST_BODY_MAX, POST_PAGES_MAX, type HomePages, type LetterDecor, type PaperNote, type PaperPage, type PaperStroke, type ReportReceipt,
} from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import type { FeedItem } from '../feed/service.js';
import { GdprService } from '../gdpr/service.js';
import { postDrawingPng } from '../letters/widget-image.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { memoryStorage, seedPictureUpload } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL || !REDIS_URL)('texts of several pages (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'lpg', 213);
  const { call } = kit;
  const people: Person[] = [];
  let me: Person;
  let friend: Person;

  const person = async (tag: string): Promise<Person> => {
    const p = await kit.person(tag);
    people.push(p);
    await pool.query(`UPDATE users SET created_at = now() - interval '8 days' WHERE id = $1`, [p.id]);
    return p;
  };
  const pages = (...words: string[]): string => words.join(PAGE_BREAK);
  const paper = { style: 'lined', tone: 'sage', ink: 'forest' } as const;
  const note = (text: string): PaperNote => ({ text, x: 500, y: 300, size: 'm', color: 'crimson', turn: 0 });
  let seq = 0;
  const line = (): PaperStroke => ({ tool: 'pencil', color: 'sea', width: 4, points: [100, 300 + ((Date.now() + ++seq * 7) % 600), 300, 500 + seq] });
  const page = (over: Partial<PaperPage> = {}): PaperPage => ({ strokes: [], notes: [], ...over });
  const decor = (more: PaperPage[], over: Partial<LetterDecor> = {}): LetterDecor => ({ paper, strokes: [], notes: [], pages: more, ...over });

  const write = (who: Person, body: Record<string, unknown>) => call('POST', '/library/posts', who.token, body);
  const edit = (who: Person, id: string, body: Record<string, unknown>) => call('PATCH', `/library/posts/${id}`, who.token, body);
  const stored = async (id: string) =>
    (await pool.query<{ body: string; pages: number; decor: LetterDecor | null }>(`SELECT body, pages, decor FROM library_posts WHERE id = $1`, [id])).rows[0]!;
  const onHome = async (who: Person, id: string) => {
    const res = await call('GET', '/home?scope=friends', who.token);
    expect(res.statusCode, res.body).toBe(200);
    return res.json<HomePages<FeedItem>>().pages.flatMap((p) => (p.type === 'post' && p.post.id === id ? [p.post] : []))[0];
  };

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: stub, moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', memoryStorage());
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    me = await person('writer');
    friend = await person('friend');
    await befriend(pool, me.id, friend.id);
  });

  afterEach(() => stub.reset());

  afterAll(async () => {
    const ids = people.map((p) => p.id);
    const keys = (await pool.query<{ key: string }>(`SELECT key FROM media_uploads WHERE uploader_id = ANY($1::uuid[])`, [ids])).rows.map((r) => r.key);
    await pool.query(`DELETE FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = ANY($1::text[])`, [keys]);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM image_scans WHERE media_key = ANY($1::text[]) OR uploader_id = ANY($2::uuid[])`, [keys, ids]);
    await pool.query(`DELETE FROM reports WHERE reporter_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key = ANY($1::text[])`, [keys]);
    await pool.end();
    await app.close();
  });

  it('keep their pages in order, and are sent as pages wherever they are read', async () => {
    const drawn = page({ strokes: [line()], notes: [note('Silav')] });
    const made = await write(me, { body: pages(' Yek\n', 'Du', '', 'Çar', ' '), decor: decor([page(), drawn]) });
    expect(made.statusCode, made.body).toBe(201);
    const { id } = made.json<{ id: string }>();
    expect(await stored(id)).toEqual({ body: pages('Yek', 'Du', '', 'Çar'), pages: 4, decor: decor([page(), drawn]) });

    const read = (await call('GET', `/library/posts/${id}`, friend.token)).json<{ body: string; decor: LetterDecor }>();
    expect(read.body).toBe(pages('Yek', 'Du', '', 'Çar'));
    expect(read.decor.pages).toEqual([page(), drawn]);

    const post = await onHome(friend, id);
    expect(post!.pages).toBe(4);
    expect(post!.words).toEqual({ text: 'Yek', goesOn: false, more: [{ text: 'Du', goesOn: false }, { text: null, goesOn: false }, { text: 'Çar', goesOn: false }] });
    expect(post!.excerpt).toBe('Yek');
    const card = (await call('GET', '/feed?limit=50', friend.token)).json<{ items: FeedItem[] }>().items.find((i) => i.id === id)!;
    expect([card.excerpt, card.pages]).toEqual(['Yek', 4]);
  });

  it('are read as far as each page shows, and a text of one page says nothing of pages', async () => {
    const long = 'peyv '.repeat(280).trim();
    const { id } = (await write(me, { body: pages('Yek', long, 'Dawî') })).json<{ id: string }>();
    const post = await onHome(friend, id);
    expect(post!.words.more!.map((w) => w.goesOn)).toEqual([true, false]);
    expect(post!.words.more![1]!.text).toBe('Dawî');

    const one = (await write(me, { body: 'Tenê yek' })).json<{ id: string }>();
    const alone = await onHome(friend, one.id);
    expect(alone!.words).toEqual({ text: 'Tenê yek', goesOn: false });
    expect(alone).not.toHaveProperty('pages');
  });

  it('are as many as their writer’s plan has, and stand beside no pictures and no quote', async () => {
    const many = (n: number): string => pages(...Array.from({ length: n }, (_, i) => `Rûpel ${i + 1}`));
    const over = await write(me, { body: many(POST_PAGES_MAX + 1) });
    expect([over.statusCode, over.json()]).toEqual([422, expect.objectContaining({ code: 'TOO_MANY_PAGES', max: POST_PAGES_MAX })]);
    const long = await write(me, { body: pages('a'.repeat(POST_BODY_MAX), 'b') });
    expect(long.json()).toMatchObject({ code: 'TOO_LONG', field: 'body' });

    const quoted = (await write(friend, { body: 'Ev' })).json<{ id: string }>();
    expect((await write(me, { body: many(2), quoteOf: quoted.id })).json()).toMatchObject({ code: 'TOO_MANY_PAGES', max: 1 });
    const mediaKey = await seedPictureUpload(pool, `image-post/lpg-${kit.suffix}.webp`, me.id);
    expect((await write(me, { body: many(2), media: [{ mediaKey }] })).json()).toMatchObject({ code: 'TOO_MANY_PAGES', max: 1 });

    const member = await person('member');
    await pool.query(`UPDATE users SET premium_until = now() + interval '1 day' WHERE id = $1`, [member.id]);
    const more = await write(member, { body: many(POST_PAGES_MAX + 2) });
    expect(more.statusCode, more.body).toBe(201);
    // What the post has stays when the plan ends; only more of it is refused.
    await pool.query(`UPDATE users SET premium_until = NULL WHERE id = $1`, [member.id]);
    const { id } = more.json<{ id: string }>();
    expect((await edit(member, id, { body: `${many(POST_PAGES_MAX + 1)}${PAGE_BREAK}Dawî` })).statusCode).toBe(200);
    expect((await edit(member, id, { body: many(POST_PAGES_MAX + 3) })).json()).toMatchObject({ code: 'TOO_MANY_PAGES' });
  });

  it('have every page’s notes and words read, and their drawings checked together', async () => {
    expect((await write(me, { body: 'Yek', decor: decor([page({ notes: [note('0750 123 4567')] })]) })).json().code).toBe('DECOR_NOTE_CONTACT');

    const drawnTwice = decor([page({ strokes: [line()] }), page({ strokes: [line()] })], { strokes: [line()] });
    const made = await write(me, { body: '', decor: drawnTwice });
    expect(made.statusCode, made.body).toBe(201);
    expect(stub.calls).toBe(1);
    const picture = await sharp(await postDrawingPng(drawnTwice)).metadata();
    expect([picture.width, picture.height! > picture.width!]).toEqual([1200, true]);

    // The same lines sent again are not checked again; a line on another page is.
    const { id } = made.json<{ id: string }>();
    expect((await edit(me, id, { body: 'Bi peyvan', decor: drawnTwice })).statusCode).toBe(200);
    expect(stub.calls).toBe(1);
    expect((await edit(me, id, { decor: { ...drawnTwice, pages: [...drawnTwice.pages!, page({ strokes: [line()] })] } })).statusCode).toBe(200);
    expect(stub.calls).toBe(2);
    expect((await stored(id)).pages).toBe(4);
  });

  it('gain and lose pages in an edit, and keep what is on them when it leaves the paper out', async () => {
    const noted = page({ notes: [note('Bi xêr')] });
    const { id } = (await write(me, { body: pages('Yek', 'Du'), decor: decor([noted]) })).json<{ id: string }>();
    expect((await edit(me, id, { body: pages('Yek', 'Du', 'Sê') })).statusCode).toBe(200);
    expect(await stored(id)).toMatchObject({ pages: 3, decor: decor([noted]) });
    const mediaKey = await seedPictureUpload(pool, `image-post/lpg-e-${kit.suffix}.webp`, me.id);
    expect((await edit(me, id, { body: 'Yek', media: [{ mediaKey }] })).json().code).toBe('DECOR_DRAWING_NOT_HERE');
    expect((await edit(me, id, { body: 'Yek', decor: null })).statusCode).toBe(200);
    expect(await stored(id)).toEqual({ body: 'Yek', pages: 1, decor: null });
  });

  it('read in one run in the data export and in a report', async () => {
    const whole = decor([page({ notes: [note('Rojbaş')] })], { notes: [note('Silav')] });
    const { id } = (await write(me, { body: pages('Yek', 'Du'), decor: whole })).json<{ id: string }>();
    const doc = await new GdprService(pool).buildExport(me.id);
    const written = (doc.posts as { written: Array<{ id: string; body: string; decor: LetterDecor | null }> }).written.find((p) => p.id === id)!;
    expect([written.body, written.decor]).toEqual(['Yek\n\nDu', whole]);

    const filed = await call('POST', '/reports', friend.token, { targetType: 'library_post', targetId: id, category: 'harassment' });
    expect(filed.statusCode, filed.body).toBe(201);
    const kept = await pool.query<{ evidence: Record<string, unknown> }>(`SELECT evidence FROM reports WHERE id = $1`, [(filed.json() as ReportReceipt).report.id]);
    expect(kept.rows[0]!.evidence).toMatchObject({ text: 'Yek\n\nDu', decor: whole, extra: { notes: ['Silav', 'Rojbaş'], drawn: false } });
  });
});
