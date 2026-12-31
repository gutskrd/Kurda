import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { RequireAccount } from './RequireAccount';
import { renderApp, jsonResponse } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const guest = () => vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));

function member(emailVerified = true): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/me')
        ? jsonResponse(200, { user: { id: 'me', username: 'ada', emailVerified } })
        : jsonResponse(200, {}),
    ),
  );
}

const inside = <p>the protected thing</p>;

describe('RequireAccount', () => {
  it('lets a member through', async () => {
    member();
    renderApp(<RequireAccount what="gate.what.sendMessages">{inside}</RequireAccount>, ['/app/messages']);
    expect(await screen.findByText('the protected thing')).toBeInTheDocument();
  });

  it('asks a visitor rather than bouncing them to a login form', async () => {
    guest();
    renderApp(<RequireAccount what="gate.what.sendMessages">{inside}</RequireAccount>, ['/app/messages']);

    // Asked rather than redirected with no explanation.
    expect(await screen.findByText(/You need an account for this/)).toBeInTheDocument();
    expect(screen.queryByText('the protected thing')).not.toBeInTheDocument();
  });

  it('says what the page is for, so the ask makes sense', async () => {
    guest();
    renderApp(<RequireAccount what="gate.what.playOthers">{inside}</RequireAccount>, ['/app/games/quiz']);
    expect(await screen.findByText(/to play against other people you need a free account/i)).toBeInTheDocument();
  });

  /** A solo round is scored against an account too, so a guest is asked rather than shown an error. */
  it('asks a guest who opens a game played alone', async () => {
    guest();
    renderApp(<RequireAccount what="gate.what.play">{inside}</RequireAccount>, ['/app/games/peyvok']);
    expect(await screen.findByText(/to play the games you need a free account/i)).toBeInTheDocument();
    expect(screen.queryByText('the protected thing')).not.toBeInTheDocument();
  });

  it('offers both doors and a way back to what is open', async () => {
    guest();
    renderApp(<RequireAccount what="gate.what.savePosts">{inside}</RequireAccount>, ['/app/saved']);

    expect(await screen.findByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Back to Community' })).toHaveAttribute('href', '/app/civak');
  });

  // A game invite carries its lobby in the query, which the way back after signing in must keep.
  it('keeps the whole address, query and all, for the way back', async () => {
    guest();
    function From(): React.JSX.Element {
      return <p>back to {String((useLocation().state as { from?: string } | null)?.from)}</p>;
    }
    renderApp(
      <Routes>
        <Route path="/app/games/peyvok-battle" element={<RequireAccount what="gate.what.playOthers">{inside}</RequireAccount>} />
        <Route path="/register" element={<From />} />
        <Route path="/login" element={<From />} />
      </Routes>,
      ['/app/games/peyvok-battle?id=b1'],
    );

    await userEvent.click(await screen.findByRole('link', { name: 'Create an account' }));
    expect(screen.getByText('back to /app/games/peyvok-battle?id=b1')).toBeInTheDocument();
  });

  it('still holds an unverified account away from the page', async () => {
    member(false);
    const { container } = renderApp(<RequireAccount what="gate.what.sendMessages">{inside}</RequireAccount>, ['/app/messages']);

    // Opening the app to guests must not bypass email verification. Mounted alone the redirect has nowhere to land, so
    // the test checks that neither the page nor the sign-in prompt renders.
    await waitFor(() => expect(container.querySelector('.gate')).toBeNull());
    expect(screen.queryByText('the protected thing')).not.toBeInTheDocument();
    expect(screen.queryByText(/You need an account/)).not.toBeInTheDocument();
  });
});
