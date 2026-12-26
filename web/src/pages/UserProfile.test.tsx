import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route } from 'react-router-dom';
import { whenFollowed, whenUnfollowed, type FriendStatus } from '@kurda/shared';
import { UserProfile } from './UserProfile';
import { renderApp, jsonResponse } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

interface Call {
  url: string;
  method: string;
}

/** Serves the profile and, as the server does, where the two stand after each follow and unfollow. */
function routed(user: { friendStatus: string }, calls: Call[] = []) {
  let status = user.friendStatus as FriendStatus;
  return vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (method !== 'GET') {
      calls.push({ url, method });
      status = method === 'DELETE' ? whenUnfollowed(status) : whenFollowed(status);
      return jsonResponse(200, { status });
    }
    if (url.includes('/users/')) return jsonResponse(200, user);
    return jsonResponse(200, {});
  });
}

function render(user: { friendStatus: string } & Record<string, unknown>, calls?: Call[]) {
  vi.stubGlobal('fetch', routed(user, calls));
  renderApp(<Routes><Route path="/app/users/:id" element={<UserProfile />} /></Routes>, ['/app/users/u2']);
}

describe('UserProfile (other user, full page)', () => {
  it('renders another user’s public profile with a way to follow them', async () => {
    const calls: Call[] = [];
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
    // No self-only Edit Profile button; following instead.
    expect(screen.queryByRole('link', { name: /edit profile/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Follow' }));
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/users/u2/follow'))).toBe(true);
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
      counts: { posts: 4, followers: 1280, following: 9 },
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Zana K' })).toBeInTheDocument();

    const card = document.querySelector<HTMLElement>('.ph')!;
    const figure = (label: string) => within(card).getByText(label, { selector: '.mkp-fact-label' }).parentElement?.querySelector('.mkp-fact-value')?.textContent;
    expect(figure('Streak')).toBe('3');
    expect(figure('XP')).toBe('410');
    // Badges are in the row beside the handle, not a figure of their own: the top three of five badges and the league, the rest counted.
    expect(within(card).queryByText('Badges', { selector: '.mkp-fact-label' })).toBeNull();
    const row = within(card.querySelector<HTMLElement>('.ph-handle')!).getByRole('button', { name: 'Zana K’s collection, Badges: 5' });
    expect(row.querySelectorAll('.bdg-pill-icon')).toHaveLength(3);
    expect(row.querySelector('.bdg-pill-more')).toHaveTextContent('+3');
    expect(figure('Followers')).toBe('1.2K');
    expect(figure('Following')).toBe('9');
    expect(within(card).getByRole('list').querySelectorAll('a')).toHaveLength(0);

    // Here now is said once, by their name; an empty bio is not announced on somebody else's profile.
    expect(within(card).getAllByText('Online')).toHaveLength(1);
    expect(screen.queryByText(/no bio/i)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Add a few words about yourself' })).toBeNull();
    expect(document.querySelector('aside')).toBeNull();
  });

  it('leaves the follow figures out where the server keeps the counts to itself', async () => {
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false, counts: null });
    await screen.findByRole('heading', { level: 1, name: 'Zana K' });
    expect([...document.querySelectorAll('.ph .mkp-fact-label')].map((label) => label.textContent)).toEqual(['Streak', 'XP']);
  });

  it('opens who they know from the line under the bio', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/friends')
          ? jsonResponse(200, { friends: [{ userId: 'u3', username: 'rojin', displayName: 'Rojîn' }], total: 1 })
          : jsonResponse(200, { userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false }),
      ),
    );
    renderApp(<Routes><Route path="/app/users/:id" element={<UserProfile />} /></Routes>, ['/app/users/u2']);
    await userEvent.click(await screen.findByRole('button', { name: /Friends · 1/ }));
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

  // The corner menu leads with sharing their profile, with report and block as separate items.
  it('keeps what can be done about them in the corner menu: share, and report and block apart', async () => {
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false });
    const more = await screen.findByRole('button', { name: 'More about Zana K' });
    expect(document.querySelector('.ph-corner')).toContainElement(more);
    await userEvent.click(more);
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual(['Share profile', 'Report', 'Block']);
    // None of it is among the buttons under their words.
    expect(within(document.querySelector<HTMLElement>('.pc-acts')!).queryByRole('button', { name: /block|report/i })).toBeNull();
  });

  it('ends a friendship by unfollowing, asked twice: they still follow you, and you can follow them back', async () => {
    const calls: Call[] = [];
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'friends', private: false }, calls);
    const friends = await screen.findByRole('button', { name: 'Unfollow Zana K?' });
    expect(friends).toHaveTextContent('Friends');
    await userEvent.click(friends);
    expect(calls).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(await screen.findByRole('button', { name: 'Follow back' })).toBeInTheDocument();
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual(['DELETE /users/u2/follow']);
    // Messages and games are for friends.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Message' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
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
    expect(await screen.findByRole('button', { name: 'Follow' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
  });

  it('shows a private notice for a private profile', async () => {
    render({ userId: 'u3', username: 'ghost', displayName: 'Ghost', friendStatus: 'none', private: true });
    expect(await screen.findByText('Ghost')).toBeInTheDocument();
    expect(screen.getByText(/private/i)).toBeInTheDocument();
    // Full showcase is not rendered.
    expect(document.querySelector('.mkp-showcase')).toBeNull();
  });

  it('follows somebody and counts it, and takes it back on the second press', async () => {
    const calls: Call[] = [];
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'none', private: false, counts: { posts: 0, followers: 7, following: 3 } }, calls);
    const followers = (): string | null | undefined => screen.getByText('Followers').parentElement?.querySelector('.mkp-fact-value')?.textContent;

    await userEvent.click(await screen.findByRole('button', { name: 'Follow' }));
    const following = await screen.findByRole('button', { name: 'Unfollow Zana K?' });
    expect(following).toHaveTextContent('Following');
    expect(screen.getByRole('status')).toHaveTextContent('Following');
    await waitFor(() => expect(followers()).toBe('8'));

    await userEvent.click(following);
    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(await screen.findByRole('button', { name: 'Follow' })).toBeInTheDocument();
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual(['POST /users/u2/follow', 'DELETE /users/u2/follow']);
    await waitFor(() => expect(followers()).toBe('7'));
  });

  it('makes friends of two by following back, with a message and a game to offer', async () => {
    render({ userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus: 'follower', private: false });
    await userEvent.click(await screen.findByRole('button', { name: 'Follow back' }));
    expect(screen.getByRole('button', { name: 'Unfollow Zana K?' })).toHaveTextContent('Friends');
    expect(await screen.findByRole('button', { name: 'Message' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });
});

/** Serves the profile, and holds each write until the test answers it; `writes` lists them in order. */
function heldWrites(friendStatus: FriendStatus) {
  const writes: Array<{ method: string; url: string; answer: (res: Response) => void }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method !== 'GET') return new Promise<Response>((answer) => writes.push({ method, url, answer }));
      if (url.includes('/users/')) return jsonResponse(200, { userId: 'u2', username: 'zana', displayName: 'Zana K', friendStatus, private: false });
      return jsonResponse(200, {});
    }),
  );
  renderApp(<Routes><Route path="/app/users/:id" element={<UserProfile />} /></Routes>, ['/app/users/u2']);
  return writes;
}

describe('UserProfile following, shown before the server has it', () => {
  it('says Following at once, and offers Follow again with the reason when the server refuses', async () => {
    const writes = heldWrites('none');
    await userEvent.click(await screen.findByRole('button', { name: 'Follow' }));
    expect(screen.getByRole('button', { name: 'Unfollow Zana K?' })).toHaveTextContent('Following');
    writes[0]!.answer(jsonResponse(409, { code: 'LIMIT_REACHED', message: 'too many', details: { limit: 'following', max: 1000 } }));
    expect(await screen.findByRole('button', { name: 'Follow' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You follow 1000 people, the most anyone can.');
  });

  it('ends quick presses in the last one, sending it only once the first is answered', async () => {
    const writes = heldWrites('none');
    await userEvent.click(await screen.findByRole('button', { name: 'Follow' }));
    // Taken back before the first has even been answered.
    await userEvent.click(screen.getByRole('button', { name: 'Unfollow Zana K?' }));
    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(screen.getByRole('button', { name: 'Follow' })).toBeInTheDocument();
    expect(writes.map((w) => w.method)).toEqual(['POST']);
    writes[0]!.answer(jsonResponse(200, { status: 'following' }));
    await waitFor(() => expect(writes.map((w) => w.method)).toEqual(['POST', 'DELETE']));
    writes[1]!.answer(jsonResponse(200, { status: 'none' }));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(screen.getByRole('button', { name: 'Follow' })).toBeInTheDocument();
  });

  it('keeps you friends, with the reason, when the server refuses to end it', async () => {
    const writes = heldWrites('friends');
    await userEvent.click(await screen.findByRole('button', { name: 'Unfollow Zana K?' }));
    await userEvent.click(screen.getByRole('button', { name: /press again to confirm/i }));
    expect(screen.getByRole('button', { name: 'Follow back' })).toBeInTheDocument();
    writes[0]!.answer(jsonResponse(503, {}));
    expect(await screen.findByRole('button', { name: 'Unfollow Zana K?' })).toHaveTextContent('Friends');
    expect(screen.getByRole('button', { name: 'Message' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).not.toBeEmptyDOMElement();
  });
});
