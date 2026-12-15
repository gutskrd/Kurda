// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { StoryListItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { FeaturedStack } from './FeaturedStack';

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

/** Three picks in the editors' order: the first leads, the second lies under it and the third above. */
const picks = [
  story({ id: 'a' }),
  story({ id: 'b', slug: 'bajar', title: 'Bajar', summary: 'Em diçin bajêr.', me: reading({ paragraph: 2, share: 0.5 }) }),
  story({ id: 'c', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani', summary: 'ئێمە دەچینە بازاڕ.', me: reading({ finishedAt: '2026-10-01T00:00:00Z' }) }),
];

const front = (): HTMLElement => screen.getByTestId('story-stack-front');
const read = (): HTMLElement => screen.getByTestId('story-stack-read');

describe('the featured pile of books', () => {
  it('leads with the first pick, its title on the front spine, and says where it stands', () => {
    renderWithProviders(<FeaturedStack stories={picks} onOpen={() => undefined} />);
    expect(screen.getByText('Featured')).toBeTruthy();
    expect(front().textContent).toContain('Nanê Germ');
    expect(screen.getByTestId('story-stack').getAttribute('aria-valuetext')).toBe('2 of 3: Nanê Germ');
    expect(screen.getByText('Dayik nan dipêje.')).toBeTruthy();
    expect(read().getAttribute('aria-label')).toBe('Nanê Germ, Read');
  });

  it('moves with the arrows, with the button following the front book, and stops at either end', async () => {
    renderWithProviders(<FeaturedStack stories={picks} onOpen={() => undefined} />);
    fireEvent.click(screen.getByTestId('story-stack-down'));
    await waitFor(() => expect(front().textContent).toContain('Bajar'));
    expect(read().getAttribute('aria-label')).toBe('Bajar, Continue');
    expect(screen.getByText('Em diçin bajêr.')).toBeTruthy();
    expect(screen.getByTestId('story-stack-down').getAttribute('aria-disabled')).toBe('true');

    fireEvent.click(screen.getByTestId('story-stack-up'));
    await waitFor(() => expect(front().textContent).toContain('Nanê Germ'));
    fireEvent.click(screen.getByTestId('story-stack-up'));
    await waitFor(() => expect(front().textContent).toContain('بازاڕ'));
    expect(read().getAttribute('aria-label')).toBe('بازاڕ, Read again');
    expect(screen.getByTestId('story-stack-up').getAttribute('aria-disabled')).toBe('true');
  });

  it('opens the front story from the button', () => {
    const onOpen = vi.fn();
    renderWithProviders(<FeaturedStack stories={picks} onOpen={onOpen} />);
    fireEvent.click(read());
    expect(onOpen).toHaveBeenCalledWith(picks[0]);
  });

  it('shows nothing without picks', () => {
    renderWithProviders(<FeaturedStack stories={[]} onOpen={() => undefined} />);
    expect(screen.queryByText('Featured')).toBeNull();
    expect(screen.queryByTestId('story-stack')).toBeNull();
  });
});
