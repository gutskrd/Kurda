import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { PublishedForGuests } from './PublishedForGuests';
import { renderApp, jsonResponse } from '../test/utils';

const realLocation = window.location;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  Object.defineProperty(window, 'location', { value: realLocation, configurable: true, writable: true });
});

/** Stands in for the browser's address, so a full-page move can be seen without leaving the test page. */
function watchMoves(): ReturnType<typeof vi.fn> {
  const replace = vi.fn();
  Object.defineProperty(window, 'location', { value: { ...realLocation, replace }, configurable: true, writable: true });
  return replace;
}

const page = (
  <PublishedForGuests href="/dictionary/" what="gate.what.course">
    <p>the members’ dictionary</p>
  </PublishedForGuests>
);

describe('PublishedForGuests', () => {
  it('sends a visitor to the published copy instead of asking them to join', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
    const replace = watchMoves();
    renderApp(page, ['/app/dictionary']);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dictionary/'));
    expect(screen.queryByText(/You need an account for this/)).not.toBeInTheDocument();
    expect(screen.queryByText('the members’ dictionary')).not.toBeInTheDocument();
  });

  it('shows a member the app’s own page', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url.includes('/me') ? jsonResponse(200, { user: { id: 'me', username: 'ada', emailVerified: true } }) : jsonResponse(200, {}))),
    );
    const replace = watchMoves();
    renderApp(page, ['/app/dictionary']);
    expect(await screen.findByText('the members’ dictionary')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
