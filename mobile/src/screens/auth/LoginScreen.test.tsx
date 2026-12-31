// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../../auth/guide/testing/navigation'));
const auth = vi.hoisted(() => ({ login: vi.fn(), oauthSignIn: vi.fn() }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => auth }));
// A build without Google client ids, unless a test says otherwise.
const google = vi.hoisted(() => ({ configured: false, signIn: vi.fn() }));
vi.mock('../../auth/google', () => ({
  signInWithGoogle: google.signIn,
  get isGoogleConfigured() {
    return google.configured;
  },
}));
const apple = vi.hoisted(() => ({ available: false, signInAsync: vi.fn() }));
// Apple's sheet is native: the button is a plain one here, and the sheet answers as each test says.
vi.mock('expo-apple-authentication', async () => {
  const { createElement } = await import('react');
  return {
    isAvailableAsync: async () => apple.available,
    signInAsync: apple.signInAsync,
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => createElement('button', { onClick: onPress }, 'Continue with Apple'),
  };
});
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { TRANSLATIONS } from '../../i18n/translations';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { LoginScreen } from './LoginScreen';

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

afterEach(() => {
  cleanup();
  auth.login.mockReset();
  auth.oauthSignIn.mockReset();
  google.configured = false;
  google.signIn.mockReset();
  apple.available = false;
  apple.signInAsync.mockReset();
  localStorage.clear();
});

function renderLogin(params?: { email?: string }) {
  const navigation = { navigate: vi.fn(), goBack: vi.fn(), canGoBack: () => false };
  const props = { navigation, route: { key: 'l', name: 'Login', params } } as unknown as Parameters<typeof LoginScreen>[0];
  renderWithProviders(<LoginScreen {...props} />);
  return navigation;
}

async function turned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('[data-testid^="slide-out"]')).toBeNull());
}

async function press(name: string): Promise<void> {
  await turned();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

async function signIn(email: string) {
  fireEvent.change(screen.getByTestId('email'), { target: { value: email } });
  await press(en['common.continue']);
  fireEvent.change(await screen.findByTestId('password'), { target: { value: 'not-the-one-1' } });
  await press(en['auth.login.submit']);
}

describe('signing in', () => {
  it('asks the address, then the password, and sends them', async () => {
    auth.login.mockResolvedValue(null);
    renderLogin();
    expect(screen.getByText(en['guide.email.question'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.login.email.says']);
    await signIn('rojda@example.com');
    await waitFor(() => expect(auth.login).toHaveBeenCalledWith('rojda@example.com', 'not-the-one-1', undefined));
  });

  it('starts at the password when a screen sent the address along', async () => {
    renderLogin({ email: 'rojda@example.com' });
    expect((screen.getByTestId('email') as HTMLInputElement).value).toBe('rojda@example.com');
    await press(en['common.continue']);
    expect(await screen.findByText(en['guide.password.question'])).toBeTruthy();
  });

  it('takes the address it is gone back to with, from the sign-up or the reset', async () => {
    const navigation = { navigate: vi.fn(), goBack: vi.fn(), canGoBack: () => false };
    const props = (email: string) => ({ navigation, route: { key: 'l', name: 'Login', params: { email } } }) as unknown as Parameters<typeof LoginScreen>[0];
    const view = renderWithProviders(<LoginScreen {...props('rojda@example.com')} />);
    view.rerender(<LoginScreen {...props('azad@example.com')} />);
    await waitFor(() => expect((screen.getByTestId('email') as HTMLInputElement).value).toBe('azad@example.com'));
  });

  it('does not go on from an address that is not one', async () => {
    renderLogin();
    fireEvent.change(screen.getByTestId('email'), { target: { value: 'rojda' } });
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error').textContent).toBe(en['field.invalidEmail']);
    expect(screen.getByText(en['guide.email.question'])).toBeTruthy();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('asks once about an address that is a slip of the finger away, and one tap goes on with the one meant', async () => {
    renderLogin();
    fireEvent.change(screen.getByTestId('email'), { target: { value: 'rojda@gmial.com' } });
    expect(screen.queryByTestId('email-meant')).toBeNull();
    await press(en['common.continue']);
    expect(screen.getByText('Did you mean rojda@gmail.com?')).toBeTruthy();
    // A question, not a mistake.
    expect(screen.queryByTestId('step-error')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Did you mean rojda@gmail.com?' }));
    expect(await screen.findByText(en['guide.password.question'])).toBeTruthy();
    fireEvent.click(screen.getByTestId('step-back'));
    expect(((await screen.findByTestId('email')) as HTMLInputElement).value).toBe('rojda@gmail.com');
  });

  it('keeps such an address as it was typed when it is given a second time', async () => {
    renderLogin();
    fireEvent.change(screen.getByTestId('email'), { target: { value: 'rojda@gmial.com' } });
    await press(en['common.continue']);
    await press(en['common.continue']);
    expect(await screen.findByText(en['guide.password.question'])).toBeTruthy();
  });

  // The server asks for a challenge that is not configured yet, so the screen says to wait and offers a reset.
  it('offers Reset password, carrying the address, when sign-in is held back after failed attempts', async () => {
    const message = 'There have been several failed sign-in attempts. For your safety, wait a few minutes and try again, or reset your password.';
    auth.login.mockResolvedValue({ message, code: 'CAPTCHA_REQUIRED' });
    const navigation = renderLogin();
    await signIn('rojda@example.com');
    const notice = await screen.findByTestId('login-held-back');
    expect(notice.textContent).toContain(message);
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ForgotPassword', { email: 'rojda@example.com' });
  });

  it('does the same for a lock, which says how long', async () => {
    const message = 'There have been several failed sign-in attempts. For your safety, wait about 15 minutes and try again, or reset your password.';
    auth.login.mockResolvedValue({ message, code: 'LOCKED' });
    renderLogin();
    await signIn('rojda@example.com');
    expect((await screen.findByTestId('login-held-back')).textContent).toContain(message);
  });

  it('says a wrong password under the field, with Hevalo’s doubt, and no notice', async () => {
    auth.login.mockResolvedValue({ message: 'That email or password isn’t right.', code: 'INVALID_CREDENTIALS' });
    renderLogin();
    await signIn('rojda@example.com');
    expect((await screen.findByTestId('step-error')).textContent).toBe('That email or password isn’t right.');
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.login.wrong.says']);
    expect(screen.queryByTestId('login-held-back')).toBeNull();
  });

  it('keeps the reset under the password and the sign-up under the address, each carrying what was typed', async () => {
    const navigation = renderLogin();
    fireEvent.click(screen.getByRole('button', { name: `${en['auth.login.noAccount']} ${en['auth.login.createAccount']}` }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Register');
    fireEvent.change(screen.getByTestId('email'), { target: { value: 'rojda@example.com' } });
    await press(en['common.continue']);
    await turned();
    fireEvent.click(await screen.findByRole('button', { name: en['auth.login.forgot'] }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ForgotPassword', { email: 'rojda@example.com' });
  });

  it('offers a child the way in with a parent’s code, where a child on a new phone looks first', () => {
    const navigation = renderLogin();
    fireEvent.click(screen.getByRole('button', { name: en['child.code.entry'] }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ChildCode');
  });

  it('offers the same other ways in as the first page, on one page with the address', async () => {
    google.configured = true;
    apple.available = true;
    localStorage.setItem('kurda_last_way_in_v1', 'google');
    google.signIn.mockResolvedValue({ kind: 'success', idToken: 'google-id-token' });
    auth.oauthSignIn.mockResolvedValue(null);
    renderLogin();
    expect(await screen.findByRole('button', { name: 'Continue with Apple' })).toBeTruthy();
    // The way used last on this phone is marked, once.
    expect(await screen.findByText(en['welcome.lastUsed'])).toBeTruthy();
    // Nobody who came with Apple or Google meets a keyboard over their button.
    expect(document.activeElement).not.toBe(screen.getByTestId('email'));
    await press(en['welcome.google']);
    expect(auth.oauthSignIn).toHaveBeenCalledWith('google', 'google-id-token');
    expect(auth.login).not.toHaveBeenCalled();
    // The password's page has the address to go with, so the other ways are gone.
    await signIn('rojda@example.com');
    expect(screen.queryByTestId('other-ways')).toBeNull();
  });

  it('takes the other ways away once an address is being typed, so that its own button is the next one', async () => {
    apple.available = true;
    renderLogin();
    expect(await screen.findByTestId('other-ways')).toBeTruthy();
    fireEvent.change(screen.getByTestId('email'), { target: { value: 'r' } });
    expect(screen.queryByTestId('other-ways')).toBeNull();
    fireEvent.change(screen.getByTestId('email'), { target: { value: '' } });
    expect(await screen.findByTestId('other-ways')).toBeTruthy();
  });

  it('asks only the address where the phone and the build have no other way', async () => {
    renderLogin();
    await act(async () => undefined);
    expect(screen.queryByTestId('other-ways')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('email'));
  });
});
