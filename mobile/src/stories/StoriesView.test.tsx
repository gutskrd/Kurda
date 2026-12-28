// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryLibrary, StoryListItem } from '@kurda/shared';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { navigation } from '../play/testing/navigation';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { PALETTES } from '../theme/palette';
import { resetPrefsCache, shownDialect } from './prefs';
import { NO_FILTER, isFiltering, libraryQuery } from './LibraryFilter';
import { StoriesView } from './StoriesView';
import { StoriesScreen } from './StoriesScreen';
import { forgetReach, reachLimitOf, reachOf } from '../testing/reach';

// jsdom has no matchMedia, which react-native-web uses for the colour scheme and Reduce Motion.
vi.hoisted(() => {
  window.matchMedia ??= ((media: string) => ({
    matches: false,
    media,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// Pull to refresh as a button, since the web's control has nothing to pull.
vi.mock('../net/usePullRefresh', () => import('../net/testing/pullRefresh'));
// Records each control as it is drawn, so its reach can be read.
vi.mock('../theme/Pressable', () => import('../testing/reach'));

const story = (over: Partial<StoryListItem>): StoryListItem => ({
  id: 's1',
  slug: 'nane-germ',
  title: 'Nanê Germ',
  summary: 'Dayik nan dipêje.',
  dialect: 'kurmanci',
  level: 1,
  length: 'short',
  wordCount: 180,
  readingMinutes: 2,
  fullyNarrated: false,
  language: 'ku',
  metaTranslations: {},
  cefr: 'A1',
  audioCoverage: 'none',
  category: 'everyday',
  tradition: 'original',
  author: null,
  featured: false,
  cover: null,
  publishedAt: null,
  ...over,
});

const me = (over: Partial<NonNullable<StoryListItem['me']>> = {}): NonNullable<StoryListItem['me']> => ({
  bookmarked: false,
  paragraph: 0,
  share: 0,
  finishedAt: null,
  bestCorrect: null,
  total: null,
  attemptsToday: 0,
  ...over,
});

const NAN = story({ featured: true, cover: 'gola-sin', me: me() });
const BAJAR = story({ id: 's2', slug: 'bajar', title: 'Bajar', length: 'long', level: 2, cefr: 'A2', category: 'village', audioCoverage: 'full', fullyNarrated: true, me: me({ share: 0.4, paragraph: 3 }) });
const BAZAR = story({ id: 's3', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani', category: 'fable', me: me({ bookmarked: true }) });

const CATEGORIES: StoryLibrary['categories'] = [
  { slug: 'fable', name: { en: 'Animal fables', ku: 'Çîrokên ajalan' }, position: 2, count: 1 },
  { slug: 'village', name: { en: 'Village life' }, position: 5, count: 1 },
  { slug: 'everyday', name: { en: 'Everyday life' }, position: 7, count: 1 },
];

const library = (over: Partial<StoryLibrary> = {}): StoryLibrary => ({
  featured: [NAN],
  recent: [NAN, BAJAR, BAZAR],
  continue: [BAJAR],
  bookmarks: [BAZAR],
  categories: CATEGORIES,
  total: 3,
  me: { finished: 1, total: 3, averageScore: 0.8 },
  ...over,
});

/** The library as the server answers for Kurmancî, which a phone with no choice requests. */
function client(extra: Parameters<typeof fakeClient>[0] = {}, lib: StoryLibrary = library()) {
  return fakeClient({
    'GET /stories/library?dialect=kurmanci': ok(lib),
    'GET /story-games/active': ok({ games: [] }),
    ...extra,
  });
}

/** The Soranî page: its own stories and counts, with the reader's shelves the same on either page. */
const SORANI_LIBRARY = library({
  featured: [],
  recent: [BAZAR],
  categories: [{ slug: 'fable', name: { en: 'Animal fables', ku: 'Çîrokên ajalan' }, position: 2, count: 1 }],
  levels: [{ level: 1, count: 1 }],
  total: 1,
  me: { finished: 0, total: 1, averageScore: null },
});

/** The colour an icon was drawn in. */
const fillOf = (button: HTMLElement): string | null | undefined => button.querySelector('path')?.getAttribute('fill');
/** A colour's red, green and blue, from #595870 or rgb(89, 88, 112). */
const rgbOf = (colour: string): number[] =>
  colour.startsWith('#') ? [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)) : (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
// The app opens in dark mode until the reader chooses otherwise, which nobody does here.
const NIGHT = PALETTES.dark;

async function openJoin(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Join with a code' }));
  await screen.findByLabelText('Join code');
}

/** Types or pastes into the one field under the six boxes; the sixth character sends it. */
function typeCode(value: string): void {
  fireEvent.change(screen.getByLabelText('Join code'), { target: { value } });
}

describe('the library’s helpers', () => {
  it('shows the variety chosen last time on this phone; with none chosen, Soranî in a Soranî interface, else Kurmancî', () => {
    expect(shownDialect('en', 'sorani')).toBe('sorani');
    // A choice holds whatever the interface language.
    expect(shownDialect('ckb', 'kurmanci')).toBe('kurmanci');
    expect(shownDialect('ckb', null)).toBe('sorani');
    expect(shownDialect('en', null, 'ckb')).toBe('sorani');
    expect(shownDialect('ckb', null, 'kmr')).toBe('kurmanci');
    expect(shownDialect('ckb', 'kurmanci', 'ckb')).toBe('kurmanci');
    expect(shownDialect('de', null)).toBe('kurmanci');
    expect(shownDialect('ar', null)).toBe('kurmanci');
  });

  it('turns the shelves into a search for anything typed or chosen, and asks the list in the server’s own terms', () => {
    expect(isFiltering('', NO_FILTER)).toBe(false);
    expect(isFiltering('  ', NO_FILTER)).toBe(false);
    expect(isFiltering('nan', NO_FILTER)).toBe(true);
    expect(isFiltering('', { ...NO_FILTER, narrated: true })).toBe(true);
    expect(isFiltering('', { ...NO_FILTER, all: true })).toBe(true);
    expect(isFiltering('', { ...NO_FILTER, sort: 'newest' })).toBe(true);
    expect(isFiltering('', { ...NO_FILTER, length: 'long' })).toBe(true);
    expect(libraryQuery(' nan ', { ...NO_FILTER, level: 3, length: 'short', narrated: true, category: 'fable', sort: 'title' }, 'sorani')).toEqual({
      q: 'nan',
      category: 'fable',
      level: 3,
      dialect: 'sorani',
      length: 'short',
      audio: true,
      sort: 'title',
      limit: 24,
      offset: undefined,
    });
    // The default order is omitted, so the request stays as it always was.
    expect(libraryQuery('', { ...NO_FILTER, level: 1 }, 'kurmanci').sort).toBeUndefined();
    // Every list is one variety's, so the shown one is always in the request.
    expect(libraryQuery('', { ...NO_FILTER, all: true }, 'kurmanci', 24)).toMatchObject({ dialect: 'kurmanci', limit: 24, offset: 24 });
  });

});

describe('StoriesView', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPrefsCache();
    // Each test starts with no haptics recorded, so earlier chip taps do not use up the bookmark's.
    resetHaptics();
    testAuth.user = { ...testAuth.user, guest: false };
    navigation.navigate.mockClear();
    navigation.replace.mockClear();
  });
  afterEach(() => {
    cleanup();
    forgetReach();
  });

  it('lets the Categories chips share the gaps between them, and a card’s bookmark answer a fingertip inside the card', async () => {
    testAuth.client = client({ 'GET /stories?dialect=kurmanci&limit=24': ok({ stories: [NAN], total: 1 }) });
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Categories' });
    // 36 tall, wrapping onto rows 8 apart: half of that every way, so 44 tall by the word plus 8.
    for (const name of ['All stories, 3', 'Animal fables, 1', 'Village life, 1']) {
      expect(reachLimitOf(name)).toEqual({ top: 4, bottom: 4, left: 4, right: 4 });
      expect(reachOf(name)).toEqual({ top: 4, bottom: 4, left: 4, right: 4 });
    }
    // The cards are the list behind All stories; their bookmark is drawn at 32 over the cover, 14 in from the corner:
    // 8 every way reaches 48 and stays on the card.
    fireEvent.click(screen.getByRole('button', { name: 'All stories, 3' }));
    await screen.findByRole('button', { name: 'Nanê Germ' });
    expect(reachOf('Bookmark')).toEqual({ top: 8, bottom: 8, left: 8, right: 8 });
  });

  it('reads the library and the games under way again when pulled down', async () => {
    const c = client();
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByLabelText(/Your progress\. 1 of 3 stories finished/);
    const count = (path: string) => c.calls.filter((call) => call.path === path).length;
    const before = [count('/stories/library?dialect=kurmanci'), count('/story-games/active')];
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect([count('/stories/library?dialect=kurmanci'), count('/story-games/active')]).toEqual([before[0]! + 1, before[1]! + 1]));
  });

  it('opens on the stories begun on a display shelf, then the reading so far, the shelves of stories not begun, and the categories', async () => {
    testAuth.client = client();
    renderWithProviders(<StoriesView />);
    expect(await screen.findByLabelText(/Your progress\. 1 of 3 stories finished\. Average score on story questions: 80%/)).toBeTruthy();
    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    expect(headings).toEqual(['Continue reading', 'Featured', 'Recently added', 'Bookmarks', 'Categories', 'Play together']);
    // Begun, Bajar stands on the display shelf with how far in the reader is, and on no other shelf.
    expect(screen.getByTestId('story-display-progress').textContent).toBe('40% read · 2 min left');
    expect(screen.queryByRole('button', { name: /^Bajar, Read$/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bajar, Continue' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('StoryReader', { slug: 'bajar' });
    // Each story not begun stands on the first shelf it belongs to: Nanê Germ with the picks, not again with the newest.
    const featured = screen.getByTestId('story-shelf-featured');
    expect(within(featured).getByRole('button', { name: 'Nanê Germ, Read' })).toBeTruthy();
    expect(within(screen.getByTestId('story-shelf-recent')).queryByRole('button', { name: /^Nanê Germ/ })).toBeNull();
    // The plinth's story by its level's plain name, never the CEFR letter, and its minutes.
    expect(within(featured).getByTestId('story-display-facts').textContent).toBe('Starter · 2 min');
    expect(featured.textContent).not.toMatch(/\bA1\b/);
    fireEvent.click(within(featured).getByTestId('story-display-read'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('StoryReader', { slug: 'nane-germ' });
  });

  it('says so when every story on the shelves is begun, with the way to all of them', async () => {
    const BEGUN = story({ id: 's2', slug: 'bajar', title: 'Bajar', me: me({ share: 0.4, paragraph: 3 }) });
    const c = client(
      { 'GET /stories?dialect=kurmanci&sort=newest&limit=24': ok({ stories: [BEGUN], total: 1 }) },
      library({ featured: [BEGUN], recent: [BEGUN], continue: [BEGUN], bookmarks: [] }),
    );
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    expect(await screen.findByText('You’ve started every story on these shelves.')).toBeTruthy();
    expect(screen.queryByTestId('story-shelf-featured')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All stories' }));
    expect(await screen.findByText('1 story found')).toBeTruthy();
    expect(lists(c)).toEqual(['/stories?dialect=kurmanci&sort=newest&limit=24']);
  });

  it('gives the legends a shelf of their own after the editors’ picks, named as their category is', async () => {
    const kawa = story({ id: 's9', slug: 'kmr-kawaye-hesinkar', title: 'Kawayê Hesinkar', level: 3, length: 'saga', category: 'legend', cover: 'kawa', me: me() });
    const legend = { slug: 'legend', name: { en: 'Legends and history', ku: 'Efsane û dîrok' }, position: 2, count: 1 };
    testAuth.client = client({}, library({ legends: [kawa], categories: [...CATEGORIES, legend] }));
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    expect(headings).toEqual(['Continue reading', 'Featured', 'Legends and history', 'Recently added', 'Bookmarks', 'Categories', 'Play together']);
    const shelf = screen.getByTestId('story-shelf-legends');
    // The shelf's name says the category once; no book repeats it.
    expect(within(shelf).getAllByText('Legends and history')).toHaveLength(1);
    expect(within(shelf).getByRole('button', { name: 'Kawayê Hesinkar, Read' })).toBeTruthy();
    fireEvent.click(within(shelf).getByTestId('story-display-read'));
    expect(navigation.navigate).toHaveBeenCalledWith('StoryReader', { slug: 'kmr-kawaye-hesinkar' });
  });

  it('opens the whole list behind the legends’ and the newest shelves', async () => {
    const kawa = story({ id: 's9', slug: 'kmr-kawaye-hesinkar', title: 'Kawayê Hesinkar', level: 3, length: 'saga', category: 'legend', cover: 'kawa', me: me() });
    const legend = { slug: 'legend', name: { en: 'Legends and history', ku: 'Efsane û dîrok' }, position: 2, count: 1 };
    const c = client(
      {
        'GET /stories?category=legend&dialect=kurmanci&limit=50': ok({ stories: [kawa], total: 1 }),
        'GET /stories?dialect=kurmanci&sort=newest&limit=24': ok({ stories: [BAZAR, kawa], total: 2 }),
      },
      library({ legends: [kawa], categories: [...CATEGORIES, legend] }),
    );
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    // The picks have no list of their own beyond their shelf.
    await screen.findByRole('heading', { name: 'Featured' });
    expect(screen.queryByTestId('story-shelf-featured-all')).toBeNull();
    fireEvent.click(screen.getByTestId('story-shelf-legends-all'));
    // A category on its own opens under its name, on a shelf per level.
    expect(await screen.findByRole('heading', { name: 'Legends and history' })).toBeTruthy();
    expect(await screen.findByText('Stories: 1')).toBeTruthy();
    expect(within(screen.getByTestId('story-shelf-level-3')).getByRole('button', { name: 'Kawayê Hesinkar, Read' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    fireEvent.click(await screen.findByTestId('story-shelf-recent-all'));
    expect(await screen.findByText('2 stories found')).toBeTruthy();
    expect(lists(c)).toEqual(['/stories?category=legend&dialect=kurmanci&limit=50', '/stories?dialect=kurmanci&sort=newest&limit=24']);
  });

  it('names the categories it knows in every language from its own words, and one added since from the list', async () => {
    localStorage.setItem('kurda_locale_v1', 'de');
    const kawa = story({ id: 's9', slug: 'kmr-kawaye-hesinkar', title: 'Kawayê Hesinkar', level: 3, length: 'saga', category: 'legend', cover: 'kawa', me: me() });
    // The list names categories only in English, Kurmancî and Soranî; the last two were added by an editor.
    const categories = [
      ...CATEGORIES,
      { slug: 'legend', name: { en: 'Legends and history', ku: 'Efsane û dîrok' }, position: 2, count: 1 },
      { slug: 'poems', name: { en: 'Poems', de: 'Gedichte' }, position: 8, count: 1 },
      { slug: 'songs', name: { en: 'Songs' }, position: 9, count: 1 },
    ];
    testAuth.client = client({}, library({ legends: [kawa], categories }));
    renderWithProviders(<StoriesView />);
    // The legends shelf is named in German, as is every chip of a category the app knows.
    expect(await screen.findByRole('heading', { name: 'Sagen und Geschichte' })).toBeTruthy();
    const shelf = screen.getByRole('heading', { name: 'Kategorien' }).parentElement!;
    for (const name of [/^Tierfabeln,/, /^Dorfleben,/, /^Alltag,/, /^Sagen und Geschichte,/]) expect(within(shelf).getByRole('button', { name })).toBeTruthy();
    // One the app does not know keeps the list's own name: German where it has one, else English.
    expect(within(shelf).getByRole('button', { name: /^Gedichte,/ })).toBeTruthy();
    expect(within(shelf).getByRole('button', { name: /^Songs,/ })).toBeTruthy();
    // And a card names its category the same way.
    expect(screen.getAllByText('Dorfleben').length).toBeGreaterThan(0);
  });

  it('shows a guest the shelves without the personal rows, and asks the server for no games', async () => {
    testAuth.user = { ...testAuth.user, guest: true };
    const c = client();
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    expect(screen.queryByText('Your progress')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Continue reading' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Bookmarks' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Finished' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Play together' })).toBeNull();
    expect(c.calls.some((call) => call.path === '/story-games/active')).toBe(false);
    // Nor a filter for the stories finished, a personal shelf too.
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    expect(within(screen.getByTestId('stories-filter-sheet')).queryByRole('switch', { name: 'Finished' })).toBeNull();
  });

  it('keeps the stories finished on a shelf of their own, read again from there, with all of them a list away', async () => {
    const done = (id: string, title: string) => story({ id, slug: id, title, level: 2, me: me({ share: 1, paragraph: 6, finishedAt: '2026-12-01T00:00:00Z' }) });
    const c = client(
      { 'GET /stories?dialect=kurmanci&read=finished&limit=24': ok({ stories: [done('d1', 'Gol')], total: 5 }) },
      library({ finished: [done('d1', 'Gol'), done('d2', 'Şev')], me: { finished: 5, total: 9, averageScore: null } }),
    );
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    // The last of the reader's own shelves, after the bookmarks.
    await screen.findByRole('heading', { name: 'Finished' });
    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    expect(headings.indexOf('Finished')).toBe(headings.indexOf('Bookmarks') + 1);
    const finished = screen.getByTestId('story-shelf-finished');
    expect(within(finished).getByRole('button', { name: 'Gol, Read again' })).toBeTruthy();
    expect(within(finished).getByTestId('story-display-facts').textContent).toBe('Finished · Beginner · 2 min');
    // Five finished and two on the shelf: the rest are behind See all, as a list narrowed to them.
    fireEvent.click(within(finished).getByTestId('story-shelf-finished-all'));
    expect(await screen.findByText('5 stories found')).toBeTruthy();
    expect(c.calls.map((call) => call.path)).toContain('/stories?dialect=kurmanci&read=finished&limit=24');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Finished' }));
    expect(await screen.findByTestId('story-shelf-finished')).toBeTruthy();
  });

  it('offers no See all when the finished shelf already holds every story finished', async () => {
    const gol = story({ id: 'd1', slug: 'd1', title: 'Gol', me: me({ share: 1, finishedAt: '2026-12-01T00:00:00Z' }) });
    testAuth.client = client({}, library({ finished: [gol], me: { finished: 1, total: 3, averageScore: null } }));
    renderWithProviders(<StoriesView />);
    expect(await screen.findByTestId('story-shelf-finished')).toBeTruthy();
    expect(screen.queryByTestId('story-shelf-finished-all')).toBeNull();
  });

  it('keeps a child’s library to reading: its bookmarks, and no games with others or codes to join them', async () => {
    const was = testAuth.user;
    testAuth.user = { ...testAuth.user, kind: 'child' };
    try {
      const c = client();
      testAuth.client = c;
      renderWithProviders(<StoriesView />);
      expect(await screen.findByRole('heading', { name: 'Bookmarks' })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Play together' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Join with a code' })).toBeNull();
      expect(c.calls.some((call) => call.path === '/story-games/active')).toBe(false);
    } finally {
      testAuth.user = was;
    }
  });

  it('searches as you type, with a short pause, and pages with More', async () => {
    const c = client({
      'GET /stories?q=nan&dialect=kurmanci&limit=24': ok({ stories: [NAN], total: 25 }),
      'GET /stories?q=nan&dialect=kurmanci&limit=24&offset=1': ok({ stories: [BAJAR], total: 25 }),
    });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    fireEvent.change(screen.getByLabelText('Search stories'), { target: { value: 'na' } });
    fireEvent.change(screen.getByLabelText('Search stories'), { target: { value: 'nan' } });
    expect(await screen.findByText('25 stories found')).toBeTruthy();
    // The clear button sits 4 from the funnel at the field's end: they share that gap, and the funnel still reaches 8 vertically.
    expect(reachOf('Clear search')).toEqual({ top: 2, bottom: 2, left: 2, right: 2 });
    expect(reachOf('stories-filter')).toEqual({ top: 8, bottom: 8, left: 2, right: 2 });
    // The pause absorbed the half-typed word.
    expect(c.calls.filter((call) => call.path.startsWith('/stories?')).map((call) => call.path)).toEqual(['/stories?q=nan&dialect=kurmanci&limit=24']);
    expect(screen.queryByRole('heading', { name: 'Featured' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByRole('button', { name: 'Bajar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nanê Germ' })).toBeTruthy();
    // Back to the shelves.
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('heading', { name: 'Featured' })).toBeTruthy();
  });

  /** The sheet's radio groups by name, and what each choice in one is called. */
  const sheet = () => screen.getByTestId('stories-filter-sheet');
  const group = (name: string) => within(sheet()).getByRole('radiogroup', { name });
  const names = (radios: HTMLElement) => within(radios).getAllByRole('radio').map((r) => r.getAttribute('aria-label'));
  const counts = (c: ReturnType<typeof client>) => c.calls.filter((call) => call.path.includes('limit=1&') || call.path.endsWith('limit=1')).map((call) => call.path);
  // The lists asked for: pages of cards, and a category's shelves, which come 50 at a time.
  const lists = (c: ReturnType<typeof client>) => c.calls.filter((call) => /limit=(24|50)\b/.test(call.path)).map((call) => call.path);

  it('puts sorting and filtering behind one funnel beside the search, every choice in plain words', async () => {
    const c = client({}, library({ levels: [{ level: 1, count: 2 }, { level: 2, count: 1 }] }));
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    // No row of bare level letters over the shelves.
    expect(screen.queryByRole('button', { name: 'A2' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Read aloud' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));

    expect(names(group('Sort by'))).toEqual(['Easiest first', 'Newest', 'A to Z']);
    // Only levels with a story, each by a plain name and description.
    expect(names(group('Level'))).toEqual(['Any level', 'Starter, First words and short sentences', 'Beginner, Everyday sentences and short stories']);
    // The variety is the switch over the search and never also in the sheet.
    expect(within(sheet()).queryByRole('radiogroup', { name: 'Kurdish' })).toBeNull();
    expect(within(sheet()).queryByRole('radio', { name: /Soranî|Kurmancî/ })).toBeNull();
    expect(names(group('Length'))).toEqual(['Any length', 'Short, 1–2 min', 'Medium, 3–5 min', 'Long, 5–8 min', 'In chapters, 10–27 min']);
    expect(within(sheet()).getByRole('switch', { name: 'Read aloud' })).toBeTruthy();
    expect(within(sheet()).getByRole('switch', { name: 'Finished' })).toBeTruthy();
    expect(names(group('Category'))).toEqual(['Any category', 'Animal fables, 1', 'Village life, 1', 'Everyday life, 1']);
    expect(sheet().textContent).not.toMatch(/\b[ABC][12]\b/);
    // The whole library's count is known without asking.
    expect(within(sheet()).getByRole('button', { name: 'Show 3 stories' })).toBeTruthy();
    expect(counts(c)).toEqual([]);
  });

  it('is a draft until Show N stories, whose number the server is asked for once the choices settle', async () => {
    const c = client({
      'GET /stories?level=2&dialect=kurmanci&length=long&limit=1': ok({ stories: [BAJAR], total: 1 }),
      'GET /stories?level=2&dialect=kurmanci&length=long&sort=newest&limit=24': ok({ stories: [BAJAR], total: 1 }),
    });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    fireEvent.click(within(group('Level')).getByRole('radio', { name: 'Beginner, Everyday sentences and short stories' }));
    fireEvent.click(within(group('Length')).getByRole('radio', { name: 'Long, 5–8 min' }));
    expect(await within(sheet()).findByRole('button', { name: 'Show 1 story' })).toBeTruthy();
    // One request for the settled choices, not one per tap; order does not change a count; no list yet.
    fireEvent.click(within(group('Sort by')).getByRole('radio', { name: 'Newest' }));
    expect(counts(c)).toEqual(['/stories?level=2&dialect=kurmanci&length=long&limit=1']);
    expect(lists(c)).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Featured' })).toBeTruthy();

    fireEvent.click(within(sheet()).getByRole('button', { name: 'Show 1 story' }));
    expect(await screen.findByText('1 story found')).toBeTruthy();
    expect(lists(c)).toEqual(['/stories?level=2&dialect=kurmanci&length=long&sort=newest&limit=24']);
    // The funnel says what is on, and a chip under the search names each part.
    expect(screen.getByRole('button', { name: 'Sort and filter: Newest, Beginner, Long' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Newest' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Beginner' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Long' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeTruthy();
  });

  it('says so on its button when nothing would match', async () => {
    testAuth.client = client({ 'GET /stories?level=1&dialect=kurmanci&length=long&limit=1': ok({ stories: [], total: 0 }) });
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    fireEvent.click(within(group('Level')).getByRole('radio', { name: 'Starter, First words and short sentences' }));
    fireEvent.click(within(group('Length')).getByRole('radio', { name: 'Long, 5–8 min' }));
    expect(await within(sheet()).findByRole('button', { name: 'No stories match' })).toBeTruthy();
  });

  it('leaves the library as it was when the sheet is closed another way, and Reset puts the choices back', async () => {
    const c = client({ 'GET /stories?dialect=kurmanci&audio=1&limit=1': ok({ stories: [BAJAR], total: 1 }) });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    const reset = () => within(sheet()).getByRole('button', { name: 'Reset' }).getAttribute('aria-disabled') === 'true';
    expect(reset()).toBe(true);
    fireEvent.click(within(sheet()).getByRole('switch', { name: 'Read aloud' }));
    expect(reset()).toBe(false);
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Reset' }));
    expect(reset()).toBe(true);
    fireEvent.click(within(group('Level')).getByRole('radio', { name: 'Starter, First words and short sentences' }));
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    // Closed without Show: nothing was requested, and the sheet reopens on what the library shows.
    expect(lists(c)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Sort and filter' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    await waitFor(() => expect(group('Level').querySelector('[aria-checked="true"]')?.getAttribute('aria-label')).toBe('Any level'));
  });

  it('opens a category from the shelf, and lets each part go from its chip, or all of them at once', async () => {
    const felt: HapticEvent[] = [];
    const stop = onHaptic((event) => felt.push(event));
    const c = client({
      'GET /stories?category=fable&dialect=kurmanci&limit=50': ok({ stories: [BAZAR], total: 1 }),
      'GET /stories?category=fable&dialect=kurmanci&audio=1&limit=1': ok({ stories: [BAZAR], total: 1 }),
      'GET /stories?category=fable&dialect=kurmanci&audio=1&limit=24': ok({ stories: [BAZAR], total: 1 }),
    });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    // A category from the shelf's own chips, with its count. The chips sit at the foot of the library, so the
    // category opens at the top of the page rather than at its end.
    const had = Object.getOwnPropertyDescriptor(Element.prototype, 'scroll');
    const scrolled = vi.fn();
    Object.defineProperty(Element.prototype, 'scroll', { value: scrolled, configurable: true, writable: true });
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Animal fables, 1' }));
      expect(scrolled).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'auto' });
    } finally {
      if (had) Object.defineProperty(Element.prototype, 'scroll', had);
      else delete (Element.prototype as { scroll?: unknown }).scroll;
    }
    expect(felt).toEqual(['select']);
    // Alone, the category stands on its own shelves under its name, the easiest level first.
    expect(await screen.findByRole('heading', { name: 'Animal fables' })).toBeTruthy();
    expect(await screen.findByText('Stories: 1')).toBeTruthy();
    expect(within(screen.getByTestId('story-shelf-level-1')).getByRole('button', { name: 'بازاڕ, Read' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sort and filter: Animal fables' })).toBeTruthy();

    // A chip opens the sheet on what is shown.
    fireEvent.click(screen.getByRole('button', { name: 'Animal fables' }));
    expect(group('Category').querySelector('[aria-checked="true"]')?.getAttribute('aria-label')).toBe('Animal fables, 1');
    fireEvent.click(within(sheet()).getByRole('switch', { name: 'Read aloud' }));
    fireEvent.click(await within(sheet()).findByRole('button', { name: 'Show 1 story' }));
    await waitFor(() => expect(lists(c).at(-1)).toBe('/stories?category=fable&dialect=kurmanci&audio=1&limit=24'));
    // With more than the category chosen, the stories are a list of cards again.
    expect(await screen.findByText('1 story found')).toBeTruthy();
    expect(screen.queryByTestId('story-shelf-level-1')).toBeNull();

    // Each part's ✕ removes only that part.
    fireEvent.click(screen.getByRole('button', { name: 'Remove Read aloud' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sort and filter: Animal fables' })).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull();
    // With two on, Clear all removes both.
    fireEvent.click(screen.getByRole('button', { name: 'Animal fables' }));
    fireEvent.click(within(sheet()).getByRole('switch', { name: 'Read aloud' }));
    fireEvent.click(await within(sheet()).findByRole('button', { name: 'Show 1 story' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Clear all' }));
    expect(await screen.findByRole('heading', { name: 'Featured' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Animal fables' })).toBeNull();
    stop();
  });

  /** The switch's two sides, named in Latin or Arabic script by the interface. */
  const sides = () => screen.getAllByRole('radio', { name: /^(Kurmancî|Soranî|کورمانجی|سۆرانی)$/ });
  const chosen = () => sides().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.getAttribute('aria-label'));
  const kept = (): unknown => JSON.parse(localStorage.getItem('hevalo_stories_prefs_v1') ?? '{}').dialect;
  const pages = (c: ReturnType<typeof client>) => c.calls.filter((call) => call.path.startsWith('/stories/library')).map((call) => call.path);

  it('shows one variety at a time: Kurmancî first, Soranî from the switch, and keeps the choice on this phone', async () => {
    const c = client({ 'GET /stories/library?dialect=sorani': ok(SORANI_LIBRARY) });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    expect(within(screen.getByRole('radiogroup', { name: 'Dialect' })).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Kurmancî', 'Soranî']);
    expect(chosen()).toEqual(['Kurmancî']);
    // Nothing chosen yet, so nothing kept.
    expect(kept()).toBeUndefined();
    expect(screen.getByLabelText(/Your progress\. 1 of 3 stories finished/)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Soranî' }));
    // The Soranî page: its own newest, counts and tally.
    expect(await screen.findByLabelText(/Your progress\. 0 of 1 stories finished/)).toBeTruthy();
    expect(chosen()).toEqual(['Soranî']);
    expect(kept()).toBe('sorani');
    const recent = screen.getByTestId('story-shelf-recent');
    expect(within(recent).getByRole('button', { name: 'بازاڕ, Read' })).toBeTruthy();
    expect(within(recent).queryByRole('button', { name: /^Nanê Germ/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Featured' })).toBeNull();
    expect(screen.getByRole('button', { name: 'All stories, 1' })).toBeTruthy();
    // What the reader is part-way through is theirs, whatever its variety.
    expect(screen.getByRole('button', { name: 'Bajar, Continue' })).toBeTruthy();
    expect(pages(c)).toEqual(['/stories/library?dialect=kurmanci', '/stories/library?dialect=sorani']);

    // Back again: the previous page shows at once and is re-requested behind it.
    fireEvent.click(screen.getByRole('radio', { name: 'Kurmancî' }));
    expect(screen.getByRole('heading', { name: 'Featured' })).toBeTruthy();
    expect(kept()).toBe('kurmanci');
    await waitFor(() => expect(pages(c)).toEqual(['/stories/library?dialect=kurmanci', '/stories/library?dialect=sorani', '/stories/library?dialect=kurmanci']));
  });

  it('searches, counts and sets a game up in the variety on show', async () => {
    localStorage.setItem('hevalo_stories_prefs_v1', JSON.stringify({ dialect: 'sorani' }));
    const c = fakeClient({
      'GET /stories/library?dialect=sorani': ok(SORANI_LIBRARY),
      'GET /story-games/active': ok({ games: [] }),
      'GET /stories?q=baz&dialect=sorani&limit=24': ok({ stories: [BAZAR], total: 1 }),
      'GET /stories?dialect=sorani&limit=50': ok({ stories: [BAZAR], total: 1 }),
      'GET /story-games/options': ok({ canHostOpen: false }),
    });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    // The phone remembered Soranî, so only its page is requested.
    expect(await screen.findByLabelText(/Your progress\. 0 of 1 stories finished/)).toBeTruthy();
    expect(chosen()).toEqual(['Soranî']);
    // The sheet counts the variety's own stories and offers its levels.
    fireEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    expect(within(sheet()).getByRole('button', { name: 'Show 1 story' })).toBeTruthy();
    expect(names(group('Level'))).toEqual(['Any level', 'Starter, First words and short sentences']);
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));

    fireEvent.change(screen.getByLabelText('Search stories'), { target: { value: 'baz' } });
    expect(await screen.findByText('1 story found')).toBeTruthy();
    expect(lists(c)).toEqual(['/stories?q=baz&dialect=sorani&limit=24']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Play with friends' }));
    expect(await screen.findByRole('radiogroup', { name: 'Who’s playing' })).toBeTruthy();
    expect(c.calls.some((call) => call.path === '/stories?dialect=sorani&limit=50')).toBe(true);
    expect(c.calls.some((call) => call.path.includes('dialect=kurmanci'))).toBe(false);
  });

  it('asks the list on show again in the other variety when the switch moves', async () => {
    const c = client({
      'GET /stories/library?dialect=sorani': ok(SORANI_LIBRARY),
      'GET /stories?category=fable&dialect=kurmanci&limit=50': ok({ stories: [NAN], total: 1 }),
      'GET /stories?category=fable&dialect=sorani&limit=50': ok({ stories: [BAZAR], total: 1 }),
    });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    fireEvent.click(screen.getByRole('button', { name: 'Animal fables, 1' }));
    expect(await screen.findByRole('button', { name: 'Nanê Germ, Read' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Soranî' }));
    // The Kurmancî shelves go at once, never shown under the other variety's name.
    expect(screen.queryByRole('button', { name: 'Nanê Germ, Read' })).toBeNull();
    expect(await screen.findByRole('button', { name: 'بازاڕ, Read' })).toBeTruthy();
    expect(lists(c)).toEqual(['/stories?category=fable&dialect=kurmanci&limit=50', '/stories?category=fable&dialect=sorani&limit=50']);
    // The chosen category stays chosen.
    expect(screen.getByRole('button', { name: 'Sort and filter: Animal fables' })).toBeTruthy();
  });

  it('opens on Soranî in a Soranî interface, until the reader chooses otherwise', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    const c = client({ 'GET /stories/library?dialect=sorani': ok(SORANI_LIBRARY) });
    testAuth.client = c;
    const view = renderWithProviders(<StoriesView />);
    // A Soranî interface names the varieties in its own script.
    await waitFor(() => expect(chosen()).toEqual(['سۆرانی']));
    // The interface's variety is only where the switch starts: nothing was chosen, so nothing is kept.
    expect(kept()).toBeUndefined();
    view.unmount();

    // A Soranî-interface reader who chose Kurmancî finds Kurmancî.
    resetPrefsCache();
    localStorage.setItem('hevalo_stories_prefs_v1', JSON.stringify({ dialect: 'kurmanci' }));
    renderWithProviders(<StoriesView />);
    await screen.findByRole('radiogroup', { name: 'زاراوە' });
    expect(chosen()).toEqual(['کورمانجی']);
  });

  it('says so when the stories for a game’s setup do not come, and opens no empty sheet', async () => {
    const c = client({ 'GET /stories?dialect=kurmanci&limit=50': fail({ status: 500, kind: 'server', message: 'down' }) });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Play with friends' }));
    expect(await screen.findByText(/try again|went wrong|could not/i)).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Who’s playing' })).toBeNull();
  });

  it('bookmarks at once, asks the server after, and takes it back when the server refuses', async () => {
    const c = client({
      'GET /stories?dialect=kurmanci&limit=24': ok({ stories: [NAN, BAJAR, BAZAR], total: 3 }),
      'PUT /stories/s1/bookmark': ok({ bookmarked: true }),
      'DELETE /stories/s3/bookmark': fail({ status: 500, kind: 'server', message: 'no' }),
    });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    // The bookmarks are on the cards of the whole list.
    fireEvent.click(await screen.findByRole('button', { name: 'All stories, 3' }));
    await screen.findByText('3 stories found');
    const felt: HapticEvent[] = [];
    const stop = onHaptic((event) => felt.push(event));
    // One tap on Nanê Germ, first in the list, marks it.
    fireEvent.click(screen.getAllByRole('button', { name: 'Bookmark' })[0]!);
    expect(felt).toEqual(['tap']);
    await waitFor(() => expect(c.calls.some((call) => call.method === 'PUT' && call.path === '/stories/s1/bookmark')).toBe(true));
    expect(screen.getAllByRole('button', { name: 'Bookmarked' })).toHaveLength(2);
    // An active bookmark is the saved yellow; an inactive one the page's quiet ink.
    for (const on of screen.getAllByRole('button', { name: 'Bookmarked' })) expect(fillOf(on)).toBe(NIGHT.saved);
    for (const off of screen.getAllByRole('button', { name: 'Bookmark' })) expect(fillOf(off)).toBe(NIGHT.textSecondary);

    // The Soranî story's bookmark cannot be removed: the mark comes back and the refusal shows.
    fireEvent.click(screen.getAllByRole('button', { name: 'Bookmarked' }).at(-1)!);
    await waitFor(() => expect(screen.getByText(/try again|went wrong|could not/i)).toBeTruthy());
    expect(screen.getAllByRole('button', { name: 'Bookmarked' })).toHaveLength(2);
    stop();

    // Back on the shelves, both stand on the Bookmarks shelf.
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    const bookmarks = await screen.findByTestId('story-shelf-bookmarks');
    const titles = within(bookmarks).getAllByText(/^(Nanê Germ|بازاڕ)$/).map((b) => b.textContent);
    expect(titles.sort()).toEqual(['Nanê Germ', 'بازاڕ']);
  });

  it('ends rapid bookmark taps on the last one, sending one request at a time', async () => {
    const answers: ((r: unknown) => void)[] = [];
    const later = () => new Promise((resolve) => answers.push(resolve));
    const c = client({
      'GET /stories?dialect=kurmanci&limit=24': ok({ stories: [NAN, BAJAR, BAZAR], total: 3 }),
      'PUT /stories/s1/bookmark': later,
      'DELETE /stories/s1/bookmark': later,
    } as never);
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    fireEvent.click(await screen.findByRole('button', { name: 'All stories, 3' }));
    await screen.findByText('3 stories found');
    // Nanê Germ's mark, first in the list, whichever way it stands.
    const mark = () => screen.getAllByRole('button', { name: /^Bookmark(ed)?$/ })[0]!;
    fireEvent.click(mark());
    fireEvent.click(mark());
    fireEvent.click(mark());
    // On the card at once, before any answer, and only the first tap has gone.
    expect(mark().getAttribute('aria-label')).toBe('Bookmarked');
    const writes = () => c.calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${call.path}`);
    expect(writes()).toEqual(['PUT /stories/s1/bookmark']);
    await act(async () => answers[0]!(ok({ bookmarked: true })));
    // The server holds what the last tap wanted, so nothing more is sent.
    expect(writes()).toEqual(['PUT /stories/s1/bookmark']);
    expect(mark().getAttribute('aria-label')).toBe('Bookmarked');
  });

  it('names a story’s level in the quiet pill, not in the gold of what is earned', async () => {
    testAuth.client = client({ 'GET /stories?dialect=kurmanci&limit=24': ok({ stories: [NAN, BAJAR, BAZAR], total: 3 }) });
    renderWithProviders(<StoriesView />);
    // On the cards; the books on the shelves print it as dots on their own cloth.
    fireEvent.click(await screen.findByRole('button', { name: 'All stories, 3' }));
    await screen.findByText('3 stories found');
    const levels = screen.getAllByText('Starter');
    expect(levels.length).toBeGreaterThan(0);
    for (const level of levels) expect(rgbOf(level.style.color)).toEqual(rgbOf(NIGHT.textSecondary));
  });

  it('says the stories are on their way rather than showing empty shelves', async () => {
    testAuth.client = client({}, library({ featured: [], recent: [], continue: [], bookmarks: [], categories: [], total: 0, me: { finished: 0, total: 0, averageScore: null } }));
    renderWithProviders(<StoriesView />);
    expect(await screen.findByText('Stories are on their way. A native speaker checks each one first.')).toBeTruthy();
    // A score nobody has yet is not spoken of.
    expect(screen.queryByText(/Average score/)).toBeNull();
  });

  it('offers to try again when the library does not load', async () => {
    const c = fakeClient({ 'GET /stories/library?dialect=kurmanci': fail({ status: 500, kind: 'server', message: 'down' }), 'GET /story-games/active': ok({ games: [] }) });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(c.calls.filter((call) => call.path === '/stories/library?dialect=kurmanci').length).toBe(2));
  });

  it('joins any game by its code, however it was typed, in the same boxes as the Games hub', async () => {
    const c = client({ 'POST /play/join': ok({ game: 'stories', lobbyId: 'g9' }) });
    testAuth.client = c;
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    await openJoin();
    // Too short to be a code, and nothing a code cannot hold, so nothing is requested yet.
    typeCode('AB1');
    expect((screen.getByLabelText('Join code') as HTMLInputElement).value).toBe('AB');
    expect(c.calls.some((call) => call.path === '/play/join')).toBe(false);
    typeCode('abc-234');
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('StoryGame', { id: 'g9' }));
    expect(c.calls.find((call) => call.path === '/play/join')?.body).toEqual({ code: 'ABC234' });
  });

  it('takes a pasted invite link to any game straight to that game', async () => {
    testAuth.client = client();
    renderWithProviders(<StoriesView />);
    await screen.findByRole('heading', { name: 'Featured' });
    await openJoin();
    const lobby = 'a1b2c3d4-0000-4000-8000-000000000001';
    typeCode(`https://hevalo.app/app/games/rhyme-match?id=${lobby}`);
    await act(async () => undefined);
    expect(navigation.navigate).toHaveBeenCalledWith('RhymeMatch', { id: lobby });
  });
});

describe('StoriesScreen', () => {
  afterEach(cleanup);

  it('hands an invite link that opened the app over to the game itself', () => {
    testAuth.client = client();
    renderWithProviders(<StoriesScreen id="g7" onExit={() => undefined} />);
    expect(navigation.replace).toHaveBeenCalledWith('StoryGame', { id: 'g7' });
  });
});
