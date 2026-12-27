import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { friendCodeUserId } from '@kurda/shared';
import { FriendCodeButton, FriendCodeView } from './FriendCode';
import { FriendCodeLink } from './FriendCodeLink';
import { Profile } from '../pages/Profile';
import { AppRoutes } from '../App';
import { jsonResponse, renderApp, routedFetch } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const ADA = { id: ID, name: 'Ada Lovelace', username: 'ada', avatarUrl: null };

describe('the friend code, full screen', () => {
  it('shows who it is, the code with the logo in its middle, and what it is for', () => {
    renderApp(<FriendCodeView person={ADA} onClose={() => undefined} />);
    const dialog = screen.getByRole('dialog', { name: 'Your friend code' });
    expect(dialog).toHaveTextContent('Ada Lovelace');
    expect(dialog.querySelector('.fcode-handle')?.textContent).toBe('@ada');
    expect(dialog).toHaveTextContent('Scan to follow me on Hevalo');
    const code = screen.getByRole('img', { name: 'Ada Lovelace’s friend code' });
    // The short address in capitals keeps the code sparse, with room in its middle for the logo.
    expect(code.getAttribute('data-modules')).toBe('37');
    expect(code.querySelectorAll('path')).toHaveLength(1);
    expect(code.querySelector('image')?.getAttribute('href')).toBe('/apple-touch-icon.png');
  });

  it('closes with Escape and with its ✕, which has focus when it opens', async () => {
    const onClose = vi.fn();
    renderApp(<FriendCodeView person={ADA} onClose={onClose} />);
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('copies the code’s own short address where there is no share sheet, and says so', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } });
    renderApp(<FriendCodeView person={ADA} onClose={() => undefined} />);
    await userEvent.click(screen.getByRole('button', { name: 'Share link' }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/add/${ID}`);
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('opens from its button on your profile and gives focus back when it closes', async () => {
    renderApp(<FriendCodeButton person={ADA} />);
    const open = screen.getByRole('button', { name: 'Friend code' });
    await userEvent.click(open);
    expect(screen.getByRole('dialog', { name: 'Your friend code' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(open).toHaveFocus();
  });
});

function Where(): React.JSX.Element {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

const visit = (at: string) =>
  renderApp(
    <>
      <Routes>
        <Route path="/add/:id" element={<FriendCodeLink />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </>,
    [at],
  );

/** The site's own route table, to show the address is one it answers. */
const visitSite = (at: string) =>
  renderApp(
    <>
      <AppRoutes />
      <Where />
    </>,
    [at],
  );

describe('a scanned friend code’s address', () => {
  it('opens that person’s profile, read in the capitals the code carries', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, {})));
    visitSite(`/ADD/${ID.toUpperCase()}`);
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(`/app/users/${ID}`));
  });

  it('opens your own profile when the code is yours', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
    vi.stubGlobal('fetch', vi.fn(routedFetch({ '/me': { user: { id: ID, username: 'ada', email: 'a@b.c', emailVerified: true } } })));
    visit(`/add/${ID}`);
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/profile'));
  });

  it('is a page that is not there for anything but a person’s id', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, {})));
    visit('/add/someone');
    expect(await screen.findByText('404')).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe('/add/someone');
  });

  it('holds the same address the code is drawn from, which both apps read back', () => {
    expect(friendCodeUserId(`${window.location.origin}/ADD/${ID.toUpperCase()}`, [window.location.origin])).toBe(ID);
  });
});

describe('the friend code on your own profile', () => {
  const me = {
    id: ID,
    email: 'ada@example.com',
    username: 'ada',
    displayName: 'Ada Lovelace',
    emailVerified: true,
    bio: null,
    xp: 0,
    streak: { current: 0, longest: 0, freezes: 0, lastActiveOn: null },
    profileVisibility: 'everyone',
    profilePhotoUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const serve = (user: Record<string, unknown>): void => {
    vi.stubGlobal(
      'fetch',
      vi.fn(routedFetch({ '/me/wallet': { balances: { zer: 0 } }, '/me/inventory': { items: [] }, '/friends': { friends: [], total: 0 }, '/me': { user } })),
    );
  };

  it('is offered to an adult, who can be sent a request', async () => {
    serve({ ...me, knownAdult: true });
    renderApp(<Profile />, ['/app/profile']);
    expect(await screen.findByRole('button', { name: 'Friend code' })).toBeInTheDocument();
  });

  it('is not offered to a minor or an account of unknown age, who never receives a request', async () => {
    serve({ ...me, minor: true, knownAdult: false });
    renderApp(<Profile />, ['/app/profile']);
    expect(await screen.findByRole('button', { name: 'Share profile' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Friend code' })).not.toBeInTheDocument();
  });
});
