// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { forgetReach, reachOf } from '../testing/reach';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { forgetLastLetterAvailability } from '../lastletter/availability';
import { SearchScreen } from './SearchScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
  localStorage.clear();
});

describe('Search with nothing typed', () => {
  /* People you may know take a moment to arrive, so their place is held in grey instead of flashing the empty page first. */
  it('holds the place of people you may know while they load, rather than saying there is nothing', async () => {
    let answer: (v: unknown) => void = () => undefined;
    testAuth.client = fakeClient({ 'GET /friends/suggestions': () => new Promise((go) => (answer = go)) as never });
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThanOrEqual(10);
    expect(screen.queryByText('Find people, posts, words, lessons and games')).toBeNull();

    answer(ok({ suggestions: [{ userId: 'u7', username: 'jiyan', displayName: 'Jiyan', mutualCount: 3 }] }));
    expect(await screen.findByText('Jiyan')).toBeTruthy();
    expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);
  });

  it('says where to start once it knows there is nobody to suggest', async () => {
    testAuth.client = fakeClient({ 'GET /friends/suggestions': ok({ suggestions: [] }) });
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    expect(await screen.findByText('Find people, posts, words, lessons and games')).toBeTruthy();
    expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);
  });

  /* Clear sits 4 above the first recent search, and searches are 44 tall and 2 apart: each reaches half the gap toward its neighbour. */
  it('lets Clear and the recent searches share the gaps between them', async () => {
    localStorage.setItem('hevalo_search_recents_v1', JSON.stringify({ who: testAuth.user.id, terms: ['dar', 'av'] }));
    testAuth.client = fakeClient({ 'GET /friends/suggestions': ok({ suggestions: [] }) });
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    await screen.findByRole('button', { name: 'Clear' });
    expect(reachOf('Clear')).toEqual({ top: 15, bottom: 2, left: 8, right: 8 });
    expect(reachOf('dar')).toEqual({ top: 1, bottom: 1, left: 0, right: 0 });
    expect(reachOf('av')).toEqual({ top: 1, bottom: 1, left: 0, right: 0 });
  });
});

describe('Recent searches on a shared phone', () => {
  it('shows only what this account searched, never what another left behind', async () => {
    localStorage.setItem('hevalo_search_recents_v1', JSON.stringify({ who: 'someone-else', terms: ['secret'] }));
    testAuth.client = fakeClient({ 'GET /friends/suggestions': ok({ suggestions: [] }) });
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    expect(await screen.findByText('Find people, posts, words, lessons and games')).toBeTruthy();
    expect(screen.queryByText('secret')).toBeNull();
    localStorage.removeItem('hevalo_search_recents_v1');
  });
});

describe('Search when the server cannot answer', () => {
  // A search that failed is not a search that found nothing, and it can be tried again.
  it('says it could not search, not that nothing was found, and tries again', async () => {
    let calls = 0;
    testAuth.client = fakeClient({
      'GET /friends/suggestions': ok({ suggestions: [] }),
      'GET /users/search?q=azad': () =>
        ++calls === 1
          ? { ok: false, error: { kind: 'server', message: 'unavailable', status: 503 } }
          : ok({ results: [{ userId: 'u2', username: 'azad', displayName: null }] }),
      'GET /dictionary/search?q=azad': ok({ results: [] }),
      // The posts take longer than the people and the words.
      'GET /home/search?words=azad': (() => new Promise((go) => setTimeout(() => go(fail({ kind: 'server', status: 503 })), 20))) as never,
    });
    const { container } = renderWithProviders(<SearchScreen onExit={() => {}} />);
    // How often the way to try again came and went: once it is there it stays, or a tap on it can miss.
    const shown: boolean[] = [];
    const watch = new MutationObserver(() => shown.push(screen.queryByRole('button', { name: 'Try again' }) !== null));
    watch.observe(container, { childList: true, subtree: true });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'azad' } });
    await screen.findByRole('button', { name: 'Try again' });
    await act(async () => void (await new Promise((later) => setTimeout(later, 50))));
    watch.disconnect();
    expect(shown.slice(shown.indexOf(true))).not.toContain(false);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.queryByText('Nothing found for “azad”')).toBeNull();
    expect(await screen.findByText('azad')).toBeTruthy();
  });
});

/* From the last letter typed until the server answers, the rows are held in grey, and the local lists answer immediately. */
describe('Search while it is looking', () => {
  const course = {
    'GET /courses': ok({ courses: [{ id: 'c1', title: 'Kurmancî', dialect: 'kurmanji' }] }),
    'GET /courses/c1/map': ok({
      course: { id: 'c1', title: 'Kurmancî' },
      units: [{ unitId: 'u1', title: 'Destpêk', position: 1, skills: [{ skillId: 'n1', title: 'Silavkirin', firstLessonId: 'l1', state: 'unlocked' }] }],
    }),
  };

  it('holds the people and the words in grey from the letter typed until the server answers', async () => {
    let answer: (v: unknown) => void = () => undefined;
    testAuth.client = fakeClient({
      'GET /friends/suggestions': ok({ suggestions: [] }),
      'GET /users/search?q=azad': () => new Promise((go) => (answer = go)) as never,
      'GET /dictionary/search?q=azad': ok({ results: [] }),
    });
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    expect(await screen.findByText('Find people, posts, words, lessons and games')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'azad' } });
    // At once: before the pause is over, before anything is asked.
    expect(screen.getByTestId('search-looking')).toBeTruthy();
    expect(screen.queryByText('Nothing found for “azad”')).toBeNull();
    await waitFor(() => expect(answer).not.toBe(undefined));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    // Asked, and still unanswered: still grey, still not "nothing found".
    expect(screen.getByTestId('search-looking')).toBeTruthy();
    await act(async () => answer(ok({ results: [{ userId: 'u2', username: 'azad', displayName: null }] })));
    expect(await screen.findByText('azad')).toBeTruthy();
    expect(screen.queryByTestId('search-looking')).toBeNull();
  });

  it('finds a lesson on the letter typed, without waiting for the pause or the server', async () => {
    const client = fakeClient({ 'GET /friends/suggestions': ok({ suggestions: [] }), ...course });
    testAuth.client = client;
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    await waitFor(() => expect(client.calls.some((c) => c.path === '/courses/c1/map')).toBe(true));
    await act(async () => undefined);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 's' } });
    // One letter is not asked of the server at all, and the lesson is there in the same breath.
    expect(screen.getByRole('button', { name: 'Silavkirin' })).toBeTruthy();
    expect(screen.queryByTestId('search-looking')).toBeNull();
    // Opened with its course, so the lesson’s results can offer the next one on the path.
    navigation.navigate.mockReset();
    fireEvent.click(screen.getByRole('button', { name: 'Silavkirin' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Lesson', { lessonId: 'l1', courseId: 'c1' });
  });

  it('lets go of an answer that comes back after a later search was asked', async () => {
    const answers: Record<string, (v: unknown) => void> = {};
    testAuth.client = fakeClient({
      'GET /friends/suggestions': ok({ suggestions: [] }),
      'GET /users/search?q=az': () => new Promise((go) => (answers.az = go)) as never,
      'GET /dictionary/search?q=az': ok({ results: [] }),
      'GET /users/search?q=azad': ok({ results: [{ userId: 'u2', username: 'azad', displayName: null }] }),
      'GET /dictionary/search?q=azad': ok({ results: [] }),
    });
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    const field = screen.getByLabelText('Search');
    fireEvent.change(field, { target: { value: 'az' } });
    await waitFor(() => expect(answers.az).toBeTruthy());
    fireEvent.change(field, { target: { value: 'azad' } });
    expect(await screen.findByText('azad')).toBeTruthy();
    // The slow answer to the shorter search arrives last, and changes nothing.
    await act(async () => answers.az!(ok({ results: [{ userId: 'u9', username: 'azize', displayName: null }] })));
    expect(screen.queryByText('azize')).toBeNull();
    expect(screen.getByText('azad')).toBeTruthy();
  });
});

describe('Search on one letter', () => {
  /* People and words are asked of the server only from two letters, so one letter has not looked for them yet. */
  it('asks for more letters rather than saying nothing was found, and says nothing was found where one letter is enough', async () => {
    const client = fakeClient({ 'GET /friends/suggestions': ok({ suggestions: [] }) });
    testAuth.client = client;
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'q' } });
    expect(await screen.findByText('Type two letters or more.')).toBeTruthy();
    expect(screen.queryByText('Nothing found for “q”')).toBeNull();
    expect(client.calls.some((c) => c.path.startsWith('/users/search') || c.path.startsWith('/dictionary/search'))).toBe(false);
    // Lessons are matched here from the first letter.
    fireEvent.click(screen.getByRole('button', { name: 'Lessons' }));
    expect(await screen.findByText('Nothing found for “q”')).toBeTruthy();
    expect(screen.queryByText('Type two letters or more.')).toBeNull();
  });
});

describe('Search that finds nobody', () => {
  const nobody = {
    'GET /friends/suggestions': ok({ suggestions: [] }),
    'GET /users/search?q=azad13': ok({ results: [] }),
    'GET /dictionary/search?q=azad13': ok({ results: [] }),
    'GET /home/search?words=azad13': ok({ pages: [], next: null }),
  };
  const as = testAuth.user;
  afterEach(() => {
    testAuth.user = as;
  });

  it('says that people under 18 are not in it, and opens an adult’s own code for them to scan', async () => {
    testAuth.user = { ...as, knownAdult: true };
    testAuth.client = fakeClient(nobody);
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'azad13' } });
    expect(await screen.findByText('People under 18 don’t show up in search. Let them scan your code.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Your friend code' }));
    expect(navigation.navigate).toHaveBeenCalledWith('FriendCode');
  });

  it('offers no code to somebody under 18, who has none', async () => {
    testAuth.user = { ...as, knownAdult: false };
    testAuth.client = fakeClient(nobody);
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'azad13' } });
    expect(await screen.findByText('People under 18 don’t show up in search. Share your profiles with each other.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Your friend code' })).toBeNull();
  });

  it('says it under a name only like the one typed, and under others of the name once only people are looked for', async () => {
    const found = (username: string) => ok({ results: [{ userId: 'u3', username, displayName: null }] });
    testAuth.client = fakeClient({ ...nobody, 'GET /users/search?q=azad13': found('azad'), 'GET /users/search?q=aza': found('azad'), 'GET /dictionary/search?q=aza': ok({ results: [] }), 'GET /home/search?words=aza': ok({ pages: [], next: null }) });
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'azad13' } });
    expect(await screen.findByText(/People under 18/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'aza' } });
    await waitFor(() => expect(screen.queryByText(/People under 18/)).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'People' }));
    expect(await screen.findByText(/People under 18/)).toBeTruthy();
  });
});

describe('Search for a person or a game', () => {
  it('looks for a handle without the "@" the app writes before it', async () => {
    const client = fakeClient({
      'GET /friends/suggestions': ok({ suggestions: [] }),
      'GET /users/search?q=dilan': ok({ results: [{ userId: 'u3', username: 'dilan', displayName: null }, { userId: 'u4', username: 'dilan.k', displayName: 'Dilan Kaya' }] }),
      'GET /dictionary/search?q=%40dilan': ok({ results: [] }),
    });
    testAuth.client = client;
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: '@dilan' } });
    expect(await screen.findByRole('button', { name: 'dilan' })).toBeTruthy();
    expect(client.calls.some((c) => c.path.startsWith('/users/search?q=%40'))).toBe(false);
    // By the name they chose, with the username under it.
    expect(screen.getByRole('button', { name: 'Dilan Kaya' }).textContent).toContain('@dilan.k');
  });

  /* Games are searched from the games' own register, so a game added to the Games screen is found by name. */
  it('finds a game that has a card on the Games screen, and opens it the way its card does', async () => {
    forgetLastLetterAvailability();
    navigation.navigate.mockReset();
    const listed = (id: string) => ({ id, available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 6 });
    const client = fakeClient({
      'GET /friends/suggestions': ok({ suggestions: [] }),
      'GET /games/availability?dialect=kmr': ok({ dialect: 'kmr', games: [listed('impostor'), listed('who-am-i')] }),
      'GET /mp/last-letter/availability': ok({ dialects: [] }),
    });
    testAuth.client = client;
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/games/availability'))).toBe(true));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'impostor' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Xapînok' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Impostor');
    // One name, two ways in: each row says which, and opens that one.
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'who am' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Ez kî me?, With friends' }));
    expect(navigation.navigate).toHaveBeenCalledWith('WhoAmI', { way: 'friends' });
    // And the original games are still found.
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'battle' } });
    expect(await screen.findByRole('button', { name: 'Pêşbaziya Peyvan' })).toBeTruthy();
  });
});


describe('Search where finding people is closed at this age', () => {
  const signedIn = testAuth.user;
  afterEach(() => {
    testAuth.user = signedIn;
  });

  it('offers no people, and asks for none to suggest', async () => {
    testAuth.user = {
      ...signedIn,
      here: {
        country: 'TR',
        subdivision: null,
        signupAge: 13,
        childProfileUntil: 13,
        social: { country: 'TR', subdivision: null, opensAt: 15, closes: ['chat', 'letters', 'posts', 'games', 'friends'], parentOpens: false, feedEnds: false },
      },
    };
    const client = fakeClient({ 'GET /friends/suggestions': ok({ suggestions: [{ userId: 'u7', username: 'jiyan', displayName: 'Jiyan', mutualCount: 3 }] }) });
    testAuth.client = client;
    renderWithProviders(<SearchScreen onExit={() => {}} />);
    expect(await screen.findByText('Find people, posts, words, lessons and games')).toBeTruthy();
    expect(screen.queryByText('People')).toBeNull();
    expect(screen.getByText('Words')).toBeTruthy();
    expect(client.calls.some((c) => c.path.startsWith('/friends/suggestions'))).toBe(false);
  });
});
