import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppTree } from '../App';
import { en } from '../i18n/en';
import { jsonResponse } from '../test/utils';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** The whole app at `at`, signed in when `me` is given, with every other request answered empty. */
function visit(at: string, me?: Record<string, unknown>): ReturnType<typeof vi.fn> {
  if (me) localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const fetchMock = vi.fn(async (url: string) => {
    if (me && url.endsWith('/me')) return jsonResponse(200, { user: me });
    // A visitor's lesson asks for a guest session; a busy server's answer leaves the page waiting with no user to read.
    if (url.endsWith('/auth/guest')) return jsonResponse(503, { error: { code: 'UNAVAILABLE', message: 'busy' } });
    return jsonResponse(200, url.endsWith('/gifts/bag') ? { arrivals: [] } : {});
  });
  vi.stubGlobal('fetch', fetchMock);
  const Router = ({ children }: { children: React.ReactNode }): React.JSX.Element => <MemoryRouter initialEntries={[at]}>{children}</MemoryRouter>;
  render(<AppTree Router={Router} />);
  return fetchMock;
}

const askedForTakes = (fetchMock: ReturnType<typeof vi.fn>): boolean => fetchMock.mock.calls.some(([url]) => /\/reactions(\?|$)/.test(String(url)));

describe('what the app fetches only where it is used', () => {
  it('leaves Hevalo’s recorded lines out of the front page', async () => {
    const fetchMock = visit('/');
    await screen.findByRole('heading', { level: 1 });
    await act(() => new Promise((done) => setTimeout(done, 300)));
    expect(askedForTakes(fetchMock)).toBe(false);
  });

  it('reads the lines once a visitor reaches a lesson', async () => {
    const fetchMock = visit('/try');
    await waitFor(() => expect(askedForTakes(fetchMock)).toBe(true));
    // The guest session's answer is read before the test ends, so nothing is left running into the next.
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/guest'))).toBe(true));
    await act(() => new Promise((done) => setTimeout(done, 50)));
  });

  it('still asks a member to agree again, from the part fetched after signing in', async () => {
    visit('/about', { id: 'me', username: 'ada', displayName: null, emailVerified: true, needsReconsent: true });
    expect(await screen.findByRole('dialog', { name: en['reconsent.title'] })).toBeInTheDocument();
  });
});
