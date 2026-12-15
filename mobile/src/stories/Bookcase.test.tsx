// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import type { StoryListItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { Bookcase } from './Bookcase';

patchReactNativeWeb({ reduceMotion: true });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

const shelfOf = [story({ id: 'a' }), story({ id: 'b', slug: 'bajar', title: 'Bajar', level: 2, readingMinutes: 5 }), story({ id: 'c', slug: 'gol', title: 'Gola Şîn', level: 3 })];

const books = (key: string): HTMLElement[] => within(screen.getByTestId(`story-shelf-${key}`)).getAllByRole('button').filter((b) => b.getAttribute('aria-selected') !== null);

describe('the bookcase of stories not begun', () => {
  it('stands each shelf with its first book turned out, the rest by their spines', () => {
    renderWithProviders(<Bookcase shelves={[{ key: 'featured', title: 'Featured', stories: shelfOf }]} onOpen={() => undefined} />);
    expect(screen.getByText('Featured')).toBeTruthy();
    expect(books('featured').map((b) => b.getAttribute('aria-label'))).toEqual(['Nanê Germ, Read', 'Bajar, Beginner', 'Gola Şîn, Intermediate']);
    expect(screen.getByTestId('story-book-open').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('story-shelf-featured').textContent).toContain('Starter · 2 min');
  });

  it('turns a book out at a tap on its spine and opens it at a second, or from Read', () => {
    const onOpen = vi.fn();
    renderWithProviders(<Bookcase shelves={[{ key: 'featured', title: 'Featured', stories: shelfOf }]} onOpen={onOpen} />);
    fireEvent.click(books('featured')[1]!);
    expect(onOpen).not.toHaveBeenCalled();
    expect(books('featured').map((b) => b.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    expect(screen.getByTestId('story-shelf-featured').textContent).toContain('Beginner · 5 min');
    expect(screen.getByTestId('story-shelf-featured-read').getAttribute('aria-label')).toBe('Bajar, Read');

    fireEvent.click(books('featured')[1]!);
    expect(onOpen).toHaveBeenLastCalledWith(shelfOf[1]);
    fireEvent.click(screen.getByTestId('story-shelf-featured-read'));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('offers the whole list behind a shelf that has one', () => {
    const seeAll = vi.fn();
    renderWithProviders(
      <Bookcase
        shelves={[
          { key: 'recent', title: 'Recently added', stories: shelfOf, seeAll },
          { key: 'bookmarks', title: 'Bookmarks', stories: shelfOf.slice(0, 1) },
        ]}
        onOpen={() => undefined}
      />,
    );
    fireEvent.click(screen.getByTestId('story-shelf-recent-all'));
    expect(seeAll).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('story-shelf-bookmarks-all')).toBeNull();
  });

  it('stands nothing without shelves', () => {
    renderWithProviders(<Bookcase shelves={[]} onOpen={() => undefined} />);
    expect(screen.queryByTestId('story-bookcase')).toBeNull();
  });
});
