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

/**
 * Routes fetch by URL, longest key first: '/friends/requests/outgoing' contains '/friends/requests', so a plain find()
 * would hand the sent list the incoming fixture.
 */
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
  // Two labels are built from a name ("Remove {name} as a friend"), and a lost placeholder would show its braces.
  it('reads in the chosen language, names and all', async () => {
    localStorage.setItem('hevalo_locale', 'fr');
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [] },
        '/friends': { friends: [{ userId: 'u2', username: 'zana' }] },
      }),
    );
    renderApp(<Friends />);

    expect(await screen.findByRole('heading', { name: 'Amis', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Trouver des gens' })).toHaveAttribute('href', '/app/search');
    expect(screen.getByRole('heading', { name: 'Tes amis' })).toBeInTheDocument();
    // What ends a friendship is behind the row’s ⋯, named for the person too.
    await userEvent.click(screen.getByRole('button', { name: 'Plus d’options pour zana' }));
    expect(screen.getByTitle('Retirer zana de tes amis')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Bloquer' })).toBeInTheDocument();
  });

  it('lists your friends and hides requests when there are none', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [] },
        '/friends': { friends: [{ userId: 'u2', username: 'zana' }] },
      }),
    );
    renderApp(<Friends />);

    expect(await screen.findByText('zana')).toBeInTheDocument();
    expect(screen.getByText('@zana')).toBeInTheDocument();
    expect(screen.queryByText('Requests')).not.toBeInTheDocument();
  });

  it('renders a friend’s resolved avatar image when present', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [] },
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
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [] },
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

  it('shows incoming requests with accept/decline', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [{ userId: 'u3', username: 'rojda' }] },
        '/friends': { friends: [] },
      }),
    );
    renderApp(<Friends />);

    expect(await screen.findByText('Requests')).toBeInTheDocument();
    expect(screen.getByText('rojda')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /accept/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /decline/i })).toBeInTheDocument();
  });

  it('shows requests you sent, so a misfire is visible', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [{ userId: 'u7', username: 'hevi' }] },
        '/friends/requests': { requests: [] },
        '/friends': { friends: [] },
      }),
    );
    renderApp(<Friends />);

    expect(await screen.findByText('Sent')).toBeInTheDocument();
    expect(screen.getByText('hevi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel your request to hevi/i })).toBeInTheDocument();
  });

  it('does not mistake an incoming request for one you sent', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [{ userId: 'u3', username: 'rojda' }] },
        '/friends': { friends: [] },
      }),
    );
    renderApp(<Friends />);

    await screen.findByText('Requests');
    expect(screen.queryByText('Sent')).not.toBeInTheDocument();
    // One row, in the incoming section — not two.
    expect(screen.getAllByText('rojda')).toHaveLength(1);
  });

  it('takes a sent request back on the second press', async () => {
    const fetchMock = routedFetch({
      '/friends/requests/outgoing': { requests: [{ userId: 'u7', username: 'hevi' }] },
      '/friends/requests': { requests: [] },
      '/friends': { friends: [] },
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp(<Friends />);

    const cancel = await screen.findByRole('button', { name: /cancel your request to hevi/i });
    await userEvent.click(cancel);
    // Armed, not fired: one press must not undo something silently.
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/friends/requests/u7'))).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).includes('/friends/requests/u7') && init?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('offers a game with each friend: the invite sheet, with them already chosen', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [] },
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

  // Removing and blocking end a friendship, so they sit behind the row's ⋯, away from the game button.
  it('keeps the game in a friend’s row and puts removing and blocking behind its ⋯', async () => {
    const fetchMock = routedFetch({
      '/friends/requests/outgoing': { requests: [] },
      '/friends/requests': { requests: [] },
      '/friends': { friends: [{ userId: 'u2', username: 'zana', displayName: 'Zana' }] },
    });
    vi.stubGlobal('fetch', fetchMock);
    const first = renderApp(<Friends />);
    const sent = (method: string, path: string): boolean =>
      fetchMock.mock.calls.some(([url, init]) => String(url).endsWith(path) && init?.method === method);

    expect(await screen.findByRole('button', { name: 'Play with Zana' })).toBeInTheDocument();
    // Nothing in the row itself takes them off the list or blocks them.
    expect(screen.queryByText('Remove')).not.toBeInTheDocument();
    expect(screen.queryByText('Block')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'More about Zana' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual(['Remove', 'Report', 'Block']);

    // Removing is asked twice, there in the menu.
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Remove zana as a friend' }));
    expect(sent('DELETE', '/friends/u2')).toBe(false);
    await userEvent.click(within(menu).getByRole('menuitem', { name: /press again to confirm/i }));
    await waitFor(() => expect(sent('DELETE', '/friends/u2')).toBe(true));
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
        if (url.includes('/friends/requests')) return jsonResponse(200, { requests: [] });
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

  it('takes a removed friend off the list once confirmed, and brings them back with a notice if the server refuses', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'DELETE' && url.endsWith('/friends/u2')) return new Promise<Response>((r) => (answer = r));
        if (url.includes('/friends/requests')) return jsonResponse(200, { requests: [] });
        if (url.includes('/friends')) return jsonResponse(200, { friends: [{ userId: 'u2', username: 'zana', displayName: 'Zana' }] });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Friends />);

    await userEvent.click(await screen.findByRole('button', { name: 'More about Zana' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove zana as a friend' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /press again to confirm/i }));
    expect(screen.queryByRole('button', { name: 'Play with Zana' })).not.toBeInTheDocument();
    answer(jsonResponse(503, {}));
    expect(await screen.findByRole('button', { name: 'Play with Zana' })).toBeInTheDocument();
    expect(notices).toHaveLength(1);
    stop();
  });

  it('sends finding someone new to Search', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch({
        '/friends/requests/outgoing': { requests: [] },
        '/friends/requests': { requests: [] },
        '/friends': { friends: [] },
      }),
    );
    renderApp(<Friends />);

    // One field for people and words, with the people you may know under it.
    expect(await screen.findByRole('link', { name: 'Find people' })).toHaveAttribute('href', '/app/search');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });
  it('says so when accepting would take their friend list past its limit, instead of the request just staying', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST' && url.includes('/friends/requests/u3/accept')) {
          return jsonResponse(409, {
            code: 'FRIENDS_FULL',
            message: 'their friend list is full (max 500)',
            details: { limit: 'friends', max: 500, theirs: true },
          });
        }
        if (url.includes('/friends/requests/outgoing')) return jsonResponse(200, { requests: [] });
        if (url.includes('/friends/requests')) return jsonResponse(200, { requests: [{ userId: 'u3', username: 'rojda' }] });
        if (url.includes('/friends')) return jsonResponse(200, { friends: [] });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Friends />);

    await userEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('They already have 500 friends, the most anyone can have.');
  });

  it('shows each request as a friendship ticket, which Accept stamps and then lets go', async () => {
    let incoming = [{ userId: 'u3', username: 'rojda', displayName: 'Rojda', avatarUrl: null }];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && url.includes('/friends/requests/u3/accept')) {
        incoming = [];
        return jsonResponse(200, { ok: true });
      }
      if (url.includes('/friends/requests/outgoing')) return jsonResponse(200, { requests: [] });
      if (url.includes('/friends/requests')) return jsonResponse(200, { requests: incoming });
      if (url.includes('/friends')) return jsonResponse(200, { friends: [] });
      return jsonResponse(200, {});
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp(<Friends />);

    const ticket = await screen.findByRole('group', { name: 'Rojda wants to be friends' });
    expect(ticket).toHaveClass('ticket', 'ticket--friend');
    await userEvent.click(within(ticket).getByRole('button', { name: 'Accept' }));
    // The stub torn, the stamp on, and said aloud.
    expect(await within(ticket).findByText('Friends')).toHaveClass('ticket-stamp');
    expect(ticket).toHaveClass('is-torn');
    expect(within(ticket).getByRole('status')).toHaveTextContent('You and Rojda are friends now');
    // Then the request leaves the list.
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Rojda wants to be friends' })).not.toBeInTheDocument());
  });

  it('folds a declined request away', async () => {
    const fetchMock = routedFetch({
      '/friends/requests/outgoing': { requests: [] },
      '/friends/requests': { requests: [{ userId: 'u3', username: 'rojda' }] },
      '/friends': { friends: [] },
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp(<Friends />);

    const ticket = await screen.findByRole('group', { name: 'rojda wants to be friends' });
    await userEvent.click(within(ticket).getByRole('button', { name: 'Decline' }));
    expect(ticket).toHaveClass('is-leaving');
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/friends/requests/u3/decline') && init?.method === 'POST')).toBe(true),
    );
  });

  it('stamps an accepted ticket before the server answers', async () => {
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return new Promise<Response>((r) => (answer = r));
        if (url.includes('/friends/requests/outgoing')) return jsonResponse(200, { requests: [] });
        if (url.includes('/friends/requests')) return jsonResponse(200, { requests: [{ userId: 'u3', username: 'rojda' }] });
        if (url.includes('/friends')) return jsonResponse(200, { friends: [] });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Friends />);

    const ticket = await screen.findByRole('group', { name: 'rojda wants to be friends' });
    await userEvent.click(within(ticket).getByRole('button', { name: 'Accept' }));
    expect(within(ticket).getByText('Friends')).toHaveClass('ticket-stamp');
    answer(jsonResponse(500, {}));
    // Refused: the ticket opens again, and the page says why.
    expect(await within(ticket).findByRole('button', { name: 'Accept' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on our end. Please try again shortly.');
  });

  it('takes a sent request off the list at once, and puts it back when the server keeps it', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'DELETE') return new Promise<Response>((r) => (answer = r));
        if (url.includes('/friends/requests/outgoing')) return jsonResponse(200, { requests: [{ userId: 'u7', username: 'hevi' }] });
        if (url.includes('/friends/requests')) return jsonResponse(200, { requests: [] });
        if (url.includes('/friends')) return jsonResponse(200, { friends: [] });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Friends />);

    await userEvent.click(await screen.findByRole('button', { name: /cancel your request to hevi/i }));
    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(screen.queryByText('hevi')).not.toBeInTheDocument();
    answer(jsonResponse(503, {}));
    expect(await screen.findByText('hevi')).toBeInTheDocument();
    expect(notices).toHaveLength(1);
    stop();
  });
});
