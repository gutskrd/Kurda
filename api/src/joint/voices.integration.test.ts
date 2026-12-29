/**
 * What each person says on a post made together: one recording each, waited for as any voice is, heard with the post and
 * gone with its speaker, over HTTP against real Postgres and Redis.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { VOICES_HEARD_FIRST, VOICE_BARS, type JointPerson, type JointSpoken, type JointView, type MakerVoice, type PostVoice } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import type { FeedItem } from '../feed/service.js';
import { GdprService } from '../gdpr/service.js';
import { MediaService } from '../media/service.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { memoryStorage } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;
const BARS = '0123456789'.repeat(VOICE_BARS / 10);

describe.skipIf(!DATABASE_URL || !REDIS_URL)('voices on posts made together (integration)', () => {
  const storage = memoryStorage();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'jvo', 239);
  const { call } = kit;
  /** Of `known`, everything said before was heard and fine; `newcomer` never recorded anything. */
  let [hamo, zelal, newcomer, stranger]: Person[] = [];
  const everyone = (): Person[] => [hamo!, zelal!, newcomer!, stranger!];

  let k = 0;
  /** A recording as `POST /media/voice` leaves it. */
  const recorded = async (who: Person, ms = 4200): Promise<string> => {
    const key = `voice-note/jvo-${kit.suffix}-${++k}.m4a`;
    await pool.query(
      `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status, uploader_id, kind, sound_ms, sound_bars)
       VALUES ($1, 'audio/mp4', 5, now(), 'cleared', $2, 'voice-note', $3, $4)`,
      [key, who.id, ms, BARS],
    );
    storage.objects.set(key, Buffer.from('voice'));
    return key;
  };
  const known = (who: Person) =>
    pool.query(
      `INSERT INTO image_scans (media_key, surface, status, uploader_id, action, model_version)
       SELECT 'voice-note/jvo-${kit.suffix}-old-' || $1::text || g, 'voice', 'reversed', $1::text::uuid, 'allow', 'people' FROM generate_series(1, $2::int) g`,
      [who.id, VOICES_HEARD_FIRST],
    );
  const decide = async (key: string, decision: 'approve' | 'remove'): Promise<void> => {
    const found = await pool.query<{ id: string }>(`SELECT id FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = $1 ORDER BY created_at DESC LIMIT 1`, [key]);
    await app.pictures.decide(found.rows[0]!.id, stranger!.id, decision === 'approve' ? { decision } : { decision, policy: 'harassment' });
    await app.pictures.sweep();
  };

  const together = async (...people: Person[]): Promise<string> => {
    const [first, ...rest] = people as [Person, ...Person[]];
    const { id } = (await call('POST', '/joint', first.token, { friends: rest.map((f) => f.id) })).json<JointView>();
    for (const who of rest) expect((await call('POST', `/joint/${id}/join`, who.token, {})).statusCode).toBe(200);
    return id;
  };
  const look = async (who: Person, id: string): Promise<JointView> => (await call('GET', `/joint/${id}`, who.token)).json<JointView>();
  const say = (who: Person, id: string, audioMediaId: string | null) => call('PUT', `/joint/${id}/voice`, who.token, { audioMediaId });
  const said = async (who: Person, id: string, key: string): Promise<JointSpoken> => {
    const res = await say(who, id, key);
    expect(res.statusCode, res.body).toBe(200);
    return res.json<JointSpoken>();
  };
  const done = (who: Person, id: string) => call('POST', `/joint/${id}/ready`, who.token, { ready: true });
  const draw = async (who: Person, id: string): Promise<void> => {
    const page = (await look(who, id)).pages[0]!.id;
    const line = { put: { id: randomUUID(), page, kind: 'line', line: { tool: 'pen', color: 'crimson', width: 6, points: [100, 100, 200, 200] } } };
    expect((await call('POST', `/joint/${id}/things`, who.token, { changes: [line] })).json<{ refused: unknown[] }>().refused).toEqual([]);
  };
  const post = async (who: Person, id: string) => call('POST', `/joint/${id}/post`, who.token, { seq: (await look(who, id)).seq });
  const posted = async (who: Person, id: string): Promise<string> => {
    const res = await post(who, id);
    expect(res.statusCode, res.body).toBe(201);
    return res.json<{ postId: string }>().postId;
  };
  type Read = { voice: PostVoice | null; voices?: MakerVoice[] };
  const read = async (who: Person, id: string): Promise<Read> => (await call('GET', `/library/posts/${id}`, who.token)).json<Read>();
  const statusOf = async (id: string): Promise<string> => (await pool.query<{ status: string }>(`SELECT status FROM library_posts WHERE id = $1`, [id])).rows[0]!.status;
  const voiceOf = (people: readonly JointPerson[], who: Person) => people.find((p) => p.id === who.id)?.voice;

  beforeAll(async () => {
    app = buildApp(loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }), {
      moderation: { imageScanner: new StubImageScanner(), moderatorCount: async () => 2, mailer: { send: async () => undefined } },
    });
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    [hamo, zelal, newcomer, stranger] = [await kit.person('hamo'), await kit.person('zelal'), await kit.person('new'), await kit.person('stranger')];
    await pool.query(`UPDATE users SET created_at = now() - interval '30 days' WHERE id = ANY($1::uuid[])`, [everyone().map((p) => p.id)]);
    for (const who of [zelal, newcomer]) await befriend(pool, hamo.id, who.id);
    await known(hamo);
    await known(zelal);
  });

  beforeEach(async () => {
    const ids = everyone().map((p) => p.id);
    await pool.query(`DELETE FROM library_posts WHERE author_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM joint_boards WHERE starter_id = ANY($1::uuid[])`, [ids]);
    for (const id of ids) {
      const budgets = (await app.redis!.keys(`*${id}*`)).filter((key) => key.startsWith('ratelimit:'));
      if (budgets.length > 0) await app.redis!.del(...budgets);
    }
  });

  afterAll(async () => {
    const ids = everyone().map((p) => p.id);
    await pool.query(`DELETE FROM moderation_cases WHERE subject_user_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM image_scans WHERE uploader_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM media_uploads WHERE key LIKE $1`, [`voice-note/jvo-${kit.suffix}-%`]);
    await pool.end();
    await app.close();
  });

  it('are one each: another takes the place of the one before, and nobody puts up somebody else’s', async () => {
    const id = await together(hamo!, zelal!);
    const [first, second] = [await recorded(zelal!), await recorded(zelal!, 9000)];
    const { from, seq } = await said(zelal!, id, first);
    expect(seq).toBe(from + 1);
    await done(zelal!, id);
    await said(zelal!, id, second);
    const { people } = await look(hamo!, id);
    expect(voiceOf(people, zelal!)).toEqual({ url: `https://cdn.test/${second}`, ms: 9000, bars: BARS });
    expect(people.find((p) => p.id === zelal!.id)!.ready).toBe(false);
    const theirs = await say(hamo!, id, second);
    expect([theirs.statusCode, theirs.json().code]).toEqual([422, 'INVALID_AUDIO']);
    expect((await say(stranger!, id, await recorded(stranger!))).statusCode).toBe(404);
    expect((await say(zelal!, id, null)).statusCode).toBe(200);
    expect(voiceOf((await look(hamo!, id)).people, zelal!)).toBeUndefined();
  });

  it('are heard with the post, whoever started it first, by a post of voices alone as well', async () => {
    const id = await together(hamo!, zelal!, newcomer!);
    const [mine, theirs] = [await recorded(hamo!), await recorded(zelal!, 7000)];
    await said(zelal!, id, theirs);
    await said(hamo!, id, mine);
    expect((await post(hamo!, id)).json().code).toBe('JOINT_NOT_READY');
    await done(zelal!, id);
    const up = await posted(hamo!, id);
    const heard = await read(stranger!, up);
    expect(heard.voice).toBeNull();
    expect(heard.voices).toEqual([
      { by: hamo!.id, url: `https://cdn.test/${mine}`, ms: 4200, bars: BARS },
      { by: zelal!.id, url: `https://cdn.test/${theirs}`, ms: 7000, bars: BARS },
    ]);
    // It is among what each of them wrote, and quoting it says how long there is to hear.
    const wall = (await call('GET', `/users/${zelal!.id}/activity?kind=posts`, stranger!.token)).json<{ items: FeedItem[] }>().items;
    expect(wall.map((i) => [i.id, i.voices?.length])).toEqual([[up, 2]]);
    const quote = (await call('POST', '/library/posts', stranger!.token, { type: 'gotin', body: 'Guhdarî bikin', quoteOf: up })).json<{ id: string }>();
    expect((await call('GET', `/library/posts/${quote.id}`, stranger!.token)).json().quoted.voice).toEqual({ ms: 11_200 });
    // Something else about it can still be changed by whoever posted it.
    expect((await call('PATCH', `/library/posts/${up}`, hamo!.token, { replyRule: 'friends' })).statusCode).toBe(200);
    // Nothing that is still used is swept.
    await pool.query(`UPDATE media_uploads SET created_at = now() - interval '3 days' WHERE key = ANY($1::text[])`, [[mine, theirs]]);
    await new MediaService(pool, storage).cleanupOrphans();
    expect([storage.objects.has(mine), storage.objects.has(theirs)]).toEqual([true, true]);
  });

  it('is that person’s ordinary voice when nobody else put anything on it', async () => {
    const id = await together(hamo!, zelal!);
    const key = await recorded(hamo!);
    await said(hamo!, id, key);
    const heard = await read(stranger!, await posted(hamo!, id));
    expect([heard.voice?.url, heard.voices]).toEqual([`https://cdn.test/${key}`, undefined]);
  });

  it('wait for a person as any newcomer’s do, and the post with them', async () => {
    const id = await together(hamo!, newcomer!);
    const key = await recorded(newcomer!);
    await said(newcomer!, id, key);
    await draw(hamo!, id);
    expect(voiceOf((await look(hamo!, id)).people, newcomer!)).toEqual({ url: null, ms: 4200, bars: BARS, held: true });
    expect(voiceOf((await look(newcomer!, id)).people, newcomer!)?.url).toContain('https://');
    await done(newcomer!, id);
    const up = await posted(hamo!, id);
    expect(await statusOf(up)).toBe('held');
    await decide(key, 'approve');
    expect(await statusOf(up)).toBe('published');
    expect((await read(stranger!, up)).voices?.map((v) => v.by)).toEqual([newcomer!.id]);
  });

  it('go when they are taken down, and leave what else is on it', async () => {
    const open = await together(hamo!, newcomer!);
    const early = await recorded(newcomer!);
    await said(newcomer!, open, early);
    await decide(early, 'remove');
    expect(voiceOf((await look(newcomer!, open)).people, newcomer!)).toBeUndefined();

    const key = await recorded(newcomer!);
    await said(newcomer!, open, key);
    await draw(hamo!, open);
    await done(newcomer!, open);
    const up = await posted(hamo!, open);
    await decide(key, 'remove');
    expect(await statusOf(up)).toBe('published');
    expect((await read(stranger!, up)).voices).toBeUndefined();
  });

  it('go with their speaker, and the last one left has it as their own', async () => {
    const id = await together(hamo!, zelal!);
    const [mine, theirs] = [await recorded(hamo!), await recorded(zelal!)];
    await said(hamo!, id, mine);
    await said(zelal!, id, theirs);
    await done(zelal!, id);
    const up = await posted(hamo!, id);
    expect((await call('DELETE', `/library/posts/${up}/part`, zelal!.token)).statusCode).toBe(204);
    const left = await read(stranger!, up);
    expect([left.voice?.url, left.voices]).toEqual([`https://cdn.test/${mine}`, undefined]);
    await pool.query(`UPDATE media_uploads SET created_at = now() - interval '3 days' WHERE key = ANY($1::text[])`, [[mine, theirs]]);
    await new MediaService(pool, storage).cleanupOrphans();
    expect([storage.objects.has(mine), storage.objects.has(theirs)]).toEqual([true, false]);
  });

  it('leave no empty page behind, whatever paper it was on', async () => {
    const id = await together(hamo!, zelal!);
    await call('PUT', `/joint/${id}/paper`, hamo!.token, { paper: { style: 'lined', tone: 'cream', ink: 'navy' } });
    await said(zelal!, id, await recorded(zelal!));
    await done(zelal!, id);
    const up = await posted(hamo!, id);
    await call('DELETE', `/library/posts/${up}/part`, zelal!.token);
    expect(await statusOf(up)).toBe('removed');
  });

  it('are kept with a report, and are in their speaker’s own export', async () => {
    const id = await together(hamo!, zelal!);
    const [mine, theirs] = [await recorded(hamo!), await recorded(zelal!)];
    await said(hamo!, id, mine);
    await said(zelal!, id, theirs);
    const part = (await look(hamo!, id)).people.find((p) => p.id === zelal!.id)!.part;
    expect((await call('POST', '/reports', hamo!.token, { targetType: 'joint_part', targetId: part, category: 'harassment' })).statusCode).toBeLessThan(300);
    await done(zelal!, id);
    const up = await posted(hamo!, id);
    expect((await call('POST', '/reports', stranger!.token, { targetType: 'library_post', targetId: up, category: 'harassment' })).statusCode).toBeLessThan(300);
    const kept = await pool.query<{ target_type: string; evidence: { mediaKeys: string[]; parts?: { id: string; voice?: string }[] } }>(
      `SELECT target_type, evidence FROM reports WHERE target_id = ANY($1::text[]) ORDER BY target_type`,
      [[part, up]],
    );
    expect(kept.rows[0]!.evidence.mediaKeys).toEqual([theirs]);
    expect(kept.rows[1]!.evidence.mediaKeys.sort()).toEqual([mine, theirs].sort());
    expect(kept.rows[1]!.evidence.parts!.find((p) => p.id === zelal!.id)!.voice).toBe(theirs);
    expect(JSON.stringify((await new GdprService(pool, { storage }).buildExport(zelal!.id)).postsMadeTogether)).toContain(theirs);
  });
});
