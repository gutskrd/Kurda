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
import { ReadingPile } from './ReadingPile';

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

/** Three stories begun, the latest read first: it leads, the second lies under it and the third above. */
const begun = [
  story({ id: 'a', me: reading({ paragraph: 3, share: 0.4 }), readingMinutes: 5 }),
  story({ id: 'b', slug: 'bajar', title: 'Bajar', summary: 'Em diçin bajêr.', me: reading({ paragraph: 2, share: 0.5 }) }),
  story({ id: 'c', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani', summary: 'ئێمە دەچینە بازاڕ.', me: reading({ paragraph: 1, share: 0.1 }) }),
];

const front = (): HTMLElement => screen.getByTestId('story-stack-front');
const go = (): HTMLElement => screen.getByTestId('story-stack-read');

describe('the pile of stories begun', () => {
  it('leads with the latest read, says how far in the reader is, and goes on with it', () => {
    const onOpen = vi.fn();
    renderWithProviders(<ReadingPile stories={begun} onOpen={onOpen} />);
    expect(screen.getByText('Continue reading')).toBeTruthy();
    expect(front().textContent).toContain('Nanê Germ');
    expect(screen.getByTestId('story-stack').getAttribute('aria-valuetext')).toBe('2 of 3: Nanê Germ');
    expect(screen.getByText('Dayik nan dipêje.')).toBeTruthy();
    expect(screen.getByTestId('story-stack-progress').textContent).toBe('40% read · 3 min left');
    expect(go().getAttribute('aria-label')).toBe('Nanê Germ, Continue');
    fireEvent.click(go());
    expect(onOpen).toHaveBeenCalledWith(begun[0]);
  });

  it('moves with the arrows, with the button and the progress following the front book, and stops at either end', async () => {
    renderWithProviders(<ReadingPile stories={begun} onOpen={() => undefined} />);
    fireEvent.click(screen.getByTestId('story-stack-down'));
    await waitFor(() => expect(front().textContent).toContain('Bajar'));
    expect(go().getAttribute('aria-label')).toBe('Bajar, Continue');
    expect(screen.getByTestId('story-stack-progress').textContent).toBe('50% read · 1 min left');
    expect(screen.getByTestId('story-stack-down').getAttribute('aria-disabled')).toBe('true');

    fireEvent.click(screen.getByTestId('story-stack-up'));
    await waitFor(() => expect(front().textContent).toContain('Nanê Germ'));
    fireEvent.click(screen.getByTestId('story-stack-up'));
    await waitFor(() => expect(front().textContent).toContain('بازاڕ'));
    expect(go().getAttribute('aria-label')).toBe('بازاڕ, Continue');
    expect(screen.getByTestId('story-stack-up').getAttribute('aria-disabled')).toBe('true');
  });

  it('draws only the books near the front, however long the pile', () => {
    const many = Array.from({ length: 30 }, (_, i) => story({ id: `s${i}`, slug: `s-${i}`, title: `Çîrok ${i}`, me: reading({ paragraph: 1, share: 0.2 }) }));
    renderWithProviders(<ReadingPile stories={many} onOpen={() => undefined} />);
    const drawn = screen.getByTestId('story-stack').textContent ?? '';
    const titles = many.filter((s) => drawn.includes(`${s.title}Starter`)).length;
    expect(titles).toBe(9);
  });

  it('shows nothing when nothing is begun', () => {
    renderWithProviders(<ReadingPile stories={[]} onOpen={() => undefined} />);
    expect(screen.queryByText('Continue reading')).toBeNull();
    expect(screen.queryByTestId('story-stack')).toBeNull();
  });
});
