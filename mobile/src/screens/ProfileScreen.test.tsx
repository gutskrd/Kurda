// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-image-picker', () => ({ launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })) }));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
// The upload reads files off the phone, which is not under test here.
vi.mock('../profile/photoUpload', () => ({ uploadProfilePhoto: vi.fn() }));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import * as ImagePicker from 'expo-image-picker';
import { uploadProfilePhoto, type UploadResult } from '../profile/photoUpload';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { navigation } from '../play/testing/navigation';
import { UnreadProvider } from '../messages/unread';
import { ProfileScreen } from './ProfileScreen';
import { atHandle } from '../profile/handle';
import { en } from '../i18n/catalogues/en';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  navigation.navigate.mockReset();
  // What the phone kept of the profile the test before showed.
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const KEPT = 'hevalo_profile_last_v1';

function open({ league = null as { tier: string } | null, bio = 'Fêrî Kurmancî dibim.' as string | null, me = {} as Record<string, unknown>, followers = 0 } = {}) {
  testAuth.client = fakeClient({
    'GET /me/followers/new': ok({ people: [], total: followers }),
    'GET /me': ok({
      user: {
        id: 'me',
        username: 'rojda',
        displayName: 'Rojda',
        bio,
        xp: 1340,
        level: { level: 5, xp: 1340, currentLevelXp: 1200, nextLevelXp: 1500, progress: 0.47 },
        streak: { current: 6, longest: 14, freezes: 1, lastActiveOn: null, daysLearned: 31 },
        profilePhotoUrl: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        profileVisibility: 'members',
        ...me,
      },
    }),
    'PATCH /me': ok({ user: {} }),
    'GET /me/wallet': ok({ balances: { zer: 1240 } }),
    'GET /me/inventory': ok({ items: [] }),
    // The badges come from the public profile; `/me` does not send them.
    'GET /users/me': ok({
      counts: { posts: 23, followers: 1340, following: 58 },
      ranks: [],
      league,
      badges: [{ key: 'agir', family: 'habit', tier: 1, tierKey: 'sifir' }],
      earnedBadges: ['ders', 'agir', 'roj', 'dubare'].map((key) => ({ key, family: 'learning', tier: 1, tierKey: 'sifir', earnedAt: null, rarity: null })),
      frameSku: null,
      achievements: 4,
    }),
    'GET /users/me/activity': ok({ items: [] }),
  });
  renderWithProviders(
    <UnreadProvider>
      <ProfileScreen />
    </UnreadProvider>,
  );
}

describe('your profile', () => {
  it('keeps "Kurdish and you" on show after it is chosen', async () => {
    open({ me: { kurdishSign: null } });
    fireEvent.click(await screen.findByRole('button', { name: en['profile.about'] }));
    fireEvent.click(await screen.findByRole('button', { name: en['kurdishYou.title'] }));
    fireEvent.click(await screen.findByTestId('sign-voice'));
    expect(await screen.findByRole('button', { name: `${en['kurdishYou.title']}, ${en['kurdishYou.voice']}` })).toBeTruthy();
  });

  it('shows the face with the name, the handle, the bio and three figures', async () => {
    open();
    expect(await screen.findByText('23')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeTruthy();
    expect(screen.getByText('Rojda')).toBeTruthy();
    expect(screen.getByText(atHandle('rojda'))).toBeTruthy();
    expect(screen.getByText('Fêrî Kurmancî dibim.')).toBeTruthy();
    // No level: XP is in the numbers only you see.
    expect(screen.queryByRole('progressbar')).toBeNull();
    // Posts, followers and following, in one row; badges are in the row beside the handle.
    const row = screen.getByTestId('profile-facts');
    expect(row.textContent).toMatch(/23Posts1\.3KFollowers58Following$/);
    // shortened beside the face, and said whole to a screen reader
    expect(screen.getByRole('button', { name: '1,340 Followers' })).toBeTruthy();
    expect(row.textContent).not.toMatch(/Badges/);
    expect(await screen.findByRole('button', { name: 'Your collection, Badges: 4' })).toBeTruthy();
    // No Zêr line left on its own under the figures: it is in the card only you see.
    expect(screen.queryByText('1,240 Zêr')).toBeNull();
  });

  it('offers to write a bio where there is none', async () => {
    open({ bio: null });
    fireEvent.click(await screen.findByRole('link', { name: 'Add a few words about yourself' }));
    expect(navigation.navigate).toHaveBeenCalledWith('EditProfile');
  });

  // Who can open it is set from Edit profile, and who gave what you wear is told in your collection, not here.
  it('says neither who can see it nor who gave what you wear', async () => {
    const gifter = { id: 'u9', username: 'zana' };
    open({
      me: {
        icon: { sku: 'icon-star', assetKey: 'icons/star.png', url: '/cosmetics/icons/star.png', giftedBy: gifter },
        background: { sku: 'bg-sky', assetKey: 'backgrounds/sky.webp', type: 'image', url: '/cosmetics/backgrounds/sky.webp', giftedBy: gifter },
      },
    });
    expect(await screen.findByText('23')).toBeTruthy();
    expect(screen.queryByText(/Hevalo learners/)).toBeNull();
    expect(screen.queryByText(/zana/)).toBeNull();
  });

  it('keeps the numbers only you see behind a row that says so, Zêr leading to the shop', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Your progress, Only you can see this' }));
    expect(await screen.findByLabelText('14 Longest streak')).toBeTruthy();
    expect(screen.getByLabelText('31 Days learned')).toBeTruthy();
    expect(screen.getByLabelText('1 Streak freezes')).toBeTruthy();
    expect(screen.getByText(/Every 5 lessons or practice sessions you finish earn a streak freeze/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '1,240 Zêr' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Shop');
    // Your XP opens where it stands among everyone's, all time.
    fireEvent.click(screen.getByRole('button', { name: '1,340 XP' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Rankings', { span: 'all' });
  });

  it('opens your people from their numbers, your collection from the badge row, and what else there is about you from the three dots', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: '1,340 Followers' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('People', { userId: 'me', name: expect.any(String), list: 'followers' });
    fireEvent.click(screen.getByRole('button', { name: '58 Following' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('People', { userId: 'me', name: expect.any(String), list: 'following' });
    fireEvent.click(await screen.findByRole('button', { name: 'Your collection, Badges: 4' }));
    expect(await screen.findByRole('button', { name: 'Customise your badges' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    expect(screen.queryByTestId('about-joined')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['profile.about'] }));
    expect((await screen.findByTestId('about-joined')).textContent).toBe('Joined 2026');
    expect(screen.getByTestId('about-streak').textContent).toBe('Streak · 6 days');
  });

  it('keeps editing and sharing side by side under your words, the figures beside your face', async () => {
    open();
    const edit = await screen.findByRole('button', { name: 'Edit profile' });
    const share = screen.getByRole('button', { name: 'Share profile' });
    // One row, in this order.
    expect(edit.parentElement).toBe(share.parentElement);
    expect(edit.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The figures stand beside the face, above the name and the actions.
    const followers = await screen.findByRole('button', { name: /Followers$/ });
    expect(followers.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(edit);
    expect(navigation.navigate).toHaveBeenCalledWith('EditProfile');
  });

  it('offers an adult their friend code beside Share', async () => {
    const signedIn = testAuth.user;
    testAuth.user = { ...signedIn, knownAdult: true };
    try {
      open();
      const code = await screen.findByRole('button', { name: 'Your friend code' });
      const share = screen.getByRole('button', { name: 'Share profile' });
      expect(code.parentElement).toBe(share.parentElement);
      expect(share.compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      fireEvent.click(code);
      expect(navigation.navigate).toHaveBeenCalledWith('FriendCode');
    } finally {
      testAuth.user = signedIn;
    }
  });

  it('offers no friend code to a minor or an account of unknown age, whom nobody adds by one', async () => {
    const signedIn = testAuth.user;
    for (const knownAdult of [false, undefined]) {
      testAuth.user = { ...signedIn, knownAdult };
      try {
        open();
        await screen.findByRole('button', { name: 'Share profile' });
        expect(screen.queryByRole('button', { name: 'Your friend code' })).toBeNull();
      } finally {
        cleanup();
        testAuth.user = signedIn;
      }
    }
  });

  it('keeps each label on one line, moving a button to a second row rather than wrapping a label inside it', async () => {
    open();
    const edit = await screen.findByTestId('profile-edit');
    const share = screen.getByTestId('profile-share');
    expect(getComputedStyle(edit.parentElement!).flexWrap).toBe('wrap');
    for (const button of [edit, share]) {
      expect(button.querySelector('svg')).toBeNull();
      expect(getComputedStyle(button.querySelector('div') ?? button).whiteSpace).toBe('nowrap');
    }
    expect([edit.textContent, share.textContent]).toEqual(['Edit', 'Share']);
    expect([edit, share].map((button) => button.getAttribute('aria-label'))).toEqual(['Edit profile', 'Share profile']);
  });

  it('shows no made-up badge count when the public profile does not answer', async () => {
    // No route for `/users/me`, so it fails like a server error.
    testAuth.client = fakeClient({
      'GET /me': ok({ user: { id: 'me', username: 'rojda', displayName: null, bio: null, xp: 0, streak: { current: 0, longest: 0, freezes: 0, lastActiveOn: null, daysLearned: 0 }, profilePhotoUrl: null } }),
      'GET /me/wallet': ok({ balances: { zer: 0 } }),
      'GET /me/inventory': ok({ items: [] }),
    });
    renderWithProviders(
      <UnreadProvider>
        <ProfileScreen />
      </UnreadProvider>,
    );
    expect(await screen.findByRole('button', { name: en['profile.about'] })).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('profile-badge-row')).toBeNull());
    expect(screen.queryByText(/Badges/)).toBeNull();
  });

  it('opens on how it last stood, without a connection too, and is read again by itself once there is one', async () => {
    open({ me: { email: 'rojda@example.com', kurdishSign: 'kurdish' } });
    await screen.findByText('23');
    await waitFor(() => expect(localStorage.getItem(KEPT)).toContain('Fêrî Kurmancî dibim.'));
    // Only what the page draws is kept.
    expect(localStorage.getItem(KEPT)).not.toMatch(/example\.com|kurdishSign/);
    cleanup();
    goOffline();
    const lost = fail({ status: 0, kind: 'network' });
    let me: ReturnType<typeof ok> = lost;
    testAuth.client = fakeClient({ 'GET /me': () => me, 'GET /me/wallet': lost, 'GET /me/inventory': lost, 'GET /users/me': lost, 'GET /users/me/activity': lost });
    renderWithProviders(
      <UnreadProvider>
        <ProfileScreen />
      </UnreadProvider>,
    );
    expect(await screen.findByText('Fêrî Kurmancî dibim.')).toBeTruthy();
    expect(screen.getByText('23')).toBeTruthy();
    expect(screen.getByTestId('profile-badge-row')).toBeTruthy();
    await act(async () => undefined);
    me = ok({ user: { id: 'me', username: 'rojda', displayName: 'Rojda', bio: 'Ez vegeriyam.', xp: 0, streak: { current: 0, longest: 0, freezes: 0, lastActiveOn: null, daysLearned: 0 }, profilePhotoUrl: null } });
    act(() => goOnline());
    expect(await screen.findByText('Ez vegeriyam.', undefined, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText('23')).toBeTruthy();
  });

  // The menu holds Friends, where new followers stand first.
  it('puts a dot on the menu while somebody new follows you', async () => {
    open({ followers: 2 });
    const menu = await screen.findByRole('button', { name: 'Menu, something new' });
    expect(menu).toBeTruthy();
  });

  it('leaves the banner in the page’s own colour while you wear no background', async () => {
    open();
    expect(await screen.findByTestId('profile-facts')).toBeTruthy();
    expect(screen.queryByTestId('profile-horizon')).toBeNull();
  });
});

describe('your photo being checked', () => {
  const pick = () =>
    vi.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///new.jpg', mimeType: 'image/jpeg', width: 512, height: 512 }],
    } as never);

  it('shows the new photo small while it waits, keeping the old one on your face', async () => {
    open({ me: { profilePhotoUrl: 'https://cdn.test/old.webp', profilePhotoPending: { url: 'https://media.test/private/new.webp' } } });
    expect(await screen.findByText('Your new photo is being checked. Others see your old one until then.')).toBeTruthy();
    expect(screen.getAllByRole('img', { name: 'Being checked' }).length).toBeGreaterThan(0);
  });

  it('says so as soon as a new photo is held', async () => {
    open();
    await screen.findByText('23');
    pick();
    vi.mocked(uploadProfilePhoto).mockResolvedValueOnce({ ok: true, url: null, review: 'held', pending: { url: 'https://media.test/private/new.webp' } });
    vi.mocked(testAuth.refreshUser).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Change profile photo' }));
    expect(await screen.findByText('Your new photo is being checked. Others see your old one until then.')).toBeTruthy();
    expect(testAuth.refreshUser).not.toHaveBeenCalled();
  });

  it('wears the new photo while it is on its way, and the one before again when it is refused', async () => {
    open({ me: { profilePhotoUrl: 'https://cdn.test/old.webp' } });
    await screen.findByText('23');
    pick();
    let answer: (result: UploadResult) => void = () => undefined;
    vi.mocked(uploadProfilePhoto).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const face = screen.getByRole('button', { name: 'Change profile photo' });
    fireEvent.click(face);
    await waitFor(() => expect(face.innerHTML).toContain('file:///new.jpg'));
    expect(within(face).getByTestId('photo-sending')).toBeTruthy();
    await act(async () => answer({ ok: false, error: 'x' }));
    expect(face.innerHTML).toContain('https://cdn.test/old.webp');
    expect(within(face).queryByTestId('photo-sending')).toBeNull();
  });

  it('says why a photo was refused, with the way to ask a person', async () => {
    open();
    await screen.findByText('23');
    pick();
    vi.mocked(uploadProfilePhoto).mockResolvedValueOnce({
      ok: false,
      error: 'x',
      rejection: { code: 'PHOTO_REJECTED', message: 'rejected', reason: 'hate', reviewId: 'rv9' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change profile photo' }));
    expect(await screen.findByText('This picture looks like it shows hateful symbols or words, which aren’t allowed on Hevalo.')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask a person to check' })).toBeTruthy());
  });
});
