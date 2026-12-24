/** The day's words someone has met, where they are said aloud, and the day's word as an entry, against real Postgres. */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { DAY_WORDS, dayWord, dayWordKurdish, lessonAudioKey, type DayWordId, type DayWordSound, type MetDayWord } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { DayWordsService } from './day-words.js';
import { DictionaryRepository } from './repository.js';
import { WordOfDayService } from './word-of-day-service.js';

const DATABASE_URL = process.env.DATABASE_URL;

/** The calendar day `n` days from now, in UTC. */
const day = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!DATABASE_URL)('the day’s words (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let repo: DictionaryRepository;
  let token: string;
  let userId: string;
  const entries: string[] = [];
  const recordings: string[] = [];
  const suffix = Date.now().toString(36);

  const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.97.0.1' });
  const handIn = async (news: object): Promise<MetDayWord[]> => {
    const res = await call('POST', '/me/day-words', news);
    expect(res.statusCode, res.body).toBe(200);
    return res.json().words as MetDayWord[];
  };
  const metOn = (n: number): { word: DayWordId; on: string } => ({ word: dayWord(day(n)), on: day(n) });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    repo = new DictionaryRepository(pool);
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `dw_${suffix}@it.kurda.app`, username: `dw_${suffix}`, password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: '10.97.0.2',
    });
    await activate(app, pool, reg);
    token = reg.json().tokens.accessToken;
    userId = reg.json().user.id;
  });

  afterEach(async () => {
    await pool.query(`DELETE FROM user_day_words WHERE user_id = $1`, [userId]);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await pool.query(`DELETE FROM dict_entries WHERE id = ANY($1)`, [entries]);
    await pool.query(`DELETE FROM lesson_audio WHERE key = ANY($1)`, [recordings]);
    await pool.end();
    await app.close();
  });

  it('keeps each word from the day it was met, however often it is handed in', async () => {
    expect((await call('GET', '/me/day-words')).json()).toEqual({ words: [] });
    await handIn({ met: [metOn(-1)] });
    const words = await handIn({ met: [metOn(-1), metOn(0)] });
    expect(words).toEqual([
      { word: dayWord(day(0)), metOn: day(0), known: 0, askedOn: null },
      { word: dayWord(day(-1)), metOn: day(-1), known: 0, askedOn: null },
    ]);
    expect((await call('GET', '/me/day-words')).json()).toEqual({ words });
  });

  it('leaves out a word on another day than its own and one from long ago, and takes the rest', async () => {
    const words = await handIn({ met: [{ word: dayWord(day(0)), on: day(-1) }, metOn(-20), metOn(5), metOn(-2)] });
    expect(words.map((w) => w.metOn)).toEqual([day(-2)]);
  });

  it('counts how many times running a word was known, once a day, and from nothing after a miss', async () => {
    const { word } = metOn(-6);
    await handIn({ met: [metOn(-6)] });
    const after = async (asked: object[]): Promise<MetDayWord> => (await handIn({ asked })).find((w) => w.word === word)!;
    expect(await after([{ word, right: true, on: day(-6) }]), 'not on its own day').toMatchObject({ known: 0, askedOn: null });
    expect(await after([{ word, right: true, on: day(-5) }])).toMatchObject({ known: 1, askedOn: day(-5) });
    expect(await after([{ word, right: false, on: day(-5) }]), 'the first answer of a day stands').toMatchObject({ known: 1, askedOn: day(-5) });
    expect(await after([{ word, right: false, on: day(0) }, { word, right: true, on: day(-2) }]), 'in the order of their days').toMatchObject({ known: 0, askedOn: day(0) });
    expect(await handIn({ asked: [{ word: metOn(-3).word, right: true, on: day(0) }] }), 'a word not met yet').toHaveLength(1);
  });

  it('refuses what is no word or no day, and a stranger’s list is their own', async () => {
    expect((await call('POST', '/me/day-words', { met: [{ word: 'wolf', on: day(0) }] })).statusCode).toBe(400);
    expect((await call('POST', '/me/day-words', { met: [{ word: 'tea', on: 'today' }] })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/me/day-words', remoteAddress: '10.97.0.3' })).statusCode).toBe(401);
  });

  it('says where each word is said aloud: the studio’s recording first, then the dictionary’s, in both Kurdishes', async () => {
    const tea = dayWordKurdish('tea', 'kmr');
    const key = lessonAudioKey(tea);
    const add = async (headword: string, dialect: string, url: string): Promise<void> => {
      const id = await repo.createEntry(headword, dialect);
      entries.push(id);
      await pool.query(`INSERT INTO dict_audio (entry_id, audio_url, dialect) VALUES ($1, $2, $3)`, [id, url, dialect]);
    };
    await add(tea, 'kurmanji', 'https://a.example/dict-tea.mp3');
    await add(dayWordKurdish('pomegranate', 'kmr'), 'kurmanji', 'https://a.example/hinar.mp3');
    await add(dayWordKurdish('pomegranate', 'ckb'), 'sorani', 'https://a.example/henar.mp3');
    const made = await pool.query(
      `INSERT INTO lesson_audio (key, text, media_key, url, content_type, duration_ms) VALUES ($1, $2, 'k', 'https://a.example/studio-tea.mp3', 'audio/mpeg', 700) ON CONFLICT DO NOTHING`,
      [key, tea],
    );
    if (made.rowCount) recordings.push(key);

    const sounds = await new DayWordsService(pool, { withCache: (_d: string, _i: string, _t: number, fn: () => Promise<unknown>) => fn() } as never).sounds();
    const of = (word: string, dialect: string): string | undefined => sounds.find((s: DayWordSound) => s.word === word && s.dialect === dialect)?.url;
    expect(of('tea', 'kmr')).toBe('https://a.example/studio-tea.mp3');
    expect([of('pomegranate', 'kmr'), of('pomegranate', 'ckb')]).toEqual(['https://a.example/hinar.mp3', 'https://a.example/henar.mp3']);
    expect(sounds.every((s) => (DAY_WORDS as readonly string[]).includes(s.word))).toBe(true);
    expect((await call('GET', '/dictionary/day-words')).json()).toEqual({ sounds: expect.any(Array) });
  });

  it('gives the dictionary the same word of the day as the window, by its Kurmancî name', async () => {
    const on = '2026-07-09';
    const word = dayWordKurdish(dayWord(on), 'kmr');
    entries.push(await repo.createEntry(word));
    const said = await new WordOfDayService(pool).today('UTC', new Date(`${on}T12:00:00Z`));
    expect(said).toMatchObject({ headword: word, dialect: 'kurmanji', date: on });
  });
});
