import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { jsonResponse, renderApp } from '../test/utils';
import type { FeedItem } from '../lib/types';
import { FeedCard } from '../feed/FeedCard';
import { showSnack } from '../lib/snack';
import { SNACK_ACTION_MS, SNACK_MS, SnackBar } from './SnackBar';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const engagement = (bookmarked: boolean): FeedItem['engagement'] => ({
  likes: 0,
  bookmarks: bookmarked ? 1 : 0,
  reposts: 0,
  liked: false,
  bookmarked,
  reposted: false,
});

const post = (bookmarked = false): FeedItem => ({
  key: 'library:s1',
  targetType: 'library',
  id: 's1',
  kind: 'story',
  author: { id: 'a1', username: 'dilan', avatarUrl: null },
  title: 'Çîroka min',
  excerpt: 'Rojeke em derketin rê.',
  imageUrl: null,
  href: '/app/library/s1',
  viewCount: 3,
  commentCount: 0,
  engagement: engagement(bookmarked),
  at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
});

/** Signed in, with the bookmark set to the state asked for, or refused when `refuse` is set. */
function serve(refuse = false): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'baran' } });
      if (url.includes('/bookmark')) {
        if (refuse) return jsonResponse(500, { error: { code: 'INTERNAL', message: 'x' } });
        const on = (JSON.parse(String(init?.body)) as { on: boolean }).on;
        return jsonResponse(200, { on, engagement: engagement(on) });
      }
      return jsonResponse(200, {});
    }),
  );
}

function wall(start: FeedItem): void {
  renderApp(
    <Routes>
      <Route
        path="/"
        element={
          <>
            <FeedCard item={start} />
            <SnackBar />
          </>
        }
      />
      <Route path="/app/saved" element={<p>Saved page</p>} />
    </Routes>,
  );
}

const snackText = () => screen.queryByTestId('snack')?.textContent ?? null;

describe('the snack at the foot of the page', () => {
  it('says a save once the server kept it, and See all opens Saved', async () => {
    serve();
    wall(post());
    const save = await screen.findByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);
    await waitFor(() => expect(snackText()).toBe('SavedSee all'));
    await userEvent.click(screen.getByRole('button', { name: 'See all' }));
    expect(await screen.findByText('Saved page')).toBeInTheDocument();
  });

  it('says a post let go of plainly, with nothing to press', async () => {
    serve();
    wall(post(true));
    const unsave = await screen.findByRole('button', { name: 'Remove from saved' });
    await waitFor(() => expect(unsave).toBeEnabled());
    await userEvent.click(unsave);
    await waitFor(() => expect(snackText()).toBe('Removed from saved'));
    expect(screen.queryByRole('button', { name: 'See all' })).toBeNull();
  });

  it('says nothing when the server refused the save', async () => {
    serve(true);
    wall(post());
    const save = await screen.findByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(snackText()).toBeNull();
  });

  it('shows one at a time in a live region, the newest in place of the last', () => {
    render(<SnackBar />);
    act(() => {
      showSnack({ text: 'Saved' });
      showSnack({ text: 'Link copied' });
    });
    expect(screen.getAllByTestId('snack')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Link copied');
  });

  it('goes by itself, a little later when it offers a next step', () => {
    vi.useFakeTimers();
    render(<SnackBar />);
    // The wait, then the short fade out, each its own tick.
    const wait = (ms: number) => {
      act(() => vi.advanceTimersByTime(ms));
      act(() => vi.advanceTimersByTime(300));
    };
    act(() => showSnack({ text: 'Link copied' }));
    wait(SNACK_MS);
    expect(snackText()).toBeNull();
    act(() => showSnack({ text: 'Saved', action: { label: 'See all', onPress: () => undefined } }));
    wait(SNACK_MS);
    expect(snackText()).toBe('SavedSee all');
    wait(SNACK_ACTION_MS - SNACK_MS);
    expect(snackText()).toBeNull();
  });
});
