/** Dictionary search against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { DictionaryRepository } from './repository.js';
import { dictionaryKey, letterKey } from '@kurda/shared';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('dictionary search (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let repo: DictionaryRepository;
  let token: string;
  const ids: string[] = [];
  let kurdishOnlyId = '';
  const suffix = Date.now().toString(36);
  // letters only, as a headword key keeps them (digits are dropped)
  const letters = suffix.replace(/[^a-z]/g, '').padEnd(4, 'q');

  const authed = (url: string) =>
    app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.95.0.1' });

  async function entry(headword: string, pos: 'noun' | 'verb', def: string): Promise<string> {
    const id = await repo.createEntry(headword);
    await repo.addSense(id, 1, pos, def);
    ids.push(id);
    return id;
  }

  /** A curated word written as migrations and the admin screen write one: both keys, the games' with diacritics. */
  async function curated(headword: string, def: string): Promise<void> {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games)
       VALUES ($1, $2, $3, 'kurmanji', true) RETURNING id`,
      [headword, letterKey(headword), dictionaryKey(headword)],
    );
    const id = res.rows[0]!.id;
    await repo.addSense(id, 1, 'noun', def);
    ids.push(id);
  }

  /** A word in either Kurdish, with an English meaning or, like a game guess nobody has written one for, none. */
  async function word(headword: string, dialect: 'kurmanji' | 'sorani', def: string | null): Promise<void> {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect) VALUES ($1, $2, $3, $4) RETURNING id`,
      [headword, letterKey(headword), dictionaryKey(headword), dialect],
    );
    const id = res.rows[0]!.id;
    if (def !== null) await repo.addSense(id, 1, 'noun', def);
    ids.push(id);
  }

  /** A word defined in Kurdish and nothing else, which is most of an imported lexicon. */
  async function kurdishOnly(headword: string, def: string): Promise<string> {
    const id = await repo.createEntry(headword);
    await repo.addSense(id, 1, 'noun', undefined, def);
    ids.push(id);
    return id;
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    repo = new DictionaryRepository(pool);

    await entry('sêv', 'noun', 'apple');
    await entry('ser', 'noun', 'head; top');
    await entry('şev', 'noun', 'night');
    await entry('mamoste', 'noun', 'teacher');
    await curated('pirtûkî', 'book');
    kurdishOnlyId = await kurdishOnly('hirmî', 'Fêkiyekî dardar e.');
    await entry(`berserker${letters}`, 'noun', `a fierce fighter ${letters}`);
    await entry(`kxa${letters}`, 'noun', `great ${letters}`);
    await entry(`kxb${letters}`, 'verb', `to eat ${letters}`);

    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `dict_${suffix}@it.kurda.app`, username: `dict_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: '10.95.0.2',
    });
    token = reg.json().tokens.accessToken;
  });

  afterAll(async () => {
    if (ids.length) await pool.query(`DELETE FROM dict_entries WHERE id = ANY($1)`, [ids]);
    await pool.query(`DELETE FROM users WHERE email = $1`, [`dict_${suffix}@it.kurda.app`]);
    await pool.end();
    await app.close();
  });

  it('normalized prefix "se" finds sêv, ser and şev', async () => {
    const res = await authed('/dictionary/search?q=se');
    expect(res.statusCode).toBe(200);
    const words = res.json().results.map((r: { headword: string }) => r.headword);
    expect(words).toEqual(expect.arrayContaining(['sêv', 'ser', 'şev']));
    expect(res.json().fuzzy).toBe(false);
  });

  it('is bidirectional: English "teacher" finds mamoste', async () => {
    const res = await authed('/dictionary/search?q=teacher');
    const words = res.json().results.map((r: { headword: string }) => r.headword);
    expect(words).toContain('mamoste');
  });

  it('finds a word from the middle of it, after the words that start that way', async () => {
    const res = await authed(`/dictionary/search?q=serker${letters}`);
    expect(res.statusCode).toBe(200);
    const hit = res.json().results.find((r: { headword: string }) => r.headword === `berserker${letters}`);
    expect(hit).toMatchObject({ matchType: 'contains' });
    expect(res.json().fuzzy).toBe(false);
  });

  it('ranks an English definition holding the whole word before one holding the letters', async () => {
    // both definitions hold "eat …"; only one holds it as a word of its own
    const res = await authed(`/dictionary/search?q=${encodeURIComponent(`eat ${letters}`)}`);
    const words = res.json().results.map((r: { headword: string }) => r.headword);
    expect(words).toEqual([`kxb${letters}`, `kxa${letters}`]);
  });

  it('finds the nearest spelling of a long word typed with a slip', async () => {
    const res = await authed(`/dictionary/search?q=berzerker${letters}`);
    expect(res.json().fuzzy).toBe(true);
    expect(res.json().results[0]).toMatchObject({ headword: `berserker${letters}`, matchType: 'fuzzy' });
  });

  it('falls back to fuzzy (1 edit) when nothing matches exactly', async () => {
    const res = await authed('/dictionary/search?q=mamoxte'); // one substitution
    expect(res.json().fuzzy).toBe(true);
    expect(res.json().results.map((r: { headword: string }) => r.headword)).toContain('mamoste');
  });

  it('mixed-script / emoji input returns empty, not 500', async () => {
    const res = await authed(`/dictionary/search?q=${encodeURIComponent('🙂🔥')}`);
    expect(res.statusCode).toBe(200);
    expect(res.json().results).toEqual([]);
  });

  it('an exact headword ranks first with its sense attached', async () => {
    const res = await authed('/dictionary/search?q=sêv');
    const first = res.json().results[0];
    expect(first).toMatchObject({ headword: 'sêv', matchType: 'exact', pos: 'noun', definitionEn: 'apple' });
  });

  /** After an import almost nothing has an English definition, so a hit must carry the Kurdish one. */
  it('carries the Kurdish definition when a word has no English one', async () => {
    const res = await authed('/dictionary/search?q=hirmî');
    // The migrated dictionary has its own hirmî, which ties with this one on every ranking key.
    const hit = res.json().results.find((r: { entryId: string }) => r.entryId === kurdishOnlyId);
    expect(hit).toMatchObject({ headword: 'hirmî', definitionEn: null, definitionKu: 'Fêkiyekî dardar e.' });
  });
  /**
   * Seeds the way real curated words are stored, with the games' key keeping diacritics; the search must read the
   * folded key meant for finding.
   */
  it('leaves out a word nobody has written a meaning for yet', async () => {
    await word(`bêwate${letters}`, 'kurmanji', null);
    await word(`bêwate${letters}tir`, 'kurmanji', 'a word with a meaning');
    const res = await authed(`/dictionary/search?q=${encodeURIComponent(`bêwate${letters}`)}`);
    const words = res.json().results.map((r: { headword: string }) => r.headword);
    expect(words).toEqual([`bêwate${letters}tir`]);
  });

  it('puts the learner’s own Kurdish first among equally good answers', async () => {
    await word(`ava${letters}`, 'kurmanji', `river ${letters}`);
    await word(`ڕووبار${letters}`, 'sorani', `river ${letters}`);
    const order = async (): Promise<string[]> =>
      (await authed(`/dictionary/search?q=${encodeURIComponent(`river ${letters}`)}`)).json().results.map((r: { dialect: string }) => r.dialect);
    // A road is sealed whole, so the dialect comes with the rest of it.
    await pool.query(`UPDATE users SET road_name = 'Rê', road_for = 'curious', road_level = 'new', road_sealed_at = now(), road_dialect = 'ckb' WHERE email = $1`, [
      `dict_${suffix}@it.kurda.app`,
    ]);
    expect(await order()).toEqual(['sorani', 'kurmanji']);
    await pool.query(`UPDATE users SET road_dialect = 'kmr' WHERE email = $1`, [`dict_${suffix}@it.kurda.app`]);
    expect(await order()).toEqual(['kurmanji', 'sorani']);
  });

  it('finds a curated word, typed with its diacritics or without', async () => {
    for (const q of ['pirtûkî', 'pirtuki', 'pirtû', 'pirtu']) {
      const res = await authed(`/dictionary/search?q=${encodeURIComponent(q)}`);
      const words = res.json().results.map((r: { headword: string }) => r.headword);
      expect(words, q).toContain('pirtûkî');
    }
  });
});
