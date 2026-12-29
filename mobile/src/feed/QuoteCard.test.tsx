// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
const reader = vi.hoisted(() => ({ large: false }));
vi.mock('../a11y/useFontScale', async (whole) => ({ ...(await whole<typeof import('../a11y/useFontScale')>()), useLargeText: () => reader.large }));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { PostQuoteView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { navigation } from '../play/testing/navigation';
import { QuoteCard, quoteTall } from './QuoteCard';

patchReactNativeWeb({ reduceMotion: true });

beforeEach(() => navigation.navigate.mockReset());
afterEach(() => cleanup());

const QUOTED: PostQuoteView = {
  gone: false,
  id: 'q1',
  author: { id: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null },
  kind: 'story',
  title: 'Rovî û Gur',
  excerpt: 'Carekê hebû, carekê tune bû…',
  image: { url: 'https://media.test/q1.webp', alt: null, width: 800, height: 600 },
  pictures: 3,
  poll: true,
  at: new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
};

describe('a quoted post', () => {
  it('shows who wrote it and when, its title and start, a thumbnail counting the rest, and that it asks a poll', () => {
    renderWithProviders(<QuoteCard quoted={QUOTED} />);
    expect(screen.getByText('Azad')).toBeTruthy();
    expect(screen.getByText(/^@azad · /)).toBeTruthy();
    expect(screen.getByText('Rovî û Gur')).toBeTruthy();
    expect(screen.getByText('Carekê hebû, carekê tune bû…')).toBeTruthy();
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.getByText('Poll')).toBeTruthy();
  });

  it('puts the time under the name in large letters, where one line would cut it', () => {
    const byline = (): string => getComputedStyle(screen.getByText(/^@azad · /).parentElement!).flexDirection;
    const { unmount } = renderWithProviders(<QuoteCard quoted={QUOTED} />);
    expect(byline()).toBe('row');
    unmount();
    reader.large = true;
    onTestFinished(() => void (reader.large = false));
    renderWithProviders(<QuoteCard quoted={QUOTED} />);
    expect(byline()).toBe('column');
  });

  it('opens the quoted post when tapped, named for a screen reader', () => {
    renderWithProviders(<QuoteCard quoted={QUOTED} />);
    fireEvent.click(screen.getByRole('link', { name: 'Quoted post by Azad: Rovî û Gur' }));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'q1' });
  });

  it('counts no more pictures when there is one, and shows no poll when there is none', () => {
    renderWithProviders(<QuoteCard quoted={{ ...QUOTED, pictures: 1, poll: false, title: null }} />);
    expect(screen.queryByText(/^\+/)).toBeNull();
    expect(screen.queryByText('Poll')).toBeNull();
    expect(screen.getByRole('link', { name: 'Quoted post by Azad: Carekê hebû, carekê tune bû…' })).toBeTruthy();
  });

  it('is written in the ink of the paper it stands on, and knows how tall it stands there', () => {
    renderWithProviders(<QuoteCard quoted={QUOTED} ink="#fbf3e4" />);
    for (const words of ['Azad', 'Rovî û Gur', 'Carekê hebû, carekê tune bû…']) expect(getComputedStyle(screen.getByText(words)).color).toBe('rgb(251, 243, 228)');
    const short = { ...QUOTED, title: null, image: null, pictures: 0, poll: false };
    expect(quoteTall(QUOTED, 300, 1)).toBeGreaterThan(quoteTall(short, 300, 1));
    expect(quoteTall(QUOTED, 300, 1.35)).toBeGreaterThan(quoteTall(QUOTED, 300, 1));
    expect(quoteTall({ gone: true, id: 'q1' }, 300, 1)).toBe(48);
  });

  it('keeps its frame and says so when the quoted post is gone', () => {
    renderWithProviders(<QuoteCard quoted={{ gone: true, id: 'q1' }} />);
    expect(screen.getByTestId('quote-card').textContent).toBe('This post is unavailable.');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('is not opened from a post being written', () => {
    renderWithProviders(<QuoteCard quoted={QUOTED} openable={false} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
