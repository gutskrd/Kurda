/** Typing race against real Postgres: admin curation, and server-side scoring. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { scriptDialect, typingLanguage, type RaceGameView } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { pass2fa } from '../test/admin-2fa.js';
import { activate } from '../test/activate.js';
import type { CuratedRaceText } from './race-service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('typing race (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  let adminToken = '';
  let playerToken = '';
  let playerId = '';
  const TEXT = 'Ez ji welatê xwe hez dikim û her roj hînî tiştekî nû dibim.';

  async function register(name: string, ip: string): Promise<{ id: string; token: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${suffix}@it.kurda.app`,
        username: `${name}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  }

  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, token: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as object,
      remoteAddress: '10.77.5.5',
    });

  /**
   * Make a race look typed: move `started_at` back. Back-to-back start and finish is a few milliseconds, which the
   * scorer rightly rejects as a paste, and elapsed time is the one thing the client cannot tell the server.
   */
  async function typedFor(gameId: string, seconds: number): Promise<void> {
    await pool.query(`UPDATE race_games SET started_at = now() - ($2 || ' seconds')::interval WHERE id = $1`, [
      gameId,
      String(seconds),
    ]);
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const admin = await register('raceAdmin', '10.77.0.1');
    adminToken = admin.token;
    const player = await register('racePlayer', '10.77.0.2');
    playerToken = player.token;
    playerId = player.id;
    await pool.query(`UPDATE users SET roles = '{admin,superadmin}' WHERE id = $1`, [admin.id]);
    // every /admin route is behind 2FA now
    await pass2fa(app, adminToken, '10.77.5.5');
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM race_texts WHERE title LIKE $1 OR source_key LIKE $2`, [`it_${suffix}%`, `%it-${suffix}%`]);
    // deleting a user cascades into xp_ledger, which a trigger keeps append-only;
    // the ledger_admin flag is the sanctioned way through it
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('says so plainly when an admin has not added any texts', async () => {
    // whatever else exists, a difficulty nobody has curated is empty
    await pool.query(`UPDATE race_texts SET active = false WHERE difficulty = 3`);
    const res = await call('POST', '/race', playerToken, { difficulty: 3 });
    expect(res.statusCode).toBe(503);
    expect(res.json().code).toBe('EMPTY_RACE_POOL');
  });

  it('an admin adds a text and a racer gets it', async () => {
    const created = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} welat`,
      body: TEXT,
      difficulty: 3,
    });
    expect(created.statusCode).toBe(201);

    const race = await call('POST', '/race', playerToken, { difficulty: 3 });
    expect(race.statusCode).toBe(200);
    expect(race.json().text.body).toBe(TEXT);
    expect(race.json().id).toBeTruthy();
  });

  it('scores from the server clock, so a racer cannot claim their own time', async () => {
    const race = await call('POST', '/race', playerToken, { difficulty: 3 });
    const id = race.json().id as string;
    await typedFor(id, 25);

    // a perfect run: the elapsed time is whatever the server measured, and
    // nothing in the request could change it
    const done = await call('POST', `/race/${id}/finish`, playerToken, { typed: TEXT });
    expect(done.statusCode).toBe(200);
    const result = done.json();
    expect(result.accuracy).toBe(1);
    expect(result.perfect).toBe(true);
    expect(result.elapsedMs).toBeGreaterThan(0);
    expect(Number.isFinite(result.wpm)).toBe(true);
    // scored, and worth no XP: a race is run alone
    expect(result.score).toBeGreaterThan(0);
    expect(result.xpAwarded).toBe(0);
    expect(result.implausible).toBe(false);
  });

  /**
   * The request a cheat sends: the whole text at once, the instant the race is handed out (the typing box refuses
   * pastes, but the endpoint does not depend on it).
   */
  it('will not rank or pay a run that arrives faster than anyone types', async () => {
    const race = await call('POST', '/race', playerToken, { difficulty: 3 });
    const id = race.json().id as string;

    const done = await call('POST', `/race/${id}/finish`, playerToken, { typed: TEXT });
    expect(done.statusCode).toBe(200);
    const result = done.json();
    expect(result.implausible).toBe(true);
    expect(result.score).toBe(0);
    expect(result.xpAwarded).toBe(0);
    expect(result.perfect).toBe(false);
    // the reading is still honest — only what it is worth is zero
    expect(result.accuracy).toBe(1);
    expect(result.wpm).toBeGreaterThan(350);

    // and nothing was paid for it
    const rows = await pool.query(`SELECT 1 FROM xp_ledger WHERE source = 'race' AND ref_id = $1`, [id]);
    expect(rows.rowCount).toBe(0);
  });

  it('refuses to finish the same race twice', async () => {
    const race = await call('POST', '/race', playerToken, { difficulty: 3 });
    const id = race.json().id as string;
    expect((await call('POST', `/race/${id}/finish`, playerToken, { typed: TEXT })).statusCode).toBe(200);

    // otherwise a racer could keep submitting until they liked the number, and
    // keep being paid for it
    const again = await call('POST', `/race/${id}/finish`, playerToken, { typed: TEXT });
    expect(again.statusCode).toBe(409);
    expect(again.json().code).toBe('ALREADY_FINISHED');
  });

  it('will not let one racer finish another racer race', async () => {
    const other = await register('raceThief', '10.77.0.3');
    const race = await call('POST', '/race', playerToken, { difficulty: 3 });
    const id = race.json().id as string;
    const res = await call('POST', `/race/${id}/finish`, other.token, { typed: TEXT });
    expect(res.statusCode).toBe(404);
  });

  it('pays no XP, however well it was typed and however many times a finish is retried', async () => {
    const paid = async (): Promise<number> =>
      Number((await pool.query<{ n: string }>(`SELECT COALESCE(SUM(amount), 0)::text n FROM xp_ledger WHERE user_id = $1`, [playerId])).rows[0]!.n);
    const before = await paid();
    const race = await call('POST', '/race', playerToken, { difficulty: 3 });
    const id = race.json().id as string;
    await typedFor(id, 25); // a run a person could type, so it is one that counts
    expect((await call('POST', `/race/${id}/finish`, playerToken, { typed: TEXT })).json()).toMatchObject({ perfect: true, xpAwarded: 0 });
    await call('POST', `/race/${id}/finish`, playerToken, { typed: TEXT }); // rejected
    expect(await paid()).toBe(before);
    expect((await pool.query(`SELECT 1 FROM xp_ledger WHERE source = 'race' AND ref_id = $1`, [id])).rowCount).toBe(0);
    // it is still a race that counts for the typing badges: saved with its score
    expect((await pool.query<{ score: number }>(`SELECT score FROM race_games WHERE id = $1`, [id])).rows[0]!.score).toBeGreaterThan(0);
  });

  it('lists a racer best runs', async () => {
    const res = await call('GET', '/race/best', playerToken);
    expect(res.statusCode).toBe(200);
    expect(res.json().racesByMode.forgiving.length).toBeGreaterThan(0);
    expect(res.json().racesByMode.forgiving[0]).toHaveProperty('wpm');
  });

  it('refuses a text too short to be a race', async () => {
    const res = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} tiny`,
      body: 'kurt',
      difficulty: 1,
    });
    expect(res.statusCode).toBe(400);
  });

  it('keeps race curation to admins', async () => {
    const res = await call('GET', '/admin/race/texts', playerToken);
    expect(res.statusCode).toBe(404);
  });

  // ---- varieties, accent modes, and what a keyboard actually sends ---------

  const SORANI = 'ڕۆژێکی خۆش بوو، چووینە باخچەکە و گوڵمان چنی.';
  /** TEXT as somebody without the accented keys types it */
  const PLAIN = TEXT.replace(/ê/g, 'e').replace(/î/g, 'i').replace(/û/g, 'u');

  async function race(payload: Record<string, unknown>): Promise<{ id: string; body: string; json: Record<string, unknown> }> {
    const res = await call('POST', '/race', playerToken, payload);
    expect(res.statusCode, res.body).toBe(200);
    return { id: res.json().id, body: res.json().text.body, json: res.json() };
  }

  it('hands a racer a text in the variety they asked for, and never the other', async () => {
    const created = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} soranî`,
      body: SORANI,
      language: 'ckb',
      difficulty: 3,
    });
    expect(created.statusCode, created.body).toBe(201);

    const sorani = await race({ length: 3, dialect: 'sorani' });
    expect(sorani.body).toBe(SORANI);
    expect(sorani.json).toMatchObject({ dialect: 'sorani', text: { language: 'ckb' } });

    // a Kurmancî racer (and an older app that does not say) is handed Kurmancî
    for (let i = 0; i < 6; i++) {
      const kurmanci = await race(i % 2 ? { length: 3 } : { difficulty: 3, dialect: 'kurmanci' });
      expect(kurmanci.json).toMatchObject({ dialect: 'kurmanci', text: { language: 'kmr' } });
    }
  });

  it('says the pool is empty for a variety with no texts at that length', async () => {
    await pool.query(`UPDATE race_texts SET active = false WHERE language = 'ckb' AND difficulty = 1`);
    const res = await call('POST', '/race', playerToken, { length: 1, dialect: 'sorani' });
    expect(res.statusCode).toBe(503);
    expect(res.json().code).toBe('EMPTY_RACE_POOL');
  });

  it('stores the accent mode and scores the race in it', async () => {
    const strict = await race({ length: 3, accentMode: 'strict' });
    expect(strict.json.accentMode).toBe('strict');
    await typedFor(strict.id, 25);
    const strictDone = (await call('POST', `/race/${strict.id}/finish`, playerToken, { typed: PLAIN })).json();
    expect(strictDone.accentMode).toBe('strict');
    expect(strictDone.accuracy).toBeLessThan(1);
    expect(strictDone.accentMisses).toBe(6);

    const forgiving = await race({ length: 3, accentMode: 'forgiving' });
    await typedFor(forgiving.id, 25);
    const forgivingDone = (await call('POST', `/race/${forgiving.id}/finish`, playerToken, { typed: PLAIN })).json();
    expect(forgivingDone.accuracy).toBe(1);
    expect(forgivingDone.accentMisses).toBe(6);
    // seven accented letters reached: the ş was typed with its accent
    expect(forgivingDone.accented).toBe(7);
    expect(forgivingDone.perfect).toBe(false);

    const row = await pool.query(`SELECT accent_mode, accent_misses, errors FROM race_games WHERE id = $1`, [strict.id]);
    expect(row.rows[0]).toEqual({ accent_mode: 'strict', accent_misses: 6, errors: 6 });
  });

  /*
   * Migrations run while the previous release still serves, and it starts races without a mode or variety. That must
   * still work, scored strictly as typed.
   */
  it('takes a race started the way the previous release starts one, and scores it strictly', async () => {
    const text = await pool.query<{ id: string }>(`SELECT id FROM race_texts WHERE title = $1`, [`it_${suffix} welat`]);
    const started = await pool.query<{ id: string; accent_mode: string; dialect: string }>(
      `INSERT INTO race_games (user_id, text_id) VALUES ($1, $2) RETURNING id, accent_mode, dialect`,
      [playerId, text.rows[0]!.id],
    );
    expect(started.rows[0]).toMatchObject({ accent_mode: 'strict', dialect: 'kurmanci' });
    await typedFor(started.rows[0]!.id, 25);
    const done = (await call('POST', `/race/${started.rows[0]!.id}/finish`, playerToken, { typed: PLAIN })).json();
    expect(done).toMatchObject({ accentMode: 'strict', accentMisses: 6 });
    expect(done.accuracy).toBeLessThan(1);
  });

  it('refuses an accent mode or a variety it does not know', async () => {
    expect((await call('POST', '/race', playerToken, { accentMode: 'lazy' })).statusCode).toBe(400);
    expect((await call('POST', '/race', playerToken, { dialect: 'zazaki' })).statusCode).toBe(400);
  });

  it('keeps a personal best per accent mode, and the first race is not one', async () => {
    const first = await race({ length: 3, accentMode: 'hidden' });
    await typedFor(first.id, 30);
    const one = (await call('POST', `/race/${first.id}/finish`, playerToken, { typed: TEXT })).json();
    expect(one.personalBest).toBe(false);
    expect(one.best).toBeNull();

    const faster = await race({ length: 3, accentMode: 'hidden' });
    await typedFor(faster.id, 15);
    const quick = (await call('POST', `/race/${faster.id}/finish`, playerToken, { typed: TEXT })).json();
    expect(quick.personalBest).toBe(true);
    expect(quick.best).toEqual({ wpm: one.wpm, accuracy: one.accuracy });

    const slower = await race({ length: 3, accentMode: 'hidden' });
    await typedFor(slower.id, 40);
    const slow = (await call('POST', `/race/${slower.id}/finish`, playerToken, { typed: TEXT })).json();
    expect(slow.personalBest).toBe(false);
    // the run still to beat is the fast one
    expect(slow.best).toEqual({ wpm: quick.wpm, accuracy: quick.accuracy });

    const best = (await call('GET', '/race/best?accentMode=hidden', playerToken)).json();
    expect(best.racesByMode.hidden).toHaveLength(3);
    expect(best.racesByMode.hidden.every((r: { accentMode: string }) => r.accentMode === 'hidden')).toBe(true);
    expect(best.personalBests.hidden).toEqual(best.racesByMode.hidden[0]);
    // filtered to one mode
    expect(best.personalBests.strict).toBeNull();
    expect(best.racesByMode.strict).toEqual([]);

    const all = (await call('GET', '/race/best', playerToken)).json();
    expect(Object.keys(all.personalBests).sort()).toEqual(['forgiving', 'hidden', 'strict']);
    expect(Object.keys(all.racesByMode).sort()).toEqual(['forgiving', 'hidden', 'strict']);
    expect(all.personalBests.hidden).not.toBeNull();
    expect(all.personalBests.forgiving).not.toBeNull();
  });

  /* Best runs are ranked only against runs in the same accent mode, as the personal best is. */
  it('ranks best runs only against runs in the same accent mode', async () => {
    const strict = await race({ length: 3, accentMode: 'strict' });
    await typedFor(strict.id, 60);
    const slow = (await call('POST', `/race/${strict.id}/finish`, playerToken, { typed: TEXT })).json();
    const forgiving = await race({ length: 3, accentMode: 'forgiving' });
    await typedFor(forgiving.id, 6);
    const fast = (await call('POST', `/race/${forgiving.id}/finish`, playerToken, { typed: PLAIN })).json();
    expect(fast.score).toBeGreaterThan(slow.score);

    const { racesByMode, personalBests } = (await call('GET', '/race/best', playerToken)).json();
    for (const mode of ['strict', 'forgiving', 'hidden'] as const) {
      const runs = racesByMode[mode] as Array<{ accentMode: string; score: number }>;
      expect(runs.every((r) => r.accentMode === mode), mode).toBe(true);
      expect(runs.map((r) => r.score), mode).toEqual(runs.map((r) => r.score).sort((x, y) => y - x));
      expect(personalBests[mode], mode).toEqual(runs[0]?.score ? runs[0] : null);
    }
    // the fast forgiving run tops its own list, and the strict list is topped
    // by a strict run that scored less
    expect(racesByMode.forgiving[0].score).toBe(fast.score);
    expect(personalBests.strict.score).toBeLessThan(fast.score);
  });

  it('scores one missed letter as one letter, not the rest of the text', async () => {
    const r = await race({ length: 3, accentMode: 'strict' });
    await typedFor(r.id, 25);
    const done = (await call('POST', `/race/${r.id}/finish`, playerToken, { typed: TEXT.slice(1) })).json();
    expect(done.correctChars).toBe([...TEXT].length - 1);
    expect(done.accuracy).toBeGreaterThan(0.95);
    expect(done.score).toBeGreaterThan(0);
  });

  it('does not count a dead key’s accent as the last letter', async () => {
    const r = await race({ length: 3, accentMode: 'strict' });
    await typedFor(r.id, 25);
    // the racer pressed ^ for the final letter and the app sent what the field held
    const typed = TEXT.replace(/m\.$/, 'ˆ');
    const done = (await call('POST', `/race/${r.id}/finish`, playerToken, { typed })).json();
    expect(done.perfect).toBe(false);
    expect(done.errors).toBe(0);
    expect(done.correctChars).toBe([...TEXT].length - 2);
  });

  it('saves a pasted text the way a keyboard types it, and warns about what nobody can type', async () => {
    const pasted = 'Ew\u00a0dibêje: “Kafe\u0301 û çay”— ji bo te…';
    const res = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix}  pasted `,
      body: pasted,
      difficulty: 2,
    });
    expect(res.statusCode, res.body).toBe(201);
    const text = res.json();
    expect(text.body).toBe('Ew dibêje: "Kafé û çay"- ji bo te...');
    expect(text.title).toBe(`it_${suffix} pasted`);
    expect(text.untypeable).toEqual([{ char: 'é', codePoint: 'U+00E9', count: 1 }]);
    const stored = await pool.query(`SELECT body FROM race_texts WHERE id = $1`, [text.id]);
    expect(stored.rows[0].body).toBe(text.body);

    // and the list shows the warning for texts already saved
    const list = (await call('GET', '/admin/race/texts', adminToken)).json();
    const listed = list.texts.find((t: { id: string }) => t.id === text.id);
    expect(listed.untypeable).toHaveLength(1);
  });

  it('saves a Soranî text copied out of a PDF as its letters, with nothing to warn about', async () => {
    // a PDF hands over every letter as its shaped presentation form
    const shaped = SORANI.replace(/ک/g, 'ﻛ').replace(/ی/g, 'ﯼ').replace(/و/g, 'ﻮ');
    expect(shaped).not.toBe(SORANI);
    const res = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} pdf`,
      body: shaped,
      language: 'ckb',
      difficulty: 2,
      active: false,
    });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().body).toBe(SORANI);
    expect(res.json().untypeable).toEqual([]);
  });

  it('refuses a text that is too short once its spaces are tidied, and an unknown language', async () => {
    const spaced = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} spaced`,
      body: 'ez        ji       welat',
      difficulty: 1,
    });
    expect(spaced.statusCode).toBe(400);
    expect(spaced.json().code).toBe('TEXT_TOO_SHORT');

    const unknown = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} unknown`,
      body: TEXT,
      language: 'xx',
      difficulty: 1,
    });
    expect(unknown.statusCode).toBe(400);
  });

  /*
   * The language decides who is handed a text, so a Soranî text labelled Kurmancî would reach racers who cannot type a
   * letter of it.
   */
  it('refuses a text whose script says it is in the other variety, and says which', async () => {
    const sorani = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} mislabelled`,
      body: SORANI,
      difficulty: 1,
    });
    expect(sorani.statusCode).toBe(400);
    expect(sorani.json()).toMatchObject({ code: 'TEXT_LANGUAGE_MISMATCH', details: { language: 'ckb' } });

    const kurmanci = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} mislabelled`,
      body: TEXT,
      language: 'ckb',
      difficulty: 1,
    });
    expect(kurmanci.statusCode).toBe(400);
    expect(kurmanci.json()).toMatchObject({ code: 'TEXT_LANGUAGE_MISMATCH', details: { language: 'kmr' } });

    // nor can a saved text be edited into the other variety's script
    const saved = await call('POST', '/admin/race/texts', adminToken, {
      title: `it_${suffix} relabel`,
      body: TEXT,
      difficulty: 1,
      active: false,
    });
    expect(saved.statusCode, saved.body).toBe(201);
    const edited = await call('PUT', `/admin/race/texts/${saved.json().id}`, adminToken, {
      title: `it_${suffix} relabel`,
      body: SORANI,
      language: 'kmr',
      difficulty: 1,
      active: false,
    });
    expect(edited.statusCode).toBe(400);
    expect(edited.json().code).toBe('TEXT_LANGUAGE_MISMATCH');
    const stored = await pool.query(`SELECT body, language FROM race_texts WHERE id = $1`, [saved.json().id]);
    expect(stored.rows[0]).toEqual({ body: TEXT, language: 'kmr' });
  });

  /*
   * Migration 157 labels texts saved before it by their script, with the count the save now uses (@kurda/shared
   * `scriptDialect`). Its statement runs here against a same-named table local to this transaction, so no real text is
   * touched.
   */
  it('labels the texts saved before by their script, as the save reads it (migration 157)', async () => {
    const file = '../../migrations/1751000157000_race-accent-modes.js';
    const migration = (await import(file)) as { up: (pgm: unknown) => void };
    const statements: string[] = [];
    migration.up(
      new Proxy({}, { get: (_t, op) => (op === 'sql' ? (sql: string) => statements.push(sql) : () => undefined) }),
    );
    const relabel = statements.find((sql) => /UPDATE race_texts/.test(sql));
    expect(relabel).toBeTruthy();

    const texts: Array<[body: string, label: string, expected: string]> = [
      [SORANI, 'kmr', 'ckb'], // saved without changing the screen's first choice
      [SORANI.replace(/ک/g, 'ﻛ').replace(/و/g, 'ﻮ'), 'kmr', 'ckb'], // and copied out of a PDF
      [TEXT, 'ckb', 'kmr'],
      [TEXT, 'Kurmanji', 'kmr'],
      [SORANI, 'sorani', 'ckb'],
      [`${TEXT} کوردی`, 'kmr', 'kmr'], // a word of the other script is not the text
      ['12 34 56 78 90 - 12 34 56 !', 'sor', 'ckb'], // no letters: the label is all there is
      ['12 34 56 78 90 - 12 34 56 !', 'en', 'kmr'],
    ];
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `CREATE TEMP TABLE race_texts (n int PRIMARY KEY, id uuid NOT NULL DEFAULT gen_random_uuid(),
                                       body text NOT NULL, language text NOT NULL) ON COMMIT DROP`,
      );
      for (const [n, [body, label]] of texts.entries()) {
        await client.query(`INSERT INTO race_texts (n, body, language) VALUES ($1, $2, $3)`, [n, body, label]);
      }
      await client.query(relabel!);
      const rows = await client.query<{ language: string }>(`SELECT language FROM race_texts ORDER BY n`);
      expect(rows.rows.map((r) => r.language)).toEqual(texts.map(([, , expected]) => expected));
      // and the save agrees with every one it could tell
      for (const [body, , expected] of texts) {
        const script = scriptDialect(body);
        if (script) expect(typingLanguage(script)).toBe(expected);
      }
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  /*
   * Texts saved before normalisation are still stored as pasted; a decomposed one must be handed out and scored as a
   * keyboard types it.
   */
  it('hands out and scores an old text stored decomposed as the text a keyboard types', async () => {
    await pool.query(`UPDATE race_texts SET active = false WHERE difficulty = 2`);
    const decomposed = TEXT.normalize('NFD');
    expect(decomposed).not.toBe(TEXT);
    await pool.query(
      `INSERT INTO race_texts (title, body, language, difficulty, active) VALUES ($1, $2, 'kmr', 2, true)`,
      [`it_${suffix} decomposed`, decomposed],
    );
    const r = await race({ length: 2, accentMode: 'strict' });
    expect(r.body).toBe(TEXT);
    await typedFor(r.id, 25);
    const done = (await call('POST', `/race/${r.id}/finish`, playerToken, { typed: TEXT })).json();
    expect(done.perfect).toBe(true);
    expect(done.accuracy).toBe(1);
  });

  // ---- built-in texts (race-texts-seed.ts) ---------------------------------

  describe('with built-in texts', () => {
    let readerToken = '';
    const BUILT_IN = 'ئەمڕۆ ڕۆژین یەکەم ڕۆژیەتی لە قوتابخانە نوێیەکە.';

    async function raceAs(payload: Record<string, unknown>): Promise<RaceGameView> {
      const res = await call('POST', '/race', readerToken, payload);
      expect(res.statusCode, res.body).toBe(200);
      return res.json() as RaceGameView;
    }

    beforeAll(async () => {
      // a racer of their own, so these starts stay clear of the first racer's rate limit
      readerToken = (await register('raceReader', '10.77.0.4')).token;
      await pool.query(`UPDATE race_texts SET active = false WHERE language = 'ckb' AND difficulty = 2`);
      await pool.query(
        `INSERT INTO race_texts (title, body, language, difficulty, active, source_key) VALUES ($1, $2, 'ckb', 2, true, $3)`,
        ['پێنووسی شین', BUILT_IN, `story:it-${suffix}:ckb:0000000a`],
      );
    });

    it('says where a built-in text comes from, and nothing for an admin’s own', async () => {
      expect(await raceAs({ length: 2, dialect: 'sorani' })).toMatchObject({ text: { title: 'پێنووسی شین', body: BUILT_IN, source: 'story' } });
      expect((await raceAs({ length: 2 })).text.source).toBeNull();
    });

    it('puts off the texts a racer had lately, so none comes twice running', async () => {
      await pool.query(`UPDATE race_texts SET active = false WHERE language = 'kmr' AND difficulty = 1`);
      const bodies = ['Rojîn pênûsa xwe ya şîn dibe dibistanê.', 'Berfîn li kêleka Rojînê rûdine û dikene.', 'Mamoste dibêje ku em navê xwe binivîsin.'];
      for (const [n, body] of bodies.entries()) {
        expect((await call('POST', '/admin/race/texts', adminToken, { title: `it_${suffix} nû ${n}`, body, difficulty: 1 })).statusCode).toBe(201);
      }
      const seen: string[] = [];
      for (let i = 0; i < 6; i++) seen.push((await raceAs({ length: 1 })).text.body);
      expect(new Set(seen.slice(0, 3))).toEqual(new Set(bodies));
      // once all three are recent, the one raced longest ago comes back first
      expect(seen.slice(3)).toEqual(seen.slice(0, 3));
    });

    it('switches a built-in text off rather than deleting it, and says why', async () => {
      const listed = (await call('GET', '/admin/race/texts', adminToken)).json().texts as CuratedRaceText[];
      const builtIn = listed.find((t) => t.sourceKey === `story:it-${suffix}:ckb:0000000a`)!;
      expect(builtIn).toMatchObject({ source: 'story', curatedAt: null, active: true });

      const removed = await call('DELETE', `/admin/race/texts/${builtIn.id}`, adminToken);
      expect(removed.statusCode).toBe(409);
      expect(removed.json().code).toBe('BUILT_IN_TEXT');

      const off = await call('PUT', `/admin/race/texts/${builtIn.id}`, adminToken, { ...builtIn, active: false });
      expect(off.statusCode, off.body).toBe(200);
      expect(off.json()).toMatchObject({ active: false, source: 'story' });
      expect(off.json().curatedAt).not.toBeNull();
      expect((await call('POST', '/race', readerToken, { length: 2, dialect: 'sorani' })).json().code).toBe('EMPTY_RACE_POOL');
    });
  });
});
