import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Friends } from './Friends';
import { renderApp, jsonResponse } from '../test/utils';
import { onNotice } from '../lib/notice';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

/** Routes fetch by URL, longest key first, so a path inside another's is not mistaken for it. */
function routedFetch(map: Record<string, unknown>) {
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  // `init` is unused here but kept in the signature so tests can assert on the
  // method a control actually sent, not merely on the URL it touched.
  return vi.fn(async (url: string, _init?: RequestInit) => {
    const key = keys.find((k) => url.includes(k));
    return jsonResponse(200, key ? map[key] : {});
  });
}

describe('Friends', () => {
  // Two labels are built from a name ("Unfollow {name}?"), and a lost placeholder would show its braces.
  it('reads in the chosen language, names and all', async () => {
    localStorage.setItem('hevalo_locale', 'fr');
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends': { friends: [{ userId: 'u2', username: 'zana' }] },
      }),
    );
    renderApp(<Friends />);

    expect(await screen.findByRole('heading', { name: 'Amis', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Trouver des gens' })).toHaveAttribute('href', '/app/search');
    expect(screen.getByRole('heading', { name: 'Tes amis' })).toBeInTheDocument();
    // What ends a friendship is behind the row’s ⋯, named for the person too.
    await userEvent.click(screen.getByRole('button', { name: 'Plus d’options pour zana' }));
    expect(screen.getByTitle('Ne plus suivre zana ?')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Bloquer' })).toBeInTheDocument();
  });

  it('lists your friends', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends': { friends: [{ userId: 'u2', username: 'zana' }] },
      }),
    );
    renderApp(<Friends />);

    expect(await screen.findByText('zana')).toBeInTheDocument();
    expect(screen.getByText('@zana')).toBeInTheDocument();
  });

  it('renders a friend’s resolved avatar image when present', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends': { friends: [{ userId: 'u2', username: 'zana', avatarUrl: 'https://cdn.test/a.png' }] },
      }),
    );
    renderApp(<Friends />);

    await screen.findByText('zana');
    const img = document.querySelector('.friend-avatar img') as HTMLImageElement | null;
    expect(img?.src).toBe('https://cdn.test/a.png');
  });

  it('shows an online presence dot for online friends only', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends': {
          friends: [
            { userId: 'u2', username: 'online1', online: true },
            { userId: 'u3', username: 'offline1', online: false },
          ],
        },
      }),
    );
    renderApp(<Friends />);

    await screen.findByText('online1');
    // Exactly one presence dot (the online friend).
    expect(document.querySelectorAll('.presence-dot')).toHaveLength(1);
  });

  it('offers a game with each friend: the invite sheet, with them already chosen', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends': { friends: [{ userId: 'u2', username: 'zana', displayName: 'Zana' }] },
      }),
    );
    renderApp(<Friends />);

    await userEvent.click(await screen.findByRole('button', { name: 'Play with Zana' }));
    const sheet = await screen.findByRole('dialog', { name: 'Play with Zana' });
    // The game is the reader's to choose; the friend is already ticked.
    expect(within(sheet).getByRole('radiogroup', { name: 'Game' })).toBeInTheDocument();
    expect(await within(sheet).findByRole('checkbox', { name: /Zana/ })).toBeChecked();
    expect(within(sheet).getByRole('button', { name: 'Create and invite (1)' })).toBeInTheDocument();
  });

  // Unfollowing and blocking end a friendship, so they sit behind the row's ⋯, away from the game button.
  it('keeps the game in a friend’s row and puts unfollowing and blocking behind its ⋯', async () => {
    const fetchMock = routedFetch({
      '/friends': { friends: [{ userId: 'u2', username: 'zana', displayName: 'Zana' }] },
    });
    vi.stubGlobal('fetch', fetchMock);
    const first = renderApp(<Friends />);
    const sent = (method: string, path: string): boolean =>
      fetchMock.mock.calls.some(([url, init]) => String(url).endsWith(path) && init?.method === method);

    expect(await screen.findByRole('button', { name: 'Play with Zana' })).toBeInTheDocument();
    // Nothing in the row itself takes them off the list or blocks them.
    expect(screen.queryByText('Unfollow')).not.toBeInTheDocument();
    expect(screen.queryByText('Block')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'More about Zana' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual(['Unfollow', 'Report', 'Block']);

    // Unfollowing is asked twice, there in the menu.
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Unfollow Zana?' }));
    expect(sent('DELETE', '/users/u2/follow')).toBe(false);
    await userEvent.click(within(menu).getByRole('menuitem', { name: /press again to confirm/i }));
    await waitFor(() => expect(sent('DELETE', '/users/u2/follow')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    first.unmount();

    // A block says what it does before it is done.
    renderApp(<Friends />);
    await userEvent.click(await screen.findByRole('button', { name: 'More about Zana' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Block' }));
    const ask = screen.getByRole('dialog', { name: 'Block Zana' });
    expect(sent('POST', '/friends/u2/block')).toBe(false);
    await userEvent.click(within(ask).getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(sent('POST', '/friends/u2/block')).toBe(true));
  });

  it('takes a blocked friend off the list at once, and brings them back with a notice if the server refuses', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST' && url.endsWith('/friends/u2/block')) return new Promise<Response>((r) => (answer = r));
        if (url.includes('/friends')) return jsonResponse(200, { friends: [{ userId: 'u2', username: 'zana', displayName: 'Zana' }] });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Friends />);

    await userEvent.click(await screen.findByRole('button', { name: 'More about Zana' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Block' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Block Zana' })).getByRole('button', { name: 'Block' }));
    expect(screen.queryByRole('button', { name: 'Play with Zana' })).not.toBeInTheDocument();
    answer(jsonResponse(503, {}));
    expect(await screen.findByRole('button', { name: 'Play with Zana' })).toBeInTheDocument();
    expect(notices).toHaveLength(1);
    stop();
  });

  it('takes an unfollowed friend off the list once confirmed, and brings them back with a notice if the server refuses', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'DELETE' && url.endsWith('/users/u2/follow')) return new Promise<Response>((r) => (answer = r));
        if (url.includes('/friends')) return jsonResponse(200, { friends: [{ userId: 'u2', username: 'zana', displayName: 'Zana' }] });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Friends />);

    await userEvent.click(await screen.findByRole('button', { name: 'More about Zana' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unfollow Zana?' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /press again to confirm/i }));
    expect(screen.queryByRole('button', { name: 'Play with Zana' })).not.toBeInTheDocument();
    answer(jsonResponse(503, {}));
    expect(await screen.findByRole('button', { name: 'Play with Zana' })).toBeInTheDocument();
    expect(notices).toHaveLength(1);
    stop();
  });

  it('says how friends are made while there are none, and sends finding someone new to Search', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends': { friends: [] },
      }),
    );
    renderApp(<Friends />);

    expect(await screen.findByText('When you follow each other, you are friends.')).toBeInTheDocument();
    // One field for people and words, with the people you may know under it.
    expect(await screen.findByRole('link', { name: 'Find people' })).toHaveAttribute('href', '/app/search');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });
});
