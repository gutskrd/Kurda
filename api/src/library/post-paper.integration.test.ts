/**
 * Posts written on paper as letters are, over HTTP against real Postgres and Redis, with a stub picture checker told what
 * to find: a paper and face kept and shown wherever the post is read and in the data export; a drawing checked before
 * readers see it, clear, waiting for a person or refused; notes read as words by the paper's check and the posting gate;
 * and edits that keep, replace or clear the paper.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { DEFAULT_PAPER, TYPED_TEXT, isPictureRejection, type LetterDecor, type PaperNote, type ReportReceipt } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { LibraryService } from './service.js';
import { memoryStorage, seedPictureUpload } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface Item {
  id: string;
  decor: LetterDecor | null;
}

describe.skipIf(!DATABASE_URL || !REDIS_URL)('posts on paper (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'lpp', 190);
  const { call } = kit;
  const people: Person[] = [];
  let mod: Person;
  const SPAM = 'buy cheap followers now';
  const SCAM = 'free money, click here';

  /** Somebody whose account is old enough that the hour's posts never decide an outcome. */
  const person = async (tag: string): Promise<Person> => {
    const p = await kit.person(tag);
    people.push(p);
    await pool.query(`UPDATE users SET created_at = now() - interval '8 days' WHERE id = $1`, [p.id]);
    return p;
  };

  const paper = { style: 'margin', tone: 'rose', ink: 'crimson', font: 'typewriter' } as const;
  const note = (text: string): PaperNote => ({ text, x: 500, y: 300, size: 'm', color: 'sun', turn: 0 });
  let seq = 0;
  /** A drawing of its own, so each one is a new picture to check. */
  const drawing = (over: Partial<LetterDecor> = {}): LetterDecor => {
    seq++;
    const y = 300 + ((Date.now() + seq * 7) % 600);
    return { paper, strokes: [{ tool: 'pencil', color: 'sea', width: 4, points: [100, y, 180 + seq, y + 60, 260, y] }], notes: [], ...over };
  };

  const write = (who: Person, body: Record<string, unknown>) => call('POST', '/library/posts', who.token, body);
  const edit = (who: Person, id: string, body: Record<string, unknown>) => call('PATCH', `/library/posts/${id}`, who.token, body);
  const read = (id: string, who: Person | null) => call('GET', `/library/posts/${id}`, who?.token ?? null);
  const row = async (id: string) =>
    (await pool.query<{ status: string; drawing_key: string | null; decor: LetterDecor | null }>(`SELECT status, drawing_key, decor FROM library_posts WHERE id = $1`, [id]))
      .rows[0]!;
  const postsBy = async (who: Person): Promise<number> =>
    (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM library_posts WHERE author_id = $1`, [who.id])).rows[0]!.n;
  const caseOf = async (key: string) =>
    (
      await pool.query<{ id: string; evidence: Record<string, unknown> }>(
        `SELECT id, evidence FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = $1 ORDER BY created_at DESC LIMIT 1`,
        [key],
      )
    ).rows[0]!;
  const flags = async (ref: string) =>
    (await pool.query<{ surface: string }>(`SELECT surface FROM moderation_flags WHERE content_ref = $1`, [ref])).rows;
  let k = 0;
  const upload = (who: Person) => seedPictureUpload(pool, `image-post/lpp-${kit.suffix}-${++k}.webp`, who.id);

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: stub, moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', memoryStorage());
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    mod = await kit.admin('mod', ['moderator']);
    people.push(mod);
  });

  afterEach(() => {
    stub.reset();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    const ids = people.map((p) => p.id);
    const keys = (await pool.query<{ key: string }>(`SELECT key FROM media_uploads WHERE uploader_id = ANY($1::uuid[])`, [ids])).rows.map((r) => r.key);
    await pool.query(`DELETE FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = ANY($1::text[])`, [keys]);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM moderation_flags WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM image_scans WHERE media_key = ANY($1::text[]) OR uploader_id = ANY($2::uuid[])`, [keys, ids]);
    await pool.query(`DELETE FROM reports WHERE reporter_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM sanctions WHERE user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key = ANY($1::text[]) OR key LIKE $2`, [keys, `image-post/lpp-${kit.suffix}-%`]);
    await pool.end();
    await app.close();
  });

  it('keeps a chosen paper and face, and shows it wherever the post is read', async () => {
    const me = await person('paper');
    const reader = await person('reader');
    const made = await write(me, { body: 'Silav li we', decor: { paper } });
    expect(made.statusCode, made.body).toBe(201);
    const kept = { paper, strokes: [], notes: [] };
    expect(made.json()).toMatchObject({ status: 'published', decor: kept });
    const id = made.json().id as string;
    // nothing drawn, nothing to check
    expect(stub.calls).toBe(0);

    expect((await read(id, reader)).json().decor).toEqual(kept);
    const wall = (await call('GET', '/feed?limit=50', reader.token)).json().items as Item[];
    expect(wall.find((i) => i.id === id)!.decor).toEqual(kept);
    expect((await call('POST', `/posts/library/${id}/bookmark`, reader.token)).statusCode).toBeLessThan(300);
    const saved = (await call('GET', '/me/saved', reader.token)).json().items as Item[];
    expect(saved.find((i) => i.id === id)!.decor).toEqual(kept);
    const profile = (await call('GET', `/users/${me.id}/activity?kind=posts`, reader.token)).json().items as Item[];
    expect(profile.find((i) => i.id === id)!.decor).toEqual(kept);

    // plain paper in the app's own face is no paper at all
    const plain = await write(me, { body: 'Bê kaxez', decor: { paper: { ...DEFAULT_PAPER, font: 'clean' }, strokes: [], notes: [] } });
    expect(plain.statusCode, plain.body).toBe(201);
    expect(plain.json().decor).toBeNull();
    expect((await row(plain.json().id)).decor).toBeNull();
    const again = (await call('GET', '/feed?limit=50', reader.token)).json().items as Item[];
    expect(again.find((i) => i.id === plain.json().id)!.decor).toBeNull();
  });

  it('keeps the size a typewriter types in, and refuses one that no paper has', async () => {
    const me = await person('typed');
    for (const text of [TYPED_TEXT.latin, TYPED_TEXT.arabic]) {
      const made = await write(me, { body: `Silav ${text}`, decor: { paper: { ...paper, text }, strokes: [], notes: [] } });
      expect(made.statusCode, made.body).toBe(201);
      expect((await read(made.json().id as string, me)).json().decor.paper.text).toBe(text);
    }
    const odd = await write(me, { body: 'Silav', decor: { paper: { ...paper, text: 55 }, strokes: [], notes: [] } });
    expect(odd.statusCode).toBe(422);
  });

  it('posts a drawing with no words once it is checked clear, as a written post', async () => {
    const me = await person('drawn');
    const made = await write(me, { decor: drawing() });
    expect(made.statusCode, made.body).toBe(201);
    expect(made.json()).toMatchObject({ status: 'published', type: 'gotin', body: '' });
    expect(made.json()).not.toHaveProperty('review');
    expect(made.json().decor.strokes).toHaveLength(1);
    expect(stub.calls).toBe(1);
    // a drawing is something written, so it is on the written half of the wall
    const written = (await call('GET', '/feed?section=gotin&limit=50', null)).json().items as Item[];
    expect(written.find((i) => i.id === made.json().id)?.decor?.strokes).toHaveLength(1);
  });

  it('posts no drawing where nothing can check it, and writes nothing', async () => {
    const me = await person('unchecked');
    await expect(new LibraryService(pool).create(me.id, 'user', { type: 'gotin', body: '', decor: drawing() })).rejects.toMatchObject({
      code: 'MEDIA_UPLOAD_FAILED',
    });
    expect(await postsBy(me)).toBe(0);
  });

  it('keeps a post whose drawing a person must check from its readers, and puts it up once approved', async () => {
    const me = await person('held');
    const reader = await person('heldreader');
    stub.queue({ suggestive: 'possible' });
    const made = await write(me, { body: 'Binêre', decor: drawing() });
    expect(made.statusCode, made.body).toBe(201);
    expect(made.json()).toMatchObject({ status: 'held', review: 'held' });
    const id = made.json().id as string;
    expect((await read(id, reader)).statusCode).toBe(404);
    expect((await read(id, me)).json()).toMatchObject({ review: 'held' });

    // the person checking it reads the post's words beside the drawing
    const { drawing_key: key } = await row(id);
    const found = await caseOf(key!);
    expect(found.evidence).toMatchObject({ postId: id, surface: 'post', context: { text: 'Binêre' } });
    const approved = await call('POST', `/admin/pictures/${found.id}/decide`, mod.token, { decision: 'approve' });
    expect(approved.statusCode, approved.body).toBe(200);
    expect((await row(id)).status).toBe('published');
    expect((await read(id, reader)).json()).not.toHaveProperty('review');
  });

  it('takes a post down with its drawing, and puts one up whose held drawing its writer takes off', async () => {
    const me = await person('heldoff');
    stub.queue({ suggestive: 'possible' }, { suggestive: 'possible' });
    const removed = (await write(me, { body: 'Yek', decor: drawing() })).json();
    const decided = await call('POST', `/admin/pictures/${(await caseOf((await row(removed.id)).drawing_key!)).id}/decide`, mod.token, {
      decision: 'remove',
      policy: 'sexual',
    });
    expect(decided.statusCode, decided.body).toBe(200);
    expect((await row(removed.id)).status).toBe('removed');

    const waiting = (await write(me, { body: 'Du', decor: drawing() })).json();
    expect(waiting.status).toBe('held');
    const cleared = await edit(me, waiting.id, { decor: { paper } });
    expect(cleared.statusCode, cleared.body).toBe(200);
    expect(cleared.json()).toMatchObject({ status: 'published', decor: { paper, strokes: [], notes: [] } });
    expect(cleared.json()).not.toHaveProperty('review');
    expect((await row(waiting.id)).drawing_key).toBeNull();
  });

  it('refuses a post whose drawing breaks the rules, with a reason its writer can ask a person about', async () => {
    const me = await person('refused');
    stub.queue({ sexual: 'certain' });
    const res = await write(me, { body: 'Na', decor: drawing() });
    expect(res.statusCode, res.body).toBe(422);
    expect(isPictureRejection(res.json())).toBe(true);
    expect(res.json()).toMatchObject({ code: 'IMAGE_REJECTED', reason: 'sexual', reviewId: expect.any(String), decidedBy: 'automatic' });
    expect(await postsBy(me)).toBe(0);
  });

  it('answers 429 once the day’s drawings have been checked, and posts nothing', async () => {
    const me = await person('limited');
    vi.spyOn(app.pictures, 'checkDrawing').mockResolvedValueOnce({ state: 'limited', retryAfterSec: 3600, waiting: false });
    const res = await write(me, { body: 'Sibê', decor: drawing() });
    expect(res.statusCode, res.body).toBe(429);
    expect(res.json().code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBe('3600');
    expect(await postsBy(me)).toBe(0);
  });

  it('refuses a drawing or notes over pictures with the paper’s code, but takes the paper and face', async () => {
    const me = await person('pictured');
    const [a, b, c] = [await upload(me), await upload(me), await upload(me)];
    const drawn = await write(me, { body: 'Rêz', media: [{ mediaKey: a }], decor: drawing() });
    expect([drawn.statusCode, drawn.json().code]).toEqual([422, 'DECOR_DRAWING_NOT_HERE']);
    const noted = await write(me, { media: [{ mediaKey: a }], decor: { paper, notes: [note('Silav')] } });
    expect([noted.statusCode, noted.json().code]).toEqual([422, 'DECOR_DRAWING_NOT_HERE']);
    expect(stub.calls).toBe(0);
    const faced = await write(me, { media: [{ mediaKey: a }], decor: { paper } });
    expect(faced.statusCode, faced.body).toBe(201);
    expect(faced.json().decor).toEqual({ paper, strokes: [], notes: [] });

    // a drawn post cannot take pictures while it keeps its drawing, and can once it gives it up
    const post = (await write(me, { body: 'Rêz', decor: drawing() })).json();
    const adding = await edit(me, post.id, { media: [{ mediaKey: b }] });
    expect([adding.statusCode, adding.json().code]).toEqual([422, 'DECOR_DRAWING_NOT_HERE']);
    const swapped = await edit(me, post.id, { media: [{ mediaKey: c }], decor: null });
    expect(swapped.statusCode, swapped.body).toBe(200);
    expect(swapped.json().decor).toBeNull();
    expect(swapped.json().media).toHaveLength(1);
  });

  it('keeps a post’s two sides with the one its writer made large, everywhere it is read, and drops them without a picture', async () => {
    const me = await person('sided');
    const reader = await person('sidedreader');
    const [a, b] = [await upload(me), await upload(me)];
    const sides = { front: 'words' } as const;
    const decor = { paper: DEFAULT_PAPER, strokes: [], notes: [], sides };
    const made = await write(me, { body: 'Li ber çem', media: [{ mediaKey: a }], decor });
    expect(made.statusCode, made.body).toBe(201);
    expect(made.json().decor).toEqual(decor);
    const id = made.json().id as string;
    expect((await read(id, reader)).json().decor).toEqual(decor);
    for (const list of ['/feed?limit=50', `/users/${me.id}/activity?kind=posts`]) {
      const items = (await call('GET', list, reader.token)).json().items as Item[];
      expect(items.find((i) => i.id === id)!.decor).toEqual(decor);
    }
    const pages = (await call('GET', '/home?scope=all', reader.token)).json().pages as Array<{ post?: Item }>;
    expect(pages.find((page) => page.post?.id === id)?.post?.decor).toEqual(decor);

    // turned by an edit, and kept by one that says nothing of them
    const turned = await edit(me, id, { decor: { ...decor, sides: { front: 'picture' } } });
    expect(turned.json().decor.sides).toEqual({ front: 'picture' });
    expect((await edit(me, id, { body: 'Li ber çemê Dîcleyê' })).json().decor.sides).toEqual({ front: 'picture' });
    const bare = await edit(me, id, { media: [] });
    expect(bare.statusCode, bare.body).toBe(200);
    expect(bare.json().decor).toBeNull();

    expect((await write(me, { body: 'Tenê nivîs', decor })).json().decor).toBeNull();
    const unknown = await write(me, { body: 'Na', media: [{ mediaKey: b }], decor: { ...decor, sides: { front: 'both' } } });
    expect(unknown.statusCode).toBeGreaterThanOrEqual(400);
    expect(unknown.statusCode).toBeLessThan(500);
  });

  it('keeps the paper through an edit that leaves it out, checks only new lines, and makes the post plain with null', async () => {
    const me = await person('edits');
    const first = drawing();
    const post = (await write(me, { body: 'Rêz', decor: first })).json();
    const checks = vi.spyOn(app.pictures, 'checkDrawing');

    const words = await edit(me, post.id, { body: 'Rêza nû' });
    expect(words.statusCode, words.body).toBe(200);
    expect(words.json().decor).toEqual(first);
    // the same lines on other paper are the same drawing
    const repapered = await edit(me, post.id, { decor: { ...first, paper: { style: 'dotted', tone: 'night', ink: 'gold' } } });
    expect(repapered.statusCode, repapered.body).toBe(200);
    expect(repapered.json().decor.paper).toEqual({ style: 'dotted', tone: 'night', ink: 'gold' });
    expect(checks).not.toHaveBeenCalled();
    const redrawn = await edit(me, post.id, { decor: drawing() });
    expect(redrawn.statusCode, redrawn.body).toBe(200);
    expect(checks).toHaveBeenCalledTimes(1);

    const plain = await edit(me, post.id, { decor: null });
    expect(plain.statusCode, plain.body).toBe(200);
    expect(plain.json().decor).toBeNull();
    expect((await read(post.id, null)).json().decor).toBeNull();
    expect(await row(post.id)).toMatchObject({ decor: null, drawing_key: null });
  });

  it('reads the notes on a post’s paper as words: refused with a way to be reached, gated and screened like its text', async () => {
    const me = await person('notes');
    const contact = await write(me, { body: 'Rêz', decor: { paper, notes: [note('0750 123 4567')] } });
    expect([contact.statusCode, contact.json().code]).toEqual([422, 'DECOR_NOTE_CONTACT']);

    const scam = await write(me, { body: 'Silav', decor: { paper, notes: [note(SCAM)] } });
    expect(scam.statusCode, scam.body).toBe(201);
    expect(scam.json().decor.notes.map((n: PaperNote) => n.text)).toEqual([SCAM]);
    expect(await flags(scam.json().id)).toEqual([{ surface: 'library' }]);

    // a note added by an edit is screened as new words
    const later = (await write(me, { body: 'Rojbaş' })).json();
    expect(await flags(later.id)).toEqual([]);
    expect((await edit(me, later.id, { decor: { paper, notes: [note(SCAM)] } })).statusCode).toBe(200);
    expect(await flags(later.id)).toEqual([{ surface: 'library' }]);

    // and the same words on note after note are repeats, as in the text
    const spammer = await person('notespam');
    for (let i = 0; i < 4; i++) expect((await write(spammer, { decor: drawing({ notes: [note(SPAM)] }) })).statusCode).toBe(201);
    const fifth = await write(spammer, { decor: drawing({ notes: [note(SPAM)] }) });
    expect([fifth.statusCode, fifth.json().code]).toEqual([403, 'AUTO_MODERATED']);
  });

  it('keeps the paper in the data export, and its notes and drawing in a report’s evidence', async () => {
    const me = await person('kept');
    const reporter = await person('reporter');
    const decor = drawing({ notes: [note('Silav')] });
    const post = (await write(me, { body: 'Rêz', decor })).json();
    const plain = (await write(me, { body: 'Bê kaxez' })).json();

    const doc = await new GdprService(pool).buildExport(me.id);
    const written = (doc.posts as { written: Array<{ id: string; decor: LetterDecor | null }> }).written;
    expect(written.find((p) => p.id === post.id)!.decor).toEqual(decor);
    expect(written.find((p) => p.id === plain.id)!.decor).toBeNull();

    const filed = await call('POST', '/reports', reporter.token, { targetType: 'library_post', targetId: post.id, category: 'harassment' });
    expect(filed.statusCode, filed.body).toBe(201);
    const evidence = await pool.query<{ evidence: Record<string, unknown> }>(`SELECT evidence FROM reports WHERE id = $1`, [
      (filed.json() as ReportReceipt).report.id,
    ]);
    expect(evidence.rows[0]!.evidence).toMatchObject({ text: 'Rêz', decor, extra: { notes: ['Silav'], drawn: true } });
  });
});
