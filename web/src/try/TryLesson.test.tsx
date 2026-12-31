/** A first lesson before any account (/try): a guest session of its own, the lesson up next, and the calm offer after it. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { jsonResponse, renderApp } from '../test/utils';
import { en } from '../i18n/en';
import { keepRoadDraft, peekRoadDraft } from '../road/draft';
import { rememberAgeStop } from '../auth/ageStopMemory';
import { TryLesson } from './TryLesson';

interface Call {
  method: string;
  path: string;
  body: unknown;
  auth: string | null;
}

let calls: Call[] = [];

const GUEST = { id: 'g1', username: 'heval1234567', displayName: null, emailVerified: true, guest: true, locale: 'en', lessonLang: 'en', road: null };
const TOKENS = { accessToken: 'guest-access', refreshToken: 'guest-refresh' };

const MAP = {
  course: { id: 'c1', title: 'Kurmanji for Beginners' },
  units: [
    {
      unitId: 'u1',
      title: 'Basics',
      skills: [
        {
          skillId: 'greet',
          level: 1,
          title: 'Greetings',
          state: 'unlocked',
          strength: 0,
          hasGrammar: false,
          firstLessonId: null,
          lessons: [{ lessonId: 'l1', position: 1, title: 'Hello', completed: false }],
        },
      ],
    },
  ],
};

/** The lesson, already answered, so it finishes as it opens and the results come straight up. */
const ANSWERED = {
  sessionId: 's1',
  lessonId: 'l1',
  expiresAt: '2026-12-09T00:00:00Z',
  completed: true,
  exercises: [{ id: 'a', position: 1, type: 'translate', prompt: 'hello' }],
  answered: { a: { verdict: 'correct', accepted: true } },
  grammarMd: null,
  dialect: 'kurmanji',
};

const RESULTS = { correct: 1, total: 1, accuracy: 1, mistakes: [], xpAwarded: 10, streak: { current: 1, longest: 1 } };

function serve(routes: Record<string, unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
      const auth = new Headers(init?.headers).get('authorization');
      calls.push({ method, path, body, auth });
      const reply = routes[`${method} ${path}`];
      if (reply instanceof Response) return reply;
      if (reply === undefined) return jsonResponse(200, {});
      return jsonResponse(200, reply);
    }),
  );
}

function Where(): React.JSX.Element {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

function open(): void {
  renderApp(
    <>
      <Routes>
        <Route path="/try" element={<TryLesson />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </>,
    ['/try'],
  );
}

afterEach(() => {
  calls = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('a first lesson before an account', () => {
  it('starts a guest of its own, seals the road built on /start to it, and opens the lesson up next', async () => {
    keepRoadDraft({ name: 'Rojda', title: null, dialect: 'kmr', for: 'family', level: 'new', goal: 20, when: 'afternoon' });
    serve({
      'POST /auth/guest': jsonResponse(201, { user: { ...GUEST, road: undefined }, tokens: TOKENS }),
      'GET /me': { user: GUEST },
      'PUT /me/road': { road: { name: 'Rojda', title: null, for: 'family', level: 'new', sealedAt: '2026-12-08T10:00:00Z' }, goal: { goal: 20 } },
      'GET /courses': { courses: [{ id: 'c1', slug: 'kurmanji-basics', title: 'Kurmanji for Beginners', dialect: 'kurmanji' }] },
      'GET /courses/c1/map': MAP,
      'GET /lessons/l1/session': { ...ANSWERED, completed: false, answered: {} },
    });
    open();

    expect(await screen.findByText('hello')).toBeInTheDocument();
    const started = calls.find((c) => c.path === '/auth/guest')!;
    expect(started.body).toMatchObject({ locale: 'en' });
    // The guest's session is its own: the browser's account session is never written.
    expect(JSON.parse(localStorage.getItem('hevalo_guest')!)).toEqual(TOKENS);
    expect(localStorage.getItem('hevalo_tokens')).toBeNull();
    expect(calls.find((c) => c.path === '/lessons/l1/session')!.auth).toBe('Bearer guest-access');
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT' && c.path === '/me/road')).toBe(true));
    expect(calls.find((c) => c.path === '/me/road')!.body).toEqual({ name: 'Rojda', title: null, dialect: 'kmr', for: 'family', level: 'new', goal: 20, when: 'afternoon' });
    await waitFor(() => expect(peekRoadDraft()).toBeNull());
    // The way out of the lesson is the front page it came from.
    expect(screen.getByRole('link', { name: en['lesson.leave'] })).toHaveAttribute('href', '/');
  });

  it('celebrates the lesson as any lesson, then offers to keep it without pressing', async () => {
    localStorage.setItem('hevalo_guest', JSON.stringify(TOKENS));
    serve({
      'GET /me': { user: GUEST },
      'GET /courses': { courses: [{ id: 'c1', slug: 'kurmanji-basics', title: 'Kurmanji for Beginners', dialect: 'kurmanji' }] },
      'GET /courses/c1/map': MAP,
      'GET /lessons/l1/session': ANSWERED,
      'POST /sessions/s1/complete': RESULTS,
    });
    open();

    // The lesson's own results, with one way on and nothing that needs an account.
    const onward = await screen.findByRole('button', { name: en['lesson.continue'] });
    expect(screen.queryByRole('button', { name: en['lesson.results.practise'] })).toBeNull();
    expect(screen.queryByRole('button', { name: en['common.done'] })).toBeNull();
    await userEvent.click(onward);

    const offer = await screen.findByRole('heading', { level: 1, name: en['try.offer.title'] });
    await waitFor(() => expect(offer).toHaveFocus());
    expect(screen.getByText(en['try.offer.body'])).toBeInTheDocument();
    const keeps = screen.getByRole('list');
    for (const key of ['try.offer.progress', 'try.offer.friends', 'try.offer.profile', 'try.offer.league'] as const) {
      expect(within(keeps).getByText(en[key])).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: en['try.offer.notNow'] })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: en['lesson.results.next'] })).toBeInTheDocument();
    // No guest was started twice, and nothing asked to be bought.
    expect(calls.filter((c) => c.path === '/auth/guest')).toHaveLength(0);
    expect(screen.queryByText(/Hevalo\+/)).toBeNull();
    // A guest has no league, so the lesson never asks for one.
    expect(calls.some((c) => c.path === '/me/league')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: en['try.offer.save'] }));
    expect(screen.getByTestId('where')).toHaveTextContent('/try/save');
  });

  it('plays the next lesson as a guest when the learner would rather keep going', async () => {
    localStorage.setItem('hevalo_guest', JSON.stringify(TOKENS));
    const after = { ...MAP, units: [{ ...MAP.units[0]!, skills: [{ ...MAP.units[0]!.skills[0]!, lessons: [{ lessonId: 'l1', position: 1, title: 'Hello', completed: true }, { lessonId: 'l2', position: 2, title: 'Goodbye', completed: false }] }] }] };
    let maps = 0;
    serve({
      'GET /me': { user: GUEST },
      'GET /courses': { courses: [{ id: 'c1', slug: 'kurmanji-basics', title: 'Kurmanji for Beginners', dialect: 'kurmanji' }] },
      'GET /lessons/l1/session': ANSWERED,
      'POST /sessions/s1/complete': RESULTS,
      'GET /lessons/l2/session': { ...ANSWERED, sessionId: 's2', lessonId: 'l2', completed: false, answered: {}, exercises: [{ id: 'b', position: 1, type: 'translate', prompt: 'goodbye' }] },
    });
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const answer = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (new URL(url).pathname === '/courses/c1/map') {
        maps += 1;
        return jsonResponse(200, maps === 1 ? MAP : after);
      }
      return answer(url, init);
    });
    open();

    await userEvent.click(await screen.findByRole('button', { name: en['lesson.continue'] }));
    await userEvent.click(await screen.findByRole('button', { name: en['lesson.results.next'] }));
    expect(await screen.findByText('goodbye')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/try');
  });

  it('goes back to the same guest rather than starting another', async () => {
    localStorage.setItem('hevalo_guest', JSON.stringify(TOKENS));
    serve({
      'GET /me': { user: GUEST },
      'GET /courses': { courses: [{ id: 'c1', slug: 'kurmanji-basics', title: 'Kurmanji for Beginners', dialect: 'kurmanji' }] },
      'GET /courses/c1/map': MAP,
      'GET /lessons/l1/session': { ...ANSWERED, completed: false, answered: {} },
    });
    open();
    expect(await screen.findByText('hello')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/auth/guest')).toBe(false);
  });

  it('offers an account instead when no guest may start here', async () => {
    serve({ 'POST /auth/guest': jsonResponse(403, { code: 'SIGNUP_REJECTED', message: 'not now' }) });
    open();
    expect(await screen.findByRole('heading', { name: en['try.refused.title'] })).toBeInTheDocument();
    expect(screen.getByText(en['try.refused.body'])).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['auth.register.title'] })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: en['nav.login'] })).toHaveAttribute('href', '/login');
    expect(localStorage.getItem('hevalo_guest')).toBeNull();
  });

  it('takes someone signed in to their own next lesson', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    serve({ 'GET /me': { user: { id: 'me', username: 'ada', emailVerified: true } } });
    open();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app/learn/next'));
    expect(calls.some((c) => c.path === '/auth/guest')).toBe(false);
  });

  it('keeps the age explanation on this device for the stop’s days, with no guest started', async () => {
    rememberAgeStop('refused');
    serve({});
    open();
    expect(await screen.findByRole('heading', { name: en['age.parent.title'] })).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/auth/guest')).toBe(false);
  });
});
