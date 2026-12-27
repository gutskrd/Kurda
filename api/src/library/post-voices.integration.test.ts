/**
 * Voices on posts and comments: somebody's first few are listened to by a person before anyone else gets them, later
 * ones go straight up, and one taken down goes with what it was on.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { VOICES_HEARD_FIRST, VOICE_BARS } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { memoryStorage } from '../test/media.js';

const DATABASE_URL = process.env.DATABASE_URL;
const BARS = '0123456789'.repeat(VOICE_BARS / 10);

describe.skipIf(!DATABASE_URL)('voices on posts and comments (integration)', () => {
  let app: FastifyInstance;
  let pool: pg.Pool;
  const storage = memoryStorage();
  const suffix = Date.now().toString(36);
  const userIds: string[] = [];
  let n = 0;
  const ip = (): string => `10.219.${Math.floor(++n / 250)}.${(n % 250) + 1}`;

  async function person(tag: string): Promise<{ id: string; token: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `pv_${tag}_${suffix}@it.kurda.app`,
        username: `pv_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip(),
    });
    await activate(app, pool, res);
    userIds.push(res.json().user.id);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  }

  const call = (method: 'POST' | 'GET' | 'PATCH', url: string, who?: { token: string }, payload?: Record<string, unknown>) =>
    app.inject({ method, url, payload, headers: who ? { authorization: `Bearer ${who.token}` } : {}, remoteAddress: ip() });

  let k = 0;
  /** A recording of `owner`'s, as `POST /media/voice` leaves it. */
  async function voice(owner: { id: string }): Promise<string> {
    const key = `voice-note/pv-${suffix}-${++k}.webm`;
    await pool.query(
      `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status, uploader_id, kind, sound_ms, sound_bars)
       VALUES ($1, 'audio/webm', 5, now(), 'cleared', $2, 'voice-note', 4200, $3)`,
      [key, owner.id, BARS],
    );
    storage.objects.set(key, Buffer.from('voice'));
    return key;
  }

  const caseOf = async (key: string): Promise<string> =>
    (await pool.query<{ id: string }>(`SELECT id FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = $1 ORDER BY created_at DESC LIMIT 1`, [key]))
      .rows[0]!.id;
  /** Somebody of the team decided. */
  const decide = async (key: string, decision: 'approve' | 'remove'): Promise<void> => {
    await app.pictures.decide(await caseOf(key), userIds[0]!, decision === 'approve' ? { decision } : { decision, policy: 'harassment' });
    await app.pictures.sweep();
  };
  /** As many of somebody's recordings as are heard first, all heard and fine. */
  async function known(owner: { id: string }): Promise<void> {
    await pool.query(
      `INSERT INTO image_scans (media_key, surface, status, uploader_id, action, model_version) SELECT 'voice-note/pv-${suffix}-old-' || $1::text || g, 'voice', 'reversed', $1::text::uuid, 'allow', 'people' FROM generate_series(1, $2::int) g`,
      [owner.id, VOICES_HEARD_FIRST],
    );
  }

  beforeAll(async () => {
    app = buildApp(loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    await person('team');
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [userIds]);
    await pool.query(`DELETE FROM image_scans WHERE media_key LIKE $1`, [`voice-note/pv-${suffix}-%`]);
    await pool.query(`DELETE FROM media_uploads WHERE key LIKE $1`, [`voice-note/pv-${suffix}-%`]);
    await pool.end();
    await app.close();
  });

  it('is a post without a word, waiting for a person while its writer is new', async () => {
    const [me, other] = [await person('new'), await person('reader')];
    const key = await voice(me);
    const res = await call('POST', '/library/posts', me, { audioMediaId: key });
    expect(res.statusCode).toBe(201);
    const post = res.json();
    // its writer sees that it waits, and still hears it
    expect(post).toMatchObject({ body: '', status: 'held', voice: { url: null, ms: 4200, bars: BARS } });
    expect(post.audioUrl).toEqual(expect.any(String));
    expect((await call('GET', `/library/posts/${post.id}`, other)).statusCode).toBe(404);

    // off the public bucket while it waits
    await app.pictures.sweep();
    expect(storage.objects.has(key)).toBe(false);

    await decide(key, 'approve');
    const read = (await call('GET', `/library/posts/${post.id}`, other)).json();
    expect(read).toMatchObject({ status: 'published', voice: { url: `https://cdn.test/${key}`, ms: 4200, bars: BARS }, audioUrl: `https://cdn.test/${key}` });
    expect(storage.objects.has(key)).toBe(true);
    const told = await pool.query<{ body: string }>(`SELECT body FROM notifications WHERE user_id = $1 AND data->>'surface' = 'voice'`, [me.id]);
    expect(told.rows[0]?.body).toContain('Somebody listened');
  });

  it('refuses a post with nothing on it at all', async () => {
    const me = await person('empty');
    expect((await call('POST', '/library/posts', me, { body: '' })).json()).toMatchObject({ code: 'EMPTY_POST' });
  });

  it('goes straight up once enough of somebody’s recordings were heard, on their feed as well', async () => {
    const me = await person('known');
    await known(me);
    const key = await voice(me);
    const post = (await call('POST', '/library/posts', me, { body: 'Helbesteke min', audioMediaId: key })).json();
    expect(post).toMatchObject({ status: 'published', voice: { ms: 4200, bars: BARS } });
    const mine = (await call('GET', `/users/${me.id}/activity?kind=posts`, me)).json();
    expect(JSON.stringify(mine)).toContain(`https://cdn.test/${key}`);
  });

  it('without a word stands among what is written', async () => {
    const me = await person('alone');
    await known(me);
    const post = (await call('POST', '/library/posts', me, { audioMediaId: await voice(me) })).json();
    const wall = (await call('GET', '/feed?section=gotin&limit=5', me)).json();
    expect(JSON.stringify(wall)).toContain(post.id);
  });

  it('waits only once it is posted when it was a draft', async () => {
    const me = await person('draft');
    const key = await voice(me);
    const draft = (await call('POST', '/library/posts', me, { body: 'Dîsa', audioMediaId: key, publish: false })).json();
    expect(draft.status).toBe('draft');
    expect(await pool.query(`SELECT 1 FROM image_scans WHERE media_key = $1`, [key])).toMatchObject({ rowCount: 0 });
    expect((await call('POST', `/library/posts/${draft.id}/publish`, me)).json()).toMatchObject({ status: 'held' });
  });

  it('waits again when an edit puts a new recording on, and goes up when it is taken off', async () => {
    const me = await person('edit');
    const post = (await call('POST', '/library/posts', me, { body: 'Bihar hat' })).json();
    const edited = (await call('PATCH', `/library/posts/${post.id}`, me, { audioMediaId: await voice(me) })).json();
    expect(edited.status).toBe('held');
    const without = (await call('PATCH', `/library/posts/${post.id}`, me, { audioMediaId: null })).json();
    expect(without).toMatchObject({ status: 'published', voice: null });
  });

  it('takes a post down with its recording', async () => {
    const me = await person('bad');
    const key = await voice(me);
    const post = (await call('POST', '/library/posts', me, { body: 'Guhdarî bike', audioMediaId: key })).json();
    await decide(key, 'remove');
    expect((await pool.query<{ status: string }>(`SELECT status FROM library_posts WHERE id = $1`, [post.id])).rows[0]!.status).toBe('removed');
    const said = await pool.query<{ statement: string }>(`SELECT statement FROM sanctions WHERE user_id = $1`, [me.id]);
    expect(said.rows[0]!.statement).toContain('recording');
    // nobody puts the same one on something else
    expect((await call('POST', '/library/posts', me, { audioMediaId: key })).statusCode).toBe(422);
  });

  it('keeps a comment’s recording to its writer until it was heard, with its words standing', async () => {
    const [me, other] = [await person('cwriter'), await person('creader')];
    const post = (await call('POST', '/library/posts', other, { body: 'Tu çi dibêjî?' })).json();
    const key = await voice(me);
    const comment = (await call('POST', `/library/posts/${post.id}/comments`, me, { body: 'Guhdarî bike', audioMediaId: key })).json();
    expect(comment).toMatchObject({ body: 'Guhdarî bike', voiceWaits: true, audioUrl: expect.any(String) });
    const read = async (who: { token: string }) => (await call('GET', `/library/posts/${post.id}/comments`, who)).json().comments[0];
    expect(await read(other)).toMatchObject({ body: 'Guhdarî bike', voiceWaits: true, audioUrl: null, voice: { url: null } });
    await decide(key, 'approve');
    const heard = await read(other);
    expect(heard).toMatchObject({ audioUrl: `https://cdn.test/${key}`, voice: { url: `https://cdn.test/${key}`, ms: 4200, bars: BARS } });
    expect(heard).not.toHaveProperty('voiceWaits');
  });

  it('shows a comment that was only a recording as removed once that is taken down', async () => {
    const [me, other] = [await person('conly'), await person('conlyr')];
    const post = (await call('POST', '/library/posts', other, { body: 'Dengê xwe bide' })).json();
    const key = await voice(me);
    await call('POST', `/library/posts/${post.id}/comments`, me, { audioMediaId: key });
    await decide(key, 'remove');
    expect((await call('GET', `/library/posts/${post.id}/comments`, other)).json().comments[0]).toMatchObject({ status: 'removed', audioUrl: null, audioMediaId: null });
  });

  it('is hidden with its post once enough people reported it', async () => {
    const me = await person('told');
    await known(me);
    const key = await voice(me);
    const post = (await call('POST', '/library/posts', me, { body: 'Dengek', audioMediaId: key })).json();
    for (const i of [1, 2, 3]) {
      const reporter = await person(`rep${i}`);
      await pool.query(`UPDATE users SET created_at = now() - interval '3 days' WHERE id = $1`, [reporter.id]);
      const sent = await call('POST', '/reports', reporter, { targetType: 'library_post', targetId: post.id, category: 'harassment' });
      expect(sent.statusCode).toBeLessThan(300);
    }
    await expect
      .poll(async () => (await pool.query<{ status: string }>(`SELECT status FROM library_posts WHERE id = $1`, [post.id])).rows[0]!.status)
      .toBe('held');
    expect((await pool.query<{ s: string }>(`SELECT scan_status AS s FROM media_uploads WHERE key = $1`, [key])).rows[0]!.s).toBe('held');
  });
});
