/** Lessons in the learner's lesson language against real Postgres: the setting, delivery, grading, practice and the map. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { DeliveredExercise } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from './repository.js';
import { GdprService } from '../gdpr/service.js';
import { ContentAdminService } from './admin-service.js';
import { activate } from '../test/activate.js';
import { removeCourses } from '../test/courses.js';
import { useLessonCatalogues } from './lesson-i18n.js';

const DATABASE_URL = process.env.DATABASE_URL;
const FIXTURES = new URL('./fixtures/lesson-i18n/', import.meta.url);

describe.skipIf(!DATABASE_URL)('lessons in the learner’s language (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let token: string;
  let userId: string;
  let courseId: string;
  let skillId: string;
  let lessonId: string;
  const ex: Record<string, string> = {};
  const suffix = Date.now().toString(36);

  const authed = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.31.0.1' });
  type View = { sessionId: string; exercises: Array<DeliveredExercise & { id: string }>; grammarMd: string | null; lessonLang: string };
  const item = (view: View, id: string) => view.exercises.find((e) => e.id === id)!;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    useLessonCatalogues({ from: FIXTURES });
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);

    courseId = await repo.createCourse({ slug: `lang-${suffix}`, dialect: 'kurmanji', titleKu: 'Rêya Kurmancî', titleEn: 'The Kurmanji Path' });
    const unitId = await repo.createUnit(courseId, 1, 'Silav', 'Hello');
    skillId = await repo.createSkill(unitId, 1, 'Silav!', 'Hello!');
    await repo.setGrammarNote(skillId, '**Ez sêvê dixwim.** I’m eating the apple: the verb comes last.');
    lessonId = await repo.createLesson(skillId, 1, 'Xwarin', 'Eating and drinking');
    ex.meaning = await repo.addExercise(lessonId, 1, 'multiple_choice', {
      ask: 'meaning',
      say: 'Ez sêvê dixwim.',
      prompt: 'Ez sêvê dixwim.',
      options: ['I’m eating the apple.', 'I’m drinking tea.', 'I’m eating bread.'],
      correctIndex: 0,
      new: [{ ku: 'sêv', en: 'apple' }],
    });
    ex.toEnglish = await repo.addExercise(lessonId, 2, 'translate', { ask: 'to-english', say: 'Ez sêvê dixwim.', prompt: 'Ez sêvê dixwim.', accepted: ['I’m eating the apple.', 'I eat the apple.'] });
    ex.toKurdish = await repo.addExercise(lessonId, 3, 'translate', { ask: 'to-kurdish', prompt: 'I’m drinking tea.', cue: 'to two people', accepted: ['Ez çayê vedixwim.'] });
    ex.pairs = await repo.addExercise(lessonId, 4, 'match_pairs', { pairs: [{ left: 'sêv', right: 'apple' }, { left: 'çay', right: 'tea' }, { left: 'av', right: 'water' }] });
    ex.talk = await repo.addExercise(lessonId, 5, 'conversation', {
      id: `lang${suffix}`.slice(0, 32),
      speakers: [{ name: 'Hamo', character: 'hamo' }, { learner: true }],
      lines: [
        { speaker: 1, text: 'Silav, Hamo!', en: 'Hello, Hamo!' },
        { speaker: 0, text: 'Silav! Çay?', en: 'Hello! Tea?' },
        { speaker: 1, text: 'Erê, spas!', en: 'Yes, thanks!' },
      ],
      prompt: 'What does Hamo give you?',
      options: ['Tea', 'Water'],
      correctIndex: 0,
    });
    await repo.publishLesson(lessonId);

    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `lang_${suffix}@it.kurda.app`, username: `lang_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: '10.31.0.2',
    });
    await activate(app, pool, reg);
    token = reg.json().tokens.accessToken;
    userId = reg.json().user.id;
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await removeCourses(pool, [courseId]);
    await pool.end();
    await app.close();
    useLessonCatalogues({ from: new URL('../../content/lessons/road/i18n/', import.meta.url) });
  });

  it('has no lesson language for a Kurmancî app until one is chosen', async () => {
    const set = await authed('PATCH', '/me', { locale: 'ku' });
    expect(set.statusCode).toBe(200);
    expect(set.json().user).toMatchObject({ locale: 'ku', lessonLocale: null, lessonLang: null });
  });

  it('sets the lesson language, refuses one lessons do not come in, and follows the app again on null', async () => {
    expect((await authed('PATCH', '/me', { lessonLocale: 'ku' })).statusCode).toBe(400);
    const set = await authed('PATCH', '/me', { lessonLocale: 'de' });
    expect(set.statusCode).toBe(200);
    expect(set.json().user).toMatchObject({ locale: 'ku', lessonLocale: 'de', lessonLang: 'de' });
    expect((await authed('GET', '/me')).json().user).toMatchObject({ lessonLocale: 'de', lessonLang: 'de' });

    const cleared = await authed('PATCH', '/me', { lessonLocale: null, locale: 'nl' });
    expect(cleared.json().user).toMatchObject({ lessonLocale: null, lessonLang: 'nl' });
    await authed('PATCH', '/me', { lessonLocale: 'de', locale: 'ku' });
  });

  it('keeps the choice in the personal-data export', async () => {
    const out = (await new GdprService(pool).buildExport(userId)) as { user: { lesson_locale: string | null } };
    expect(out.user.lesson_locale).toBe('de');
  });

  let view: View;

  it('delivers the lesson in German, its Kurdish untouched', async () => {
    const res = await authed('GET', `/lessons/${lessonId}/session`);
    expect(res.statusCode).toBe(200);
    view = res.json();
    expect(view.lessonLang).toBe('de');
    expect(view.grammarMd).toBe('**Ez sêvê dixwim.** Ich esse den Apfel: Das Verb steht am Ende.');

    const meaning = item(view, ex.meaning!);
    expect(meaning).toMatchObject({ prompt: 'Ez sêvê dixwim.', meaningLang: 'de', newWords: [{ ku: 'sêv', en: 'Apfel' }] });
    expect([...meaning.options!].sort()).toEqual(['Ich esse Brot.', 'Ich esse den Apfel.', 'Ich trinke Tee.']);
    expect(item(view, ex.toEnglish!)).toMatchObject({ prompt: 'Ez sêvê dixwim.', meaningLang: 'de' });
    expect(item(view, ex.toKurdish!)).toMatchObject({ prompt: 'Ich trinke Tee.', cue: 'zu zwei Personen' });
    expect([...item(view, ex.pairs!).rights!].sort()).toEqual(['Apfel', 'Tee', 'Wasser']);
    expect([...item(view, ex.pairs!).lefts!].sort()).toEqual(['av', 'sêv', 'çay']);
    const talk = item(view, ex.talk!);
    expect(talk.lines!.map((l) => l.en)).toEqual(['Hallo, Hamo!', 'Hallo! Tee?', 'Ja, danke!']);
    expect(talk.lines!.map((l) => l.text)).toEqual(['Silav, Hamo!', 'Silav! Çay?', 'Erê, spas!']);
    expect(talk.prompt).toBe('Was gibt Hamo dir?');
    expect(JSON.stringify(view)).not.toContain('I’m eating the apple');
  });

  it('grades a typed meaning in German, and a choice and a match as shown', async () => {
    const answer = (exerciseId: string, body: unknown) => authed('POST', `/sessions/${view.sessionId}/answers`, { exerciseId, answer: body });
    expect((await answer(ex.toEnglish!, { text: 'ich esse einen apfel' })).json()).toMatchObject({ verdict: 'correct', accepted: true });
    const meaning = item(view, ex.meaning!);
    expect((await answer(ex.meaning!, { choice: meaning.options!.indexOf('Ich esse den Apfel.') })).json()).toMatchObject({ verdict: 'correct' });
    const matches = [{ left: 'sêv', right: 'Apfel' }, { left: 'çay', right: 'Tee' }, { left: 'av', right: 'Wasser' }];
    expect((await answer(ex.pairs!, { matches })).json()).toMatchObject({ verdict: 'correct' });
    const talk = item(view, ex.talk!);
    const wrong = await answer(ex.talk!, { choice: talk.options!.indexOf('Wasser') });
    expect(wrong.json()).toMatchObject({ verdict: 'wrong', correction: 'Tee' });
  });

  it('says what was missed in German at the end', async () => {
    const done = await authed('POST', `/sessions/${view.sessionId}/complete`);
    expect(done.statusCode).toBe(200);
    expect(done.json().mistakes).toEqual([{ exerciseId: ex.talk, verdict: 'wrong', prompt: 'Was gibt Hamo dir?', correction: 'Tee' }]);
  });

  it('shows and grades a resumed lesson in the language chosen since', async () => {
    const first = (await authed('GET', `/lessons/${lessonId}/session`)).json() as View;
    await authed('PATCH', '/me', { lessonLocale: 'ar' });
    const again = (await authed('GET', `/sessions/${first.sessionId}`)).json() as View;
    expect(again.sessionId).toBe(first.sessionId);
    expect(again.lessonLang).toBe('ar');
    expect(item(again, ex.toEnglish!).meaningLang).toBe('ar');
    const typed = await authed('POST', `/sessions/${first.sessionId}/answers`, { exerciseId: ex.toEnglish, answer: { text: 'انا آكُل التفاحه' } });
    expect(typed.json()).toMatchObject({ verdict: 'correct', accepted: true });
    await authed('PATCH', '/me', { lessonLocale: 'de' });
  });

  it('names the map in Kurmancî in the Kurmancî app, its lessons still explained in German', async () => {
    const map = (await authed('GET', `/courses/${courseId}/map`)).json();
    expect(map.lessonLang).toBe('de');
    expect(map.course.title).toBe('Rêya Kurmancî');
    expect(map.units[0].title).toBe('Silav');
    expect(map.units[0].skills[0].title).toBe('Silav!');
    expect(map.units[0].skills[0].lessons[0].title).toBe('Xwarin');
  });

  it('names the map’s units, skills and lessons in German where the app is in no Kurdish', async () => {
    await authed('PATCH', '/me', { locale: 'en' });
    const map = (await authed('GET', `/courses/${courseId}/map`)).json();
    expect(map.lessonLang).toBe('de');
    expect(map.course.title).toBe('Der Kurmancî-Weg');
    expect(map.units[0].title).toBe('Hallo');
    expect(map.units[0].skills[0].title).toBe('Hallo!');
    expect(map.units[0].skills[0].lessons[0].title).toBe('Essen und Trinken');
    const tips = (await authed('GET', `/skills/${skillId}/grammar`)).json();
    expect(tips).toMatchObject({ lessonLang: 'de', grammarMd: '**Ez sêvê dixwim.** Ich esse den Apfel: Das Verb steht am Ende.', words: [{ ku: 'sêv', en: 'Apfel' }] });
  });

  it('tells the lesson editor which languages lack a translation of its texts', async () => {
    const detail = await new ContentAdminService(pool).getLesson(lessonId);
    // the German fixture has every text of this lesson; the Arabic and Turkish ones only a few
    expect(detail!.untranslated.map((u) => u.lang)).toEqual(['ar', 'tr']);
  });

  it('practises a missed item in German too', async () => {
    const started = await authed('POST', '/practice/session', { exerciseIds: [ex.toEnglish] });
    expect(started.statusCode).toBe(200);
    const session = started.json() as { sessionId: string; exercises: Array<DeliveredExercise & { id: string }> };
    expect(session.exercises[0]).toMatchObject({ id: ex.toEnglish, meaningLang: 'de' });
    const graded = await authed('POST', `/practice/sessions/${session.sessionId}/answers`, { exerciseId: ex.toEnglish, answer: { text: 'Ich esse den Apfel' } });
    expect(graded.json()).toMatchObject({ verdict: 'correct' });
  });
});
