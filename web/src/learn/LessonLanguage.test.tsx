import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { LESSON_LANGS, type DeliveredExercise, type PlayableSession } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { LESSON_PATHS, SessionPlayer } from './SessionPlayer';
import { LessonLanguageSetting, asksForLessonLang } from './LessonLanguage';
import { Lesson } from '../pages/Lesson';

/*
 * Lessons in the learner's own language: meanings, lines and typed answers marked with it and set its way, the answer
 * compared in it, the calm question before a first lesson in a Kurmancî app, and the choice in Settings.
 */

let me: Record<string, unknown> = {};
let patched: unknown[] = [];
let sessions = 0;
let grade: () => unknown = () => ({ verdict: 'correct', accepted: true, duplicate: false });

beforeEach(() => {
  me = { id: 'me', username: 'me', emailVerified: true, locale: 'en', lessonLang: 'en', lessonLocale: null };
  patched = [];
  sessions = 0;
  localStorage.clear();
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      if (path === '/me' && init?.method === 'PATCH') {
        const body = JSON.parse(init.body as string) as { lessonLocale?: string };
        patched.push(body);
        me = { ...me, lessonLocale: body.lessonLocale, lessonLang: body.lessonLocale };
        return jsonResponse(200, { user: me });
      }
      if (path === '/me') return jsonResponse(200, { user: me });
      if (path.endsWith('/session')) {
        sessions += 1;
        return jsonResponse(200, { sessionId: 's1', lessonId: 'l1', expiresAt: '2030-01-01T00:00:00Z', completed: false, exercises: [german], answered: {}, grammarMd: null, lessonLang: 'de', dialect: 'kurmanji' });
      }
      if (init?.method === 'POST' && path.endsWith('/answers')) return jsonResponse(200, grade());
      return jsonResponse(404, { code: 'NOT_FOUND', message: 'no' });
    }),
  );
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const german: DeliveredExercise = {
  id: 'm1',
  type: 'multiple_choice',
  ask: 'meaning',
  prompt: 'Ez sêvê dixwim.',
  meaningLang: 'de',
  newWords: [{ ku: 'sêv', en: 'Apfel' }],
  cue: 'zu zwei Personen',
  options: ['Ich esse den Apfel.', 'Ich trinke Tee.', 'Ich esse Brot.'],
};

function lesson(exercises: DeliveredExercise[]): void {
  const session: PlayableSession = { sessionId: 's1', exercises, answered: {} };
  renderApp(<SessionPlayer session={session} kind="lesson" paths={LESSON_PATHS} dialect="kurmanji" exitTo="/app/learn" exitLabel="Back" onPractise={vi.fn()} />, [
    '/app/learn/lesson/l1',
  ]);
}

async function check(): Promise<void> {
  const button = await screen.findByRole('button', { name: 'Check' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}

describe('a lesson in the learner’s language', () => {
  it('marks what a meaning question offers, and its cue, as German', async () => {
    lesson([german]);
    const option = await screen.findByText('Ich trinke Tee.');
    expect(option).toHaveAttribute('lang', 'de');
    expect(option).toHaveAttribute('dir', 'ltr');
    expect(screen.getByText('zu zwei Personen')).toHaveAttribute('lang', 'de');
    // the Kurdish line stays Kurdish
    expect(document.querySelector('.lesson-line-text')).toHaveAttribute('lang', 'ku');
  });

  it('asks a to-English item in German, with a field in German and the answer compared word by word in it', async () => {
    grade = () => ({ verdict: 'wrong', accepted: false, correction: 'Ich esse den Apfel.', duplicate: false });
    lesson([{ id: 't1', type: 'translate', ask: 'to-english', prompt: 'Ez sêvê dixwim.', meaningLang: 'de' }]);
    const field = await screen.findByLabelText('Your translation');
    expect(field).toHaveAttribute('lang', 'de');
    expect(field).toHaveAttribute('dir', 'ltr');
    await userEvent.type(field, 'ich esse den Birne');
    await check();
    const compare = await waitFor(() => document.querySelector('.lesson-compare')!);
    const [yours, right] = [...compare.querySelectorAll('dd')];
    expect(right).toHaveAttribute('lang', 'de');
    // case is not a difference in German: only the wrong word is marked
    expect([...yours!.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['Birne']);
    expect([...right!.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['Apfel']);
  });

  it('sets an Arabic answer and its comparison right to left on a page in any language', async () => {
    grade = () => ({ verdict: 'wrong', accepted: false, correction: 'أنا آكل التفاحة.', duplicate: false });
    lesson([{ id: 't2', type: 'translate', ask: 'to-english', prompt: 'Ez sêvê dixwim.', meaningLang: 'ar' }]);
    const field = await screen.findByLabelText('Your translation');
    expect(field).toHaveAttribute('dir', 'rtl');
    expect(field).toHaveAttribute('lang', 'ar');
    await userEvent.type(field, 'أنا آكل الخبز');
    await check();
    const compare = await waitFor(() => document.querySelector('.lesson-compare')!);
    const [yours, right] = [...compare.querySelectorAll('dd')];
    expect(yours).toHaveAttribute('dir', 'rtl');
    expect(right).toHaveAttribute('dir', 'rtl');
    expect(right).toHaveAttribute('lang', 'ar');
    // in reading order: the first two words are shared, the last one, leftmost on screen, is what differs
    expect(right!.textContent).toBe('أنا آكل التفاحة.');
    expect([...right!.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['التفاحة']);
  });

  it('shows a conversation’s translation in Soranî, right to left', async () => {
    lesson([
      {
        id: 'c1',
        type: 'conversation',
        meaningLang: 'ckb',
        speakers: [{ name: 'Hamo', character: 'hamo' }, { name: 'Xezo', character: 'xezo' }],
        lines: [{ speaker: 0, text: 'Silav!', en: 'سڵاو!' }, { speaker: 1, text: 'Spas!', en: 'سوپاس!' }],
        prompt: 'Hamo çi dibêje?',
        options: ['Silav', 'Spas'],
      },
    ]);
    await userEvent.click(await screen.findByRole('button', { name: 'Show translation' }));
    const meaning = screen.getByText('سڵاو!');
    expect(meaning).toHaveAttribute('lang', 'ckb');
    expect(meaning).toHaveAttribute('dir', 'rtl');
  });
});

describe('the question before a first lesson', () => {
  const open = (): void => {
    renderApp(
      <Routes>
        <Route path="/app/learn/lesson/:lessonId" element={<Lesson />} />
      </Routes>,
      ['/app/learn/lesson/l1'],
    );
  };

  it('is asked only of a Kurmancî app with no lesson language', () => {
    expect(asksForLessonLang({ locale: 'ku', lessonLang: null }, 'en')).toBe(true);
    expect(asksForLessonLang({ locale: 'ku', lessonLang: 'de' }, 'ku')).toBe(false);
    expect(asksForLessonLang({ locale: 'de', lessonLang: 'de' }, 'de')).toBe(false);
    expect(asksForLessonLang(null, 'ku')).toBe(false);
  });

  it('lists the languages lessons come in, in their own names, starts on the browser’s, and opens the lesson once one is chosen', async () => {
    me = { ...me, locale: 'ku', lessonLang: null };
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ar-IQ', 'en']);
    open();
    const sheet = await screen.findByRole('dialog');
    const choices = within(sheet).getAllByRole('radio');
    expect(choices).toHaveLength(LESSON_LANGS.length);
    expect(within(sheet).getByText('العربية')).toHaveAttribute('dir', 'rtl');
    expect(within(sheet).getByText('فارسی')).toHaveAttribute('dir', 'rtl');
    expect(within(sheet).getByText('Deutsch')).toBeInTheDocument();
    expect(within(sheet).getByText('کوردی (سۆرانی)')).toBeInTheDocument();
    expect(within(sheet).getByRole('radio', { name: /العربية/ })).toBeChecked();
    expect(sessions).toBe(0);

    await userEvent.click(within(sheet).getByRole('radio', { name: /Deutsch/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: /Start the lesson|Dest bi wanê bike/ }));
    await waitFor(() => expect(patched).toEqual([{ lessonLocale: 'de' }]));
    await waitFor(() => expect(sessions).toBe(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the lesson at once when a language is chosen or the app is in one lessons come in', async () => {
    me = { ...me, locale: 'ku', lessonLang: 'tr', lessonLocale: 'tr' };
    open();
    await waitFor(() => expect(sessions).toBe(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the choice in Settings', () => {
  it('offers every lesson language and saves the one chosen to the account', async () => {
    renderApp(<LessonLanguageSetting current="en" />);
    expect(screen.getAllByRole('radio')).toHaveLength(LESSON_LANGS.length);
    expect(screen.getByRole('radio', { name: /English/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /Türkçe/ }));
    await waitFor(() => expect(patched).toEqual([{ lessonLocale: 'tr' }]));
    expect(screen.getByRole('radio', { name: /Türkçe/ })).toBeChecked();
    expect(await screen.findByText('Your lessons are now explained in Türkçe.')).toBeInTheDocument();
  });
});
