import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route } from 'react-router-dom';
import { UserProfile } from './UserProfile';
import { renderApp, jsonResponse } from '../test/utils';
import { onNotice } from '../lib/notice';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

function routed(user: unknown, calls: Array<{ url: string; body: unknown; method?: string }> = []) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    // Everything that changes something is written down: a request sent or taken back, a friendship ended.
    if (url.includes('/friends/requests') || (init?.method ?? 'GET') !== 'GET') {
      calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : null, method: init?.method ?? 'GET' });
      return jsonResponse(200, { ok: true });
    }
    if (url.includes('/users/')) return jsonResponse(200, user);
    return jsonResponse(200, {});
  });
}

function render(user: unknown, calls?: Array<{ url: string; body: unknown; method?: string }>) {
  vi.stubGlobal('fetch', routed(user, calls));
  renderApp(<Routes><Route path="/app/users/:id" element={<UserProfile />} /></Routes>, ['/app/users/u2']);
}

describe('UserProfile (other user, full page)', () => {
  it('renders another user’s public profile with a friend action', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    render(
      {
        userId: 'u2',
        username: 'zana',
        displayName: 'Zana K',
        friendStatus: 'none',
        private: false,
        bio: 'poet',
        avatarUrl: 'https://cdn.test/z.png',
        background: { sku: 'bg', assetKey: 'backgrounds/a.webp', type: 'image', url: '/cosmetics/backgrounds/a.webp' },
        level: { xp: 500, level: 5, currentLevelXp: 400, nextLevelXp: 900, progress: 0.2 },
        premium: true,
        favoritePoem: { id: 'p1', title: 'River Song' },
        tier: 'silver',
        country: 'DE',
      },
      calls,
    );

    expect(await screen.findByText('Zana K')).toBeInTheDocument();
    // Country: its flag, drawn by Hevalo rather than fetched from elsewhere, before the name under the username.
    expect(screen.getByText('Germany')).toBeInTheDocument();
    await waitFor(() => expect((document.querySelector('.mkp-country img.flag') as HTMLImageElement | null)?.src).toMatch(/^data:image\/svg\+xml/));
    expect(document.querySelector('.ph-level-n')?.textContent).toBe('5');
    expect((document.querySelector('.ph-banner .pcard-bg-media') as HTMLImageElement | null)?.src).toContain('/cosmetics/backgrounds/a.webp');
    // A favourite an older app pinned is no longer shown.
    expect(screen.queryByText('River Song')).toBeNull();
    // No self-only Edit Profile button; a friend action instead.
    expect(screen.queryByRole('link', { name: /edit profile/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /add friend/i }));
    expect(calls.some((c) => c.url.includes('/friends/requests'))).toBe(true);
  });

  // Their numbers sit in the card with their name, as plain numbers.
  it('shows their numbers with their name, as numbers and not as ways into your own pages', async () => {
    const earned = (key: string) => ({ key, family: 'learning', tier: 1, tierKey: 'sifir', earnedAt: null, rarity: null });
    render({
      userId: 'u2',
      username: 'zana',
      displayName: 'Zana K',
      friendStatus: 'friends',
      private: false,
      bio: null,
      xp: 410,
      streak: 3,
      achievements: 5,
      earnedBadges: ['ders', 'agir', 'roj', 'dubare', 'rewi'].map(earned),
      league: { tier: 'cem' },
      online: true,
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Zana K' })).toBeInTheDocument();

    const card = document.querySelector<HTMLElement>('.ph')!;
    const figure = (label: string) => within(card).getByText(label, { selector: '.mkp-fact-label' }).parentElement?.querySelector('.mkp-fact-value')?.textContent;
    expect(figure('Streak')).toBe('3');
    expect(figure('XP')).toBe('410');
    // Badges are in the row beside the handle, not a fourth figure: the top three of five badges and the league, the rest counted.
    expect(within(card).queryByText('Badges', { selector: '.mkp-fact-label' })).toBeNull();
    const row = within(card.querySelector<HTMLElement>('.ph-handle')!).getByRole('button', { name: 'Zana K’s collection, Badges: 5' });
    expect(row.querySelectorAll('.bdg-pill-icon')).toHaveLength(3);
    expect(row.querySelector('.bdg-pill-more')).toHaveTextContent('+3');
    // Every profile shows the same three figures: with no friends to count, Friends says 0.
    expect(figure('Friends')).toBe('0');
    expect(within(card).getByRole('list').querySelectorAll('a')).toHaveLength(0);

    // Here now is said once, by their name; an empty bio is not announced on somebody else's profile.
    expect(within(card).getAllByText('Online')).toHaveLength(1);
    expect(screen.queryByText(/no bio/i)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Add a few words about yourself' })).toBeNull();
    expect(document.querySelector('aside')).toBeNull();
  });

  it('opens who they know from the friends figure, as from the line under the bio', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/friends')
          ? jsonResponse(200, { friends: [{ userId: 'u3', username: 'rojin', displayName: 'Rojîn' }], total: 1 })
          : jsonResponse(200, { userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false }),
      ),
    );
    renderApp(<Routes><Route path="/app/users/:id" element={<UserProfile />} /></Routes>, ['/app/users/u2']);
    await screen.findByRole('heading', { level: 1, name: 'Zana K' });
    const strip = document.querySelector<HTMLElement>('.ph .mkp-facts')!;
    await userEvent.click(within(strip).getByRole('button', { name: /Friends/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('button', { name: 'Rojîn' })).toBeInTheDocument();
  });

  it('offers a friend a game, and only a friend', async () => {
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'friends', private: false });
    await userEvent.click(await screen.findByRole('button', { name: 'Play' }));
    expect(await screen.findByRole('dialog', { name: 'Play with Zana K' })).toBeInTheDocument();
  });

  it('offers a friend’s garden to visit once something stands in it, and only to friends', async () => {
    const garden = { level: 1, things: [{ kind: 'hinar', u: 3, v: 3, stage: 2, ready: false }] };
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'friends', private: false, garden });
    expect(await screen.findByRole('link', { name: 'Visit garden' })).toHaveAttribute('href', '/app/gardens/u2');
  });

  it('offers no garden visit to somebody who is not a friend yet', async () => {
    const garden = { level: 1, things: [{ kind: 'hinar', u: 3, v: 3, stage: 2, ready: false }] };
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false, garden });
    expect(await screen.findByRole('heading', { level: 1, name: 'Zana K' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Visit garden' })).toBeNull();
  });

  // The corner menu leads with sharing their profile, with report and block as separate items, and unfriend for friends.
  it('keeps what can be done about them in the corner menu: share, and report and block apart', async () => {
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false });
    const more = await screen.findByRole('button', { name: 'More about Zana K' });
    expect(document.querySelector('.ph-corner')).toContainElement(more);
    await userEvent.click(more);
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual(['Share profile', 'Report', 'Block']);
    // None of it is among the buttons under their words.
    expect(within(document.querySelector<HTMLElement>('.pc-acts')!).queryByRole('button', { name: /block|report/i })).toBeNull();
  });

  it('lets you stop being friends from the menu, asked twice, and offers them again as somebody to add', async () => {
    const calls: Array<{ url: string; body: unknown; method?: string }> = [];
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'friends', private: false }, calls);
    await userEvent.click(await screen.findByRole('button', { name: 'More about Zana K' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual(['Share profile', 'Remove friend', 'Report', 'Block']);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove Zana K as a friend' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByRole('menuitem', { name: /press again to confirm/i }));
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/friends/u2'))).toBe(true);
    expect(await screen.findByRole('button', { name: 'Add friend' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Message' })).toBeNull();
  });

  it('copies their profile’s address where the device has no share sheet, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } });
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false });
    await userEvent.click(await screen.findByRole('button', { name: 'More about Zana K' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Share profile' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/app\/users\/u2$/));
    expect(await screen.findByRole('menuitem', { name: 'Copied' })).toBeInTheDocument();
  });

  it('has no Play for someone who is not a friend', async () => {
    render({ userId: 'u4', username: 'baran', displayName: 'Baran', friendStatus: 'none', private: false });
    expect(await screen.findByRole('button', { name: /add friend/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
  });

  it('shows a private notice for a private profile', async () => {
    render({ userId: 'u3', username: 'ghost', displayName: 'Ghost', friendStatus: 'none', private: true });
    expect(await screen.findByText('Ghost')).toBeInTheDocument();
    expect(screen.getByText(/private/i)).toBeInTheDocument();
    // Full showcase is not rendered.
    expect(document.querySelector('.mkp-showcase')).toBeNull();
  });

  it('hands over a ticket for a friend request, and takes it back from Requested', async () => {
    const calls: Array<{ url: string; body: unknown; method?: string }> = [];
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false }, calls);

    await userEvent.click(await screen.findByRole('button', { name: 'Add friend' }));
    expect(calls).toContainEqual(expect.objectContaining({ method: 'POST', body: { userId: 'u2' } }));
    const requested = await screen.findByRole('button', { name: 'Cancel your request to Zana K' });
    expect(requested).toHaveTextContent('Requested');
    expect(screen.getByRole('status')).toHaveTextContent('Request sent');
    // The ticket on its way to them.
    expect(document.querySelector('.friend-ask-ticket.is-away')).not.toBeNull();

    await userEvent.click(requested);
    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(await screen.findByRole('button', { name: 'Add friend' })).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/friends/requests/u2'))).toBe(true);
    // And back it comes.
    expect(document.querySelector('.friend-ask-ticket.is-back')).not.toBeNull();
  });

  it('sends no ticket flying under Reduce Motion: the button simply says Requested', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false });
    await userEvent.click(await screen.findByRole('button', { name: 'Add friend' }));
    expect(await screen.findByRole('button', { name: 'Cancel your request to Zana K' })).toHaveTextContent('Requested');
    expect(document.querySelector('.friend-ask-ticket')).toBeNull();
  });
});

/** Serves the profile, and holds each write until the test answers it; `writes` lists them in order. */
function heldWrites(user: unknown) {
  const writes: Array<{ method: string; url: string; answer: (res: Response) => void }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method !== 'GET') return new Promise<Response>((answer) => writes.push({ method, url, answer }));
      if (url.includes('/users/')) return jsonResponse(200, user);
      return jsonResponse(200, {});
    }),
  );
  renderApp(<Routes><Route path="/app/users/:id" element={<UserProfile />} /></Routes>, ['/app/users/u2']);
  return writes;
}

describe('UserProfile friend answers, shown before the server has them', () => {
  const zana = (friendStatus: string) => ({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus, private: false });

  it('says Requested at once, and offers Add friend again with the reason when the server refuses', async () => {
    const writes = heldWrites(zana('none'));
    await userEvent.click(await screen.findByRole('button', { name: 'Add friend' }));
    expect(screen.getByRole('button', { name: 'Cancel your request to Zana K' })).toHaveTextContent('Requested');
    writes[0]!.answer(jsonResponse(409, { code: 'LIMIT_REACHED', message: 'too many', details: { limit: 'friend_requests_sent', max: 50 } }));
    expect(await screen.findByRole('button', { name: 'Add friend' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).not.toBeEmptyDOMElement();
  });

  it('ends quick presses in the last one, sending it only once the first is answered', async () => {
    const writes = heldWrites(zana('none'));
    await userEvent.click(await screen.findByRole('button', { name: 'Add friend' }));
    // Taken back before the request has even been answered.
    await userEvent.click(screen.getByRole('button', { name: 'Cancel your request to Zana K' }));
    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(screen.getByRole('button', { name: 'Add friend' })).toBeInTheDocument();
    expect(writes.map((w) => w.method)).toEqual(['POST']);
    writes[0]!.answer(jsonResponse(200, { outcome: 'requested' }));
    await waitFor(() => expect(writes.map((w) => w.method)).toEqual(['POST', 'DELETE']));
    writes[1]!.answer(jsonResponse(200, { ok: true }));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(screen.getByRole('button', { name: 'Add friend' })).toBeInTheDocument();
  });

  it('ends a friendship once confirmed, before the server answers, and makes you friends again with a notice if refused', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    const writes = heldWrites(zana('friends'));
    await userEvent.click(await screen.findByRole('button', { name: 'More about Zana K' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove Zana K as a friend' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /press again to confirm/i }));
    expect(await screen.findByRole('button', { name: 'Add friend' })).toBeInTheDocument();
    expect(writes.map((w) => `${w.method} ${new URL(w.url).pathname}`)).toEqual(['DELETE /friends/u2']);
    writes[0]!.answer(jsonResponse(503, {}));
    expect(await screen.findByRole('button', { name: 'Message' })).toBeInTheDocument();
    expect(notices).toHaveLength(1);
    stop();
  });

  it('makes you friends at once on Accept, and brings the request back with a notice if refused', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    const writes = heldWrites(zana('pending_in'));
    await userEvent.click(await screen.findByRole('button', { name: 'Accept request' }));
    expect(await screen.findByRole('button', { name: 'Message' })).toBeInTheDocument();
    writes[0]!.answer(jsonResponse(404, { code: 'NO_REQUEST', message: 'no pending request from that user' }));
    expect(await screen.findByRole('button', { name: 'Accept request' })).toBeInTheDocument();
    expect(notices).toEqual(['Something went wrong. Please try again.']);
    stop();
  });
});
