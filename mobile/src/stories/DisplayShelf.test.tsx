// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { StoryListItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { drag } from '../testing/finger';
import { DisplayShelf } from './DisplayShelf';

patchReactNativeWeb({ reduceMotion: true });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const reading = (over: Partial<NonNullable<StoryListItem['me']>>): StoryListItem['me'] => ({
  bookmarked: false,
  paragraph: 0,
  share: 0,
  finishedAt: null,
  bestCorrect: null,
  total: null,
  attemptsToday: 0,
  ...over,
});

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
  featured: true,
  cover: null,
  publishedAt: null,
  ...over,
});

/** Three stories begun, the latest read first: it stands on the plinth and the others follow it in reading order. */
const begun = [
  story({ id: 'a', me: reading({ paragraph: 3, share: 0.4 }), readingMinutes: 5 }),
  story({ id: 'b', slug: 'bajar', title: 'Bajar', summary: 'Em diçin bajêr.', me: reading({ paragraph: 2, share: 0.5 }) }),
  story({ id: 'c', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani', summary: 'ئێمە دەچینە بازاڕ.', me: reading({ paragraph: 1, share: 0.1 }) }),
];

const onPlinth = (): HTMLElement => screen.getByTestId('story-display-front');
const go = (): HTMLElement => screen.getByTestId('story-display-read');

describe('the display shelf of stories begun', () => {
  it('stands the latest read on the plinth, says how far in the reader is, and goes on with it', () => {
    const onOpen = vi.fn();
    renderWithProviders(<DisplayShelf shelf="reading" title="Continue reading" stories={begun} onOpen={onOpen} />);
    expect(screen.getByText('Continue reading')).toBeTruthy();
    expect(onPlinth().textContent).toContain('Nanê Germ');
    expect(screen.getByTestId('story-display').getAttribute('aria-valuetext')).toBe('1 of 3: Nanê Germ');
    expect(screen.getByText('Dayik nan dipêje.')).toBeTruthy();
    expect(screen.getByTestId('story-display-progress').textContent).toBe('40% read · 3 min left');
    expect(go().getAttribute('aria-label')).toBe('Nanê Germ, Continue');
    expect(screen.getByTestId('story-display-back').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(go());
    expect(onOpen).toHaveBeenCalledWith(begun[0]);
  });

  it('moves with the arrows, with the button and the progress following the plinth’s book, and stops at either end', async () => {
    renderWithProviders(<DisplayShelf shelf="reading" title="Continue reading" stories={begun} onOpen={() => undefined} />);
    fireEvent.click(screen.getByTestId('story-display-on'));
    await waitFor(() => expect(onPlinth().textContent).toContain('Bajar'));
    expect(go().getAttribute('aria-label')).toBe('Bajar, Continue');
    expect(screen.getByTestId('story-display-progress').textContent).toBe('50% read · 1 min left');

    fireEvent.click(screen.getByTestId('story-display-on'));
    await waitFor(() => expect(onPlinth().textContent).toContain('بازاڕ'));
    expect(go().getAttribute('aria-label')).toBe('بازاڕ, Continue');
    expect(screen.getByTestId('story-display-on').getAttribute('aria-disabled')).toBe('true');

    fireEvent.click(screen.getByTestId('story-display-back'));
    await waitFor(() => expect(onPlinth().textContent).toContain('Bajar'));
  });

  it('follows a finger: a slow pull settles on the nearest book, a flick carries on, and an upright move is the page’s', async () => {
    renderWithProviders(<DisplayShelf shelf="reading" title="Continue reading" stories={begun} onOpen={() => undefined} />);
    const stage = screen.getByTestId('story-display');
    await drag(stage, [-30, 0]);
    expect(onPlinth().textContent).toContain('Nanê Germ');
    await drag(stage, [0, -200]);
    expect(onPlinth().textContent).toContain('Nanê Germ');
    await drag(stage, [-40, 0], { flick: true });
    expect(onPlinth().textContent).not.toContain('Nanê Germ');
    // Pulled past the first book, it comes back to it.
    await drag(stage, [600, 0]);
    expect(onPlinth().textContent).toContain('Nanê Germ');
  });

  it('brings a book beside the plinth onto it with a tap, and opens the one on it', () => {
    const onOpen = vi.fn();
    renderWithProviders(<DisplayShelf shelf="reading" title="Continue reading" stories={begun} onOpen={onOpen} />);
    const stage = screen.getByTestId('story-display');
    const tap = (x: number): void => {
      fireEvent.mouseDown(stage, { clientX: x, clientY: 60 });
      fireEvent.mouseUp(stage, { clientX: x, clientY: 60 });
    };
    const middle = Number.parseFloat(stage.style.width) / 2;
    tap(middle + 150);
    expect(onOpen).not.toHaveBeenCalled();
    expect(onPlinth().textContent).toContain('Bajar');
    tap(middle);
    expect(onOpen).toHaveBeenCalledWith(begun[1]);
  });

  it('draws only the books near the plinth, however long the row', () => {
    const many = Array.from({ length: 30 }, (_, i) => story({ id: `s${i}`, slug: `s-${i}`, title: `Çîrok ${i}`, me: reading({ paragraph: 1, share: 0.2 }) }));
    renderWithProviders(<DisplayShelf shelf="reading" title="Continue reading" stories={many} onOpen={() => undefined} />);
    const drawn = screen.getByTestId('story-display').textContent ?? '';
    // The plinth's book and the three after it; none before the first.
    expect(many.filter((s) => drawn.includes(s.title)).map((s) => s.title)).toEqual(['Çîrok 0', 'Çîrok 1', 'Çîrok 2', 'Çîrok 3']);
  });

  it('shows nothing when nothing is begun', () => {
    renderWithProviders(<DisplayShelf shelf="reading" title="Continue reading" stories={[]} onOpen={() => undefined} />);
    expect(screen.queryByText('Continue reading')).toBeNull();
    expect(screen.queryByTestId('story-display')).toBeNull();
  });
});

/** Stories not begun, as the editors' picks hold them. */
const fresh = [story({ id: 'd', slug: 'roj', title: 'Roj', summary: 'Roj hiltê.' }), story({ id: 'e', slug: 'baran', title: 'Baran', level: 2, cefr: 'A2', readingMinutes: 4 })];

describe('a display shelf of stories not begun', () => {
  it('shows a new story’s level and length under the shelf and starts it from Read', async () => {
    const onOpen = vi.fn();
    renderWithProviders(<DisplayShelf shelf="featured" title="Featured" stories={fresh} onOpen={onOpen} />);
    const featured = screen.getByTestId('story-shelf-featured');
    expect(within(featured).getByText('Featured')).toBeTruthy();
    expect(within(featured).getByText('Roj hiltê.')).toBeTruthy();
    expect(within(featured).getByTestId('story-display-facts').textContent).toBe('Starter · 2 min');
    expect(within(featured).queryByTestId('story-display-progress')).toBeNull();
    fireEvent.click(within(featured).getByTestId('story-display-on'));
    await waitFor(() => expect(onPlinth().textContent).toContain('Baran'));
    // Readers see a level's plain name, never the CEFR letter.
    expect(within(featured).getByTestId('story-display-facts').textContent).toBe('Beginner · 4 min');
    expect(go().getAttribute('aria-label')).toBe('Baran, Read');
    fireEvent.click(go());
    expect(onOpen).toHaveBeenCalledWith(fresh[1]);
  });

  it('goes on with a bookmarked story the reader has begun, and offers one read to its end again', async () => {
    const marked = [
      story({ id: 'f', slug: 'kew', title: 'Kew', readingMinutes: 6, me: reading({ bookmarked: true, paragraph: 4, share: 0.5 }) }),
      story({ id: 'g', slug: 'gul', title: 'Gul', me: reading({ bookmarked: true, finishedAt: '2026-12-01T10:00:00Z', share: 1 }) }),
    ];
    renderWithProviders(<DisplayShelf shelf="bookmarks" title="Bookmarks" stories={marked} onOpen={() => undefined} />);
    expect(go().getAttribute('aria-label')).toBe('Kew, Continue');
    expect(screen.getByTestId('story-display-progress').textContent).toBe('50% read · 3 min left');
    fireEvent.click(screen.getByTestId('story-display-on'));
    await waitFor(() => expect(go().getAttribute('aria-label')).toBe('Gul, Read again'));
    // Marked as finished where the progress line was, with its level and length.
    expect(screen.queryByTestId('story-display-progress')).toBeNull();
    expect(screen.getByTestId('story-display-facts').textContent).toBe('Finished · Starter · 2 min');
  });

  it('offers the whole list behind a shelf that has one', () => {
    const seeAll = vi.fn();
    renderWithProviders(<DisplayShelf shelf="recent" title="Recently added" stories={fresh} seeAll={seeAll} onOpen={() => undefined} />);
    fireEvent.click(screen.getByTestId('story-shelf-recent-all'));
    expect(seeAll).toHaveBeenCalledTimes(1);
    cleanup();
    renderWithProviders(<DisplayShelf shelf="featured" title="Featured" stories={fresh} onOpen={() => undefined} />);
    expect(screen.queryByTestId('story-shelf-featured-all')).toBeNull();
  });
});
