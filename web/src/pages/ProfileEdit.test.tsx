import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileEdit } from './ProfileEdit';
import { renderApp, jsonResponse } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

const meUser = {
  id: '1',
  email: 'ada@example.com',
  username: 'ada',
  displayName: 'Ada Lovelace',
  emailVerified: true,
  bio: 'Learning Kurdish.',
  xp: 3200,
  streak: { current: 5, longest: 9, freezes: 0, lastActiveOn: '2026-08-24' },
  profileVisibility: 'everyone',
  profilePhotoUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function editFetch(calls: Array<{ url: string; body: unknown }>, user: unknown = meUser) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/me/profile-picture')) {
      calls.push({ url: `${init?.method ?? 'GET'} /me/profile-picture`, body: null });
      return jsonResponse(200, { ok: true });
    }
    if (url.includes('/me/cosmetics/avatar')) {
      calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : null });
      return jsonResponse(200, { avatarKey: null });
    }
    if (url.includes('/cosmetics/avatars')) {
      return jsonResponse(200, {
        avatars: [
          { key: 'default-01', requiresPremium: false },
          { key: 'default-02', requiresPremium: true },
        ],
      });
    }
    if (url.includes('/users/1')) {
      calls.push({ url: 'GET /users/1', body: null });
      return jsonResponse(200, { userId: '1', username: 'ada', frameSku: null, sections: { posts: true, games: true, likes: true, saved: true, reposts: true } });
    }
    if (url.includes('/me/inventory')) return jsonResponse(200, { items: [] });
    if (url.includes('/me/wallet')) return jsonResponse(200, { balances: { zer: 0 } });
    if (url.includes('/shop')) return jsonResponse(200, { items: [] });
    if (url.includes('/me')) {
      if (init?.method === 'PATCH') calls.push({ url: 'PATCH /me', body: init.body ? JSON.parse(init.body as string) : null });
      return jsonResponse(200, { user });
    }
    return jsonResponse(200, {});
  });
}

describe('Edit Profile page', () => {
  it('shows the details form and photo controls', async () => {
    vi.stubGlobal('fetch', editFetch([]));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    expect(await screen.findByLabelText('Display name')).toHaveValue('Ada Lovelace');
    expect(screen.getByLabelText('Bio')).toHaveValue('Learning Kurdish.');
    // Each detail says it is optional and who sees it.
    expect(screen.getByLabelText('Display name')).toHaveAccessibleDescription('Optional. Others see it and can search for you by it.');
    expect(screen.getByLabelText('Bio')).toHaveAccessibleDescription(expect.stringContaining('Optional. Shown on your profile.'));
    expect(screen.getByLabelText('Country')).toHaveAccessibleDescription('Optional. Shown on your profile, and it puts you on your country’s rankings.');
    expect(screen.getByRole('button', { name: /upload your own/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to your profile/i })).toHaveAttribute('href', '/app/profile');
  });

  it('starts with who can see your profile, in Settings’ words, leading to where it is changed', async () => {
    vi.stubGlobal('fetch', editFetch([], { ...meUser, profileVisibility: 'friends' }));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    const row = await screen.findByRole('link', { name: /Profile visibility/ });
    expect(row).toHaveAttribute('href', '/app/settings/visibility');
    expect(row).toHaveTextContent('Friends only');
    // Before every other part of the page.
    expect(row.compareDocumentPosition(screen.getByLabelText('Display name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row.compareDocumentPosition(screen.getByRole('button', { name: /upload your own/i })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('picks a free default avatar via PUT /me/cosmetics/avatar', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', editFetch(calls));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    const tile = await screen.findByRole('radio', { name: 'Avatar 1' });
    await userEvent.click(tile);
    expect(await screen.findByText('Profile picture updated.')).toBeInTheDocument();
    expect(calls.find((c) => c.url.includes('/me/cosmetics/avatar'))?.body).toEqual({ key: 'default-01' });
  });

  it('locks premium avatars for a non-premium user (no equip on tap)', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', editFetch(calls, { ...meUser, premium: false }));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    const locked = await screen.findByRole('radio', { name: /Avatar 2 \(Hevalo\+, locked\)/ });
    expect(locked).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(locked);
    expect(await screen.findByText(/only for Hevalo\+ members/i)).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/me/cosmetics/avatar'))).toBe(false);
  });

  it('offers no avatar to tap until the list says which are locked', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    const base = editFetch([], { ...meUser, premium: false });
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/cosmetics/avatars')) await held;
      return base(url, init);
    }));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    const group = await screen.findByRole('radiogroup', { name: /avatar/i });
    // Only the no-avatar choice can be pressed while the list is on its way.
    expect(within(group).getAllByRole('radio')).toHaveLength(1);
    release();
    expect(await within(group).findByRole('radio', { name: /Avatar 2 \(Hevalo\+, locked\)/ })).toBeInTheDocument();
  });

  it('removes the uploaded photo when selecting a default avatar (so the change takes effect)', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', editFetch(calls, { ...meUser, profilePhotoUrl: 'https://cdn.test/p.webp' }));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    const tile = await screen.findByRole('radio', { name: 'Avatar 1' });
    await userEvent.click(tile);
    expect(await screen.findByText('Profile picture updated.')).toBeInTheDocument();
    // It deletes the uploaded photo first, then sets the avatar.
    expect(calls.some((c) => c.url === 'DELETE /me/profile-picture')).toBe(true);
    expect(calls.find((c) => c.url.includes('/me/cosmetics/avatar'))?.body).toEqual({ key: 'default-01' });
  });

  it('saves a selected country via PATCH /me', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', editFetch(calls));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    const select = await screen.findByLabelText('Country');
    await userEvent.selectOptions(select, 'DE');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText('Profile updated.')).toBeInTheDocument();
    expect(calls.find((c) => c.url === 'PATCH /me')?.body).toMatchObject({ country: 'DE' });
  });

  it('shows a Remove button when a custom photo is set', async () => {
    vi.stubGlobal('fetch', editFetch([], { ...meUser, profilePhotoUrl: 'https://cdn.test/p.webp' }));
    renderApp(<ProfileEdit />, ['/app/profile/edit']);
    expect(await screen.findByRole('button', { name: /^remove$/i })).toBeInTheDocument();
  });

  it('sends an owned tag from the inventory to Tags, on the same page', async () => {
    const base = editFetch([]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/me/inventory')) {
          return jsonResponse(200, { items: [{ sku: 'tag_kurdish', name: 'Kurdish Tag', category: 'tag', quantity: 1, premiumOnly: false, assetUrl: null }] });
        }
        return base(url, init);
      }),
    );
    renderApp(<ProfileEdit />, ['/app/profile/edit']);

    await userEvent.click(await screen.findByRole('tab', { name: /Tags/ }));
    const tile = screen.getByText('Kurdish Tag').closest('figure')!;
    const link = within(tile).getByRole('link', { name: 'Manage tags' });
    expect(link).toHaveAttribute('href', '#tags');
    // The place it goes to is on this page: the Tags card.
    const target = document.getElementById('tags');
    expect(target).not.toBeNull();
    expect(within(target!).getByRole('heading', { name: 'Tags' })).toBeInTheDocument();
  });

  it('reads your own profile once, for the frame worn and the sections shown alike, even when you own a frame', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const base = editFetch(calls);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/me/inventory')) {
          return jsonResponse(200, { items: [{ sku: 'frame_rank_gir', name: 'Gir frame', category: 'frame', quantity: 1, premiumOnly: false, assetUrl: null }] });
        }
        return base(url, init);
      }),
    );
    renderApp(<ProfileEdit />, ['/app/profile/edit']);
    expect(await screen.findByRole('checkbox', { name: /^Posts/ })).toBeChecked();
    await userEvent.click(await screen.findByRole('tab', { name: /Frames/ }));
    expect(calls.filter((c) => c.url === 'GET /users/1')).toHaveLength(1);
  });
});
