/** GET /admin/audio/unvoiced against real Postgres: who recorded each recording with no character, and the one suggested. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { UnvoicedRecording } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';
import { rankedUser } from '../test/ranks.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('recordings with no character (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36);
  const people: Record<'linked' | 'usual' | 'mixed', string> = { linked: '', usual: '', mixed: '' };
  let editor = '';
  let learner = '';
  const keys: string[] = [];

  async function register(name: string, roles: string): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${s}@it.kurda.app`,
        username: `${name}_${s}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.97.0.1',
    });
    await activate(app, pool, res);
    await pool.query(`UPDATE users SET roles = $2 WHERE id = $1`, [res.json().user.id, roles]);
    const token = res.json().tokens.accessToken as string;
    if (roles !== '{}') await pass2fa(app, token, '10.97.0.2');
    return token;
  }

  /** A lesson recording by `who`, said by `speaker` (or no one). */
  async function recording(name: string, who: string, speaker: string | null): Promise<string> {
    const key = `unvoiced ${name} ${s}`;
    keys.push(key);
    await pool.query(
      `INSERT INTO lesson_audio (key, text, media_key, url, content_type, duration_ms, recorded_by, speaker)
       VALUES ($1, $1, $2, $3, 'audio/wav', 900, $4, $5)`,
      [key, `audio/${s}-${name}.wav`, `https://cdn.test/${s}-${name}.wav`, who, speaker],
    );
    return key;
  }

  const list = (token: string) =>
    app.inject({ method: 'GET', url: '/admin/audio/unvoiced', headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.97.0.2' });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    editor = await register('uv_editor', '{content_editor}');
    learner = await register('uv_learner', '{}');
    for (const p of Object.keys(people) as Array<keyof typeof people>) people[p] = await rankedUser(pool, `uv_${p}_${s}`);
    // one linked to Hamo's voice; one who says nearly everything as Xezo; one who says two characters evenly
    await pool.query(`INSERT INTO recording_voices (user_id, voice) VALUES ($1, 'hamo'), ($1, 'narrator-kmr')`, [people.linked]);
    for (const n of [1, 2, 3, 4]) await recording(`usual-said-${n}`, people.usual, 'xezo');
    for (const [n, who] of [[1, 'hamo'], [2, 'xezo'], [3, 'hamo'], [4, 'xezo']] as const) await recording(`mixed-said-${n}`, people.mixed, who);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM lesson_audio WHERE key = ANY($1)`, [keys]);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE $1 OR username LIKE $2`, [`%_${s}@it.kurda.app`, `uv_%_${s}`]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('lists each with who recorded it and the character it most likely is, never one already said', async () => {
    const linked = await recording('by-linked', people.linked, null);
    const usual = await recording('by-usual', people.usual, null);
    const mixed = await recording('by-mixed', people.mixed, null);
    const nobody = await recording('by-nobody', people.linked, null);
    await pool.query(`UPDATE lesson_audio SET recorded_by = NULL WHERE key = $1`, [nobody]);

    const res = await list(editor);
    expect(res.statusCode).toBe(200);
    const ours = new Map((res.json().items as UnvoicedRecording[]).filter((i) => keys.includes(i.key)).map((i) => [i.key, i]));
    expect([...ours.keys()].sort()).toEqual([linked, usual, mixed, nobody].sort());
    expect(ours.get(linked)).toMatchObject({ kind: 'lesson', text: linked, recordedBy: `uv_linked_${s}`.slice(0, 30), suggestion: { speaker: 'hamo', why: 'linked' } });
    expect(ours.get(usual)!.suggestion).toEqual({ speaker: 'xezo', why: 'usual', same: 4, of: 4 });
    expect(ours.get(mixed)!.suggestion).toBeNull();
    expect(ours.get(nobody)).toMatchObject({ recordedBy: null, suggestion: null });
  });

  it('is for the studio’s editors only: a learner finds no such route, and nobody signed out gets in', async () => {
    expect((await list(learner)).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/admin/audio/unvoiced', remoteAddress: '10.97.0.3' })).statusCode).toBe(401);
  });
});
