// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { navigation } from '../play/testing/navigation';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SettingsPageScreen } from './SettingsPageScreen';
import { titleRoom, valueBeside } from './list';
import { DARK, LIGHT } from '../theme/palette';
import { autoplayOn, loadAutoplayPref, resetAutoplayPref } from '../feedback/autoplayPref';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED, type CheckoutState } from '../checkout/checkout';
import { en } from '../i18n/catalogues/en';
import { atHandle } from '../profile/handle';
import { watchNotices } from '../testing/notices';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-image-picker', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

const ME = (user: Record<string, unknown> = {}) =>
  ok({ user: { username: 'rojda', profileVisibility: 'members', minor: false, leaguesEnabled: true, ...user } });

afterEach(() => {
  cleanup();
  navigation.navigate.mockClear();
  vi.restoreAllMocks();
});

describe('Settings', () => {
  it('is a short home: two quick tiles, then every kind of setting saying what is inside it, then signing out', () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    expect(screen.getByRole('switch', { name: 'Sounds, On' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Appearance, / })).toBeTruthy();
    const categories = [
      'Account',
      'Parental controls',
      'Content and display',
      'Privacy and social',
      'Sounds and vibration',
      'Notifications',
      'Safety',
      'Storage and data',
      'Help and feedback',
      'About',
    ];
    const listed = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(listed.filter((name) => categories.includes(name ?? ''))).toEqual(categories);
    expect(listed.at(-1)).toBe('Sign out');
    // What is inside, said under each, as the website says it.
    expect(screen.getByText('Username, password, devices')).toBeTruthy();
    expect(screen.getByText('Free up space, download your data')).toBeTruthy();
    expect(screen.getByText('Daily limit, bedtime, safety')).toBeTruthy();
  });

  it('turns the sounds off and on from their tile, and moves the appearance on a step at each tap', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    localStorage.clear();
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    const sounds = screen.getByTestId('quick-sounds');
    await act(async () => {
      fireEvent.click(sounds);
    });
    expect(sounds.getAttribute('aria-checked')).toBe('false');
    expect(sounds.getAttribute('aria-label')).toBe('Sounds, Off');
    await act(async () => {
      fireEvent.click(sounds);
    });
    expect(sounds.getAttribute('aria-label')).toBe('Sounds, On');
    const appearance = screen.getByTestId('quick-appearance');
    const seen = [appearance.getAttribute('aria-label')];
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        fireEvent.click(appearance);
      });
      seen.push(appearance.getAttribute('aria-label'));
    }
    // Automatic, then light, then dark, and round again to where it began.
    expect(seen[0]).toBe(seen[3]);
    expect(new Set(seen.slice(0, 3))).toEqual(new Set(['Appearance, Automatic', 'Appearance, Light', 'Appearance, Dark']));
  });

  it('marks, and says in words, only what needs doing: a limited account', async () => {
    testAuth.client = fakeClient({
      'GET /me': ME(),
      'GET /me/standing': ok({ status: 'limited', active: [], past: [], unacknowledgedWarnings: [], reportAppeals: [], restrictions: {} }),
    });
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    expect(await screen.findByText('Some things are limited for now.')).toBeTruthy();
    cleanup();
    renderWithProviders(<SettingsPageScreen page="safety" onExit={() => undefined} />);
    expect(await screen.findByText('Some things are limited for now.')).toBeTruthy();
    // An account in good standing is just a row.
    cleanup();
    testAuth.client = fakeClient({
      'GET /me': ME(),
      'GET /me/standing': ok({ status: 'good', active: [], past: [], unacknowledgedWarnings: [], reportAppeals: [], restrictions: {} }),
    });
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    expect(await screen.findByText('Your reports, account standing')).toBeTruthy();
    expect(screen.queryByText(/limited/)).toBeNull();
  });

  it('opens each kind of setting on a page of its own', () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Privacy and social' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'privacy' });
    fireEvent.click(screen.getByRole('button', { name: 'Sounds and vibration' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'sounds' });
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Notifications');
    fireEvent.click(screen.getByRole('button', { name: 'Parental controls' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'parental' });
    fireEvent.click(screen.getByRole('button', { name: 'Storage and data' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'storage' });
  });

  it('shows each page’s values on its rows', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    renderWithProviders(<SettingsPageScreen page="account" onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: `Username, ${atHandle('rojda')}` })).toBeTruthy();
    cleanup();
    renderWithProviders(<SettingsPageScreen page="privacy" onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Profile visibility, Hevalo learners' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Weekly leagues, On' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Blocked people' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('BlockedUsers');
    cleanup();
    renderWithProviders(<SettingsPageScreen page="display" onExit={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Language, English' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Keyboard and accents, / })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Today on Home, On' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'homeToday' });
    fireEvent.click(screen.getByRole('button', { name: 'On your home screen' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'homeScreen' });
  });

  it('shows Hevalo’s window and the steps that put it on this phone’s home screen', () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    renderWithProviders(<SettingsPageScreen page="homeScreen" onExit={() => undefined} />);
    expect(screen.getByText('Hevalo’s window')).toBeTruthy();
    expect(screen.getByText(/without opening the app/)).toBeTruthy();
    expect(screen.getByText('Find Hevalo, choose a size and tap Add Widget.')).toBeTruthy();
    expect(screen.getByText(/Lock Screen/)).toBeTruthy();
    expect(screen.queryByText('Android')).toBeNull();
  });

  it('finds any single setting from the search in its header, naming the page it is on, and says so when nothing matches', () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    // The field opens from the header, focused; the list gives way to what it finds.
    fireEvent.click(screen.getByRole('button', { name: 'Search settings' }));
    const search = screen.getByLabelText('Search settings');
    expect(screen.queryByTestId('quick-sounds')).toBeNull();
    // The accents are on the keyboard page; "e" for "ê" is the same letter to a search.
    fireEvent.change(search, { target: { value: 'ACCÉNTS' } });
    const keyboard = screen.getByTestId('found-keyboard');
    expect(keyboard.getAttribute('aria-label')).toBe('Keyboard and accents');
    expect(keyboard.textContent).toContain('Content and display');
    expect(screen.queryByTestId('found-language')).toBeNull();
    fireEvent.click(keyboard);
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'keyboard' });

    // A switch is found too, and opens the page it is on rather than flipping.
    fireEvent.change(search, { target: { value: 'vibration' } });
    fireEvent.click(screen.getByTestId('found-vibration'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'sounds' });

    fireEvent.change(search, { target: { value: 'free up' } });
    expect(screen.getByTestId('found-cache').textContent).toContain('Storage and data');

    fireEvent.change(search, { target: { value: 'zzzz' } });
    expect(screen.getByText('No settings match “zzzz”')).toBeTruthy();

    // The ✕ closes it, and the list is back.
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByTestId('quick-sounds')).toBeTruthy();
  });

  /* A row's name keeps room for its longest word: the value ends in an ellipsis before the name breaks inside a word. */
  it('keeps a row’s longest word whole beside its value, and leaves the value some of the row', () => {
    // As wide as they are drawn at 17 points: "Gebruikersnaam" 132, "Sichtbarkeit" 99. Kept whole, even on a 320-point phone.
    expect(titleRoom('Gebruikersnaam', 1, 288)).toBeGreaterThanOrEqual(132);
    expect(titleRoom('Sichtbarkeit des Profils', 1, 288)).toBeGreaterThanOrEqual(99);
    // A short name asks for little, so the value keeps what it had.
    expect(titleRoom('Theme', 1, 288)).toBeLessThan(60);
    // Larger text needs more room, and the name never takes more than three fifths of the row.
    expect(titleRoom('Benutzername', 1.3, 288)).toBeGreaterThan(titleRoom('Benutzername', 1, 288));
    expect(titleRoom('Benachrichtigungseinstellungen', 1.6, 288)).toBe(172);
  });

  it('puts a value under its name, whole, when it cannot fit beside it on a small phone', () => {
    expect(valueBeside('Theme', 'System', 1, 304)).toBe(true);
    // The Soranî lesson language and profile visibility were cut short at 360 points; now they go under the name.
    expect(valueBeside('زمانی ڕوونکردنەوەی وانەکان', 'کوردی (سۆرانی)', 1, 304)).toBe(false);
    expect(valueBeside('بینراوی پرۆفایل', 'فێرخوازانی Hevalo', 1, 304)).toBe(false);
    // Larger text gives up the side sooner.
    expect(valueBeside('Language', 'Nederlands', 1.6, 304)).toBe(false);
  });

  it('keeps signing out everywhere and deleting the account apart, at the end of Account, and asks before deleting', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    renderWithProviders(<SettingsPageScreen page="account" onExit={() => undefined} />);
    const buttons = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(buttons.slice(-2)).toEqual(['Sign out everywhere', 'Delete account']);
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const sheet = await screen.findByTestId('delete-account-sheet');
    expect(within(sheet).getByText('Delete account?')).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Hold to delete my account' })).toBeTruthy();
  });
});

describe('Settings pages', () => {
  /** The account page with a checkout of the given standing. */
  const withCheckout = (state: Partial<CheckoutState>) => {
    const none = () => undefined;
    const api: CheckoutApi = {
      state: { ...CLOSED, membership: { member: false, until: null, via: null, subscription: null }, ...state },
      buy: none,
      restore: none,
      manage: none,
      redeemCode: none,
      retry: none,
      wake: none,
      dismiss: none,
      refreshMembership: none,
      giftsTold: none,
    };
    renderWithProviders(
      <CheckoutContextProvider value={api}>
        <SettingsPageScreen page="account" onExit={() => undefined} />
      </CheckoutContextProvider>,
    );
  };

  it('keeps Hevalo+ for a member even while buying is off, and the purchase history for anyone with a checkout', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    withCheckout({ availability: 'open' });
    expect(await screen.findByTestId('settings-plus')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Purchase history' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'purchases' });
    cleanup();

    const subscription = { plan: 'yearly', productId: 'app.hevalo.plus.yearly', platform: 'apple', state: 'active', autoRenews: true, expiresAt: '2027-03-04T12:00:00.000Z' } as const;
    withCheckout({ availability: 'off', membership: { member: true, until: '2027-03-04T12:00:00.000Z', via: 'store', subscription } });
    expect((await screen.findByTestId('settings-plus')).textContent).toContain('Manage subscription');
    cleanup();

    withCheckout({ availability: 'off' });
    await screen.findByRole('button', { name: 'Purchase history' });
    expect(screen.queryByTestId('settings-plus')).toBeNull();
  });

  it('lists nothing bought for anyone without a checkout of their own', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME() });
    renderWithProviders(<SettingsPageScreen page="account" onExit={() => undefined} />);
    await screen.findByRole('button', { name: `Username, ${atHandle('rojda')}` });
    expect(screen.queryByTestId('settings-plus')).toBeNull();
    expect(screen.queryByTestId('settings-purchases')).toBeNull();
  });

  it('shows the birth month on record, given once, and whom to write to if it is wrong', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME({ birthYear: 2001, birthMonth: 3 }) });
    renderWithProviders(<SettingsPageScreen page="account" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Month and year of birth, March 2001' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'birthMonth' });
    cleanup();

    renderWithProviders(<SettingsPageScreen page="birthMonth" onExit={() => undefined} />);
    expect((await screen.findByTestId('birth-month')).textContent).toBe('March 2001');
    expect(screen.getByText(/write to support@hevalo\.app\.$/)).toBeTruthy();
    expect(screen.queryByTestId('birth-month-add')).toBeNull();
  });

  it('with no birth month on record, says so and opens the one-time question', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME({ birthYear: null, birthMonth: null }) });
    renderWithProviders(<SettingsPageScreen page="account" onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Month and year of birth, Not added' })).toBeTruthy();
    cleanup();

    vi.mocked(testAuth.refreshUser).mockClear();
    renderWithProviders(<SettingsPageScreen page="birthMonth" onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('birth-month-add'));
    // The account read again says one is missing, so the app puts the question in front of everything.
    expect(testAuth.refreshUser).toHaveBeenCalledTimes(1);
  });

  it('shows what each visibility means before it is chosen, and saves the choice at once', async () => {
    const client = fakeClient({ 'GET /me': ME(), 'PUT /me/privacy': ok({}) });
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="visibility" onExit={() => undefined} />);
    const group = await screen.findByRole('radiogroup', { name: 'Profile visibility' });
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Hevalo learners' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByText('Anyone at all, signed in or not, including search engines.')).toBeTruthy();
    expect(screen.getByText(en['settings.visibility.friendsHint'])).toBeTruthy();

    await act(async () => {
      fireEvent.click(within(group).getByRole('radio', { name: 'Friends only' }));
    });
    expect(client.calls.find((c) => c.method === 'PUT')).toEqual({ method: 'PUT', path: '/me/privacy', body: { visibility: 'friends' } });
    expect(within(group).getByRole('radio', { name: 'Friends only' }).getAttribute('aria-checked')).toBe('true');
  });

  it('moves the visibility before the server answers, ends rapid choices on the last, and puts it back when refused', async () => {
    const answers: ((r: unknown) => void)[] = [];
    const said = watchNotices();
    const client = fakeClient({ 'GET /me': ME(), 'PUT /me/privacy': () => new Promise((resolve) => answers.push(resolve)) } as never);
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="visibility" onExit={() => undefined} />);
    const group = await screen.findByRole('radiogroup', { name: 'Profile visibility' });
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Hevalo learners' }).getAttribute('aria-checked')).toBe('true'));
    const chosen = (name: string) => within(group).getByRole('radio', { name }).getAttribute('aria-checked');
    fireEvent.click(within(group).getByRole('radio', { name: 'Friends only' }));
    fireEvent.click(within(group).getByRole('radio', { name: 'Anyone on the web' }));
    expect(chosen('Anyone on the web')).toBe('true');
    const sent = () => client.calls.filter((c) => c.method === 'PUT').map((c) => c.body);
    expect(sent()).toEqual([{ visibility: 'friends' }]);
    await act(async () => answers[0]!(ok({})));
    expect(sent()).toEqual([{ visibility: 'friends' }, { visibility: 'everyone' }]);
    // The last choice is refused: back to what the server holds, which is the first.
    await act(async () => answers[1]!({ ok: false, error: { kind: 'server', status: 500, message: 'no' } }));
    expect(chosen('Friends only')).toBe('true');
    expect(said).toHaveBeenCalledTimes(1);
  });

  it('does not offer the open web to someone under 18, and says why', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME({ minor: true }) });
    renderWithProviders(<SettingsPageScreen page="visibility" onExit={() => undefined} />);
    expect(await screen.findByText('Under 18, your profile can’t be open to everyone on the web.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Anyone on the web' }).getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps a profile below 16 to friends, and asks once more at 16 or 17 before showing it to all learners', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME({ minor: true, restrictedMode: true, profileVisibility: 'friends' }) });
    renderWithProviders(<SettingsPageScreen page="visibility" onExit={() => undefined} />);
    expect(await screen.findByText('Under 16, your profile is shown to your friends only.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Hevalo learners' }).getAttribute('aria-disabled')).toBe('true');
    cleanup();

    const client = fakeClient({ 'GET /me': ME({ minor: true, profileVisibility: 'friends' }), 'PUT /me/privacy': ok({}) });
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="visibility" onExit={() => undefined} />);
    const group = await screen.findByRole('radiogroup', { name: 'Profile visibility' });
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Friends only' }).getAttribute('aria-checked')).toBe('true'));
    fireEvent.click(within(group).getByRole('radio', { name: 'Hevalo learners' }));
    const sheet = await screen.findByTestId('visibility-members-sheet');
    expect(within(sheet).getByText('Show your profile to all Hevalo learners?')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'PUT')).toBe(false);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Keep it as it is' }));
    expect(client.calls.some((c) => c.method === 'PUT')).toBe(false);
    expect(within(group).getByRole('radio', { name: 'Friends only' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(within(group).getByRole('radio', { name: 'Hevalo learners' }));
    await act(async () => {
      fireEvent.click(within(await screen.findByTestId('visibility-members-sheet')).getByRole('button', { name: 'Show it to learners' }));
    });
    expect(client.calls.find((c) => c.method === 'PUT')).toEqual({ method: 'PUT', path: '/me/privacy', body: { visibility: 'members' } });
  });

  it('lets you say who can mention you, and for someone under 18 friends at most', async () => {
    const client = fakeClient({ 'GET /me': ME({ mentionRule: 'everyone' }), 'PUT /me/privacy': ok({}) });
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="mentions" onExit={() => undefined} />);
    const group = await screen.findByRole('radiogroup', { name: en['settings.mentions.title'] });
    const chosen = (name: string) => within(group).getByRole('radio', { name }).getAttribute('aria-checked');
    await waitFor(() => expect(chosen('Everyone')).toBe('true'));
    await act(async () => {
      fireEvent.click(within(group).getByRole('radio', { name: 'Nobody' }));
    });
    expect(chosen('Nobody')).toBe('true');
    expect(client.calls.find((c) => c.method === 'PUT')).toEqual({ method: 'PUT', path: '/me/privacy', body: { mentions: 'nobody' } });
    cleanup();

    testAuth.client = fakeClient({ 'GET /me': ME({ minor: true, mentionRule: 'friends' }) });
    renderWithProviders(<SettingsPageScreen page="mentions" onExit={() => undefined} />);
    expect(await screen.findByText(en['settings.mentions.minorHint'])).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Everyone' }).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Nobody' }).getAttribute('aria-disabled')).not.toBe('true');
  });

  it('makes the account private in one tap, and asks before it is opened, when whoever waits is let in', async () => {
    const client = fakeClient({ 'GET /me': ME({ privateAccount: false }), 'PUT /me/privacy': ok({}) });
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="privacy" onExit={() => undefined} />);
    const toggle = await screen.findByRole('switch', { name: new RegExp(`^${en['settings.private.title']}`) });
    await waitFor(() => expect(toggle.getAttribute('aria-disabled')).not.toBe('true'));
    fireEvent.click(toggle);
    await waitFor(() => expect(client.calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([{ privateAccount: true }]));
    expect(await screen.findByText(en['settings.private.stay'])).toBeTruthy();
    // The people a wider profile is for are the ones let in.
    expect(screen.getByRole('button', { name: 'Profile visibility, Followers' })).toBeTruthy();
    const ask = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    fireEvent.click(toggle);
    expect(ask.mock.calls[0]?.slice(0, 2)).toEqual([en['settings.private.openAsk'], en['settings.private.openBody']]);
    expect(client.calls.filter((c) => c.method === 'PUT')).toHaveLength(1);
    await act(async () => ask.mock.calls[0]![2]!.at(-1)!.onPress!());
    await waitFor(() => expect(client.calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([{ privateAccount: true }, { privateAccount: false }]));
  });

  it('is private under 18 whatever is stored, and says why the switch does not move', async () => {
    testAuth.client = fakeClient({ 'GET /me': ME({ privateAccount: true, minor: true }) });
    renderWithProviders(<SettingsPageScreen page="privacy" onExit={() => undefined} />);
    expect(await screen.findByText(en['settings.private.minor'])).toBeTruthy();
    const toggle = screen.getByRole('switch', { name: new RegExp(`^${en['settings.private.title']}`) });
    expect([toggle.getAttribute('aria-checked'), toggle.getAttribute('aria-disabled')]).toEqual(['true', 'true']);
  });

  it('takes you out of the weekly leagues in one tap, and says what a league is', async () => {
    const client = fakeClient({ 'GET /me': ME(), 'PATCH /me': ok({}) });
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="leagues" onExit={() => undefined} />);
    expect(screen.getByText(/A league ranks you each week/)).toBeTruthy();
    const toggle = await screen.findByRole('switch', { name: 'Take part in weekly leagues' });
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(client.calls.find((c) => c.method === 'PATCH')).toEqual({ method: 'PATCH', path: '/me', body: { leaguesEnabled: false } });
  });

  it('takes the day’s row off Home in one tap, and says the fire stays', async () => {
    const client = fakeClient({ 'GET /me': ME({ homeToday: true }), 'PATCH /me': ok({}) });
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="homeToday" onExit={() => undefined} />);
    expect(screen.getByText(/only the fire at the top of Home stays/)).toBeTruthy();
    const toggle = await screen.findByRole('switch', { name: 'Show on Home' });
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(client.calls.find((c) => c.method === 'PATCH')).toEqual({ method: 'PATCH', path: '/me', body: { homeToday: false } });
    expect(testAuth.refreshUser).toHaveBeenCalled();
  });

  it('says so, and offers to try again, when the account cannot be read, rather than a switch greyed out for ever', async () => {
    let answers = 0;
    const client = fakeClient({
      'GET /me': () => {
        answers += 1;
        return answers === 1 ? { ok: false, error: { kind: 'network', message: 'offline', status: 0 } } : ME();
      },
    });
    testAuth.client = client;
    renderWithProviders(<SettingsPageScreen page="leagues" onExit={() => undefined} />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByRole('switch', { name: 'Take part in weekly leagues' }).getAttribute('aria-disabled')).toBe('true');
    await act(async () => {
      fireEvent.click(retry);
    });
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Take part in weekly leagues' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  // The lesson's Kurdish says itself after each answer unless this is off; it is kept on this phone.
  it('lets the pronunciations after each answer be turned off, and keeps that on the phone', async () => {
    testAuth.client = fakeClient();
    resetAutoplayPref();
    localStorage.clear();
    renderWithProviders(<SettingsPageScreen page="sounds" onExit={() => undefined} />);
    await act(() => loadAutoplayPref());
    const toggle = screen.getByRole('switch', { name: 'Play pronunciations automatically' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(autoplayOn()).toBe(false);
    await waitFor(() => expect(localStorage.getItem('hevalo_autoplay_audio')).toBe('off'));
    resetAutoplayPref();
  });

  it('lets the videos of a day wait for a tap, for whoever they play by themselves for', async () => {
    const known = testAuth.user!.knownAdult;
    testAuth.user!.knownAdult = false;
    renderWithProviders(<SettingsPageScreen page="sounds" onExit={() => undefined} />);
    expect(screen.queryByRole('switch', { name: /^Play videos/ })).toBeNull();
    cleanup();
    testAuth.user!.knownAdult = true;
    renderWithProviders(<SettingsPageScreen page="sounds" onExit={() => undefined} />);
    const films = screen.getByRole('switch', { name: /^Play videos/ });
    expect(films.getAttribute('aria-checked')).toBe('true');
    await act(async () => {
      fireEvent.click(films);
    });
    expect(films.getAttribute('aria-checked')).toBe('false');
    await act(async () => {
      fireEvent.click(films);
    });
    testAuth.user!.knownAdult = known;
  });

  it('chooses the theme from a list, with the seasonal themes beside it', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<SettingsPageScreen page="theme" onExit={() => undefined} />);
    const group = screen.getByRole('radiogroup', { name: 'Appearance' });
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    fireEvent.click(within(group).getByRole('radio', { name: 'Light' }));
    expect(within(group).getByRole('radio', { name: 'Light' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'Event themes' })).toBeTruthy();
  });

  it('ticks the chosen answer in the ink, never the main button’s violet', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<SettingsPageScreen page="theme" onExit={() => undefined} />);
    const group = screen.getByRole('radiogroup', { name: 'Appearance' });
    fireEvent.click(within(group).getByRole('radio', { name: 'Light' }));
    const tick = within(group).getByRole('radio', { name: 'Light' }).querySelector('svg');
    expect(tick).toBeTruthy();
    const drawn = tick!.outerHTML.toLowerCase();
    expect([LIGHT.primary, DARK.primary].some((ink) => drawn.includes(ink.toLowerCase()))).toBe(true);
    expect([LIGHT.accent, DARK.accent].some((violet) => drawn.includes(violet.toLowerCase()))).toBe(false);
  });
});
