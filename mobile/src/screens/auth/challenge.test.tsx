// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('expo-audio', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../../auth/guide/testing/navigation'));
// The phone's own check, not the stand-in every other test gets.
vi.mock('../../auth/challenge/ChallengeView', async () => await vi.importActual('../../auth/challenge/ChallengeView'));
const auth = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  stopForAge: vi.fn(),
  requestPasswordReset: vi.fn(),
}));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ ...auth, client: { get: async () => ({ ok: true, data: { available: true } }) } }),
}));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { TRANSLATIONS } from '../../i18n/translations';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { pageFails, pageSays, pageShown } from '../../auth/challenge/testing/webview';
import { ageRange, offsetForAge } from '../../auth/guide/age';
import { StepFlow } from '../../auth/guide/StepFlow';
import { ForgotPasswordForm } from './ForgotPasswordScreen';
import { LoginScreen } from './LoginScreen';
import { useSignUpSteps } from './signUpSteps';

/*
 * The human check on the phone’s ways in: it rides along with Create, for an age that may have an account, Send reset
 * link and, once the server asks for it, Sign in; and when it could not run, the person is told so rather than left
 * with a refusal that names nothing.
 */

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

afterEach(() => {
  cleanup();
  for (const fn of Object.values(auth)) fn.mockReset();
});

async function turned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('[data-testid^="slide-out"]')).toBeNull());
}

async function press(name: string): Promise<void> {
  await turned();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

function SignUp() {
  const { steps, notice } = useSignUpSteps({ onSignIn: () => undefined, onForgotPassword: () => undefined });
  return <StepFlow steps={steps} notice={notice} onFinish={() => undefined} />;
}

/** Answers every sign-up question up to the review, giving `age` on the ruler. */
async function toReview(age = 34): Promise<void> {
  renderWithProviders(<SignUp />);
  fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
  await press(en['common.continue']);
  expect(await screen.findByRole('slider')).toBeTruthy();
  act(() => {
    fireEvent.scroll(screen.getByTestId('age-ruler-scroll'), { target: { scrollLeft: offsetForAge(age, ageRange().min) } });
  });
  await press(en['common.continue']);
  fireEvent.click(await screen.findByRole('radio', { name: 'March' }));
  await press(en['common.continue']);
  fireEvent.change(await screen.findByTestId('email'), { target: { value: 'rojda@example.com' } });
  await press(en['common.continue']);
  fireEvent.change(await screen.findByTestId('password'), { target: { value: 'berbang2026' } });
  await press(en['common.continue']);
  expect(await screen.findByText(en['auth.legal.terms'])).toBeTruthy();
}

describe('the check when signing up', () => {
  it('runs on the review and sends its pass with Create', async () => {
    auth.register.mockResolvedValue(null);
    await toReview();
    expect(pageShown()).toContain('action=signup');
    act(() => pageSays({ kind: 'token', token: 'pass-1' }));
    await press(en['auth.register.submit']);
    await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ captchaToken: 'pass-1' })));
  });

  it('never runs for an age under 13, whose answer the server refuses without it', async () => {
    auth.register.mockResolvedValue({ message: 'too young', code: 'UNDER_MINIMUM_AGE' });
    await toReview(12);
    expect(pageShown()).toBeNull();
    await press(en['auth.register.submit']);
    await waitFor(() => expect(auth.stopForAge).toHaveBeenCalledWith('refused', { minimumAge: 13, parentMakes: true }));
    expect(auth.register.mock.calls[0]![0]).not.toHaveProperty('captchaToken');
  });

  it('says the check did not go through when it could not run and the server refused', async () => {
    auth.register.mockResolvedValue({ message: 'refused', code: 'SIGNUP_REJECTED' });
    await toReview();
    act(() => pageFails());
    await press(en['auth.register.submit']);
    expect(await screen.findByText(en['auth.challenge.failed'])).toBeTruthy();
    expect(auth.register.mock.calls[0]![0]).not.toHaveProperty('captchaToken');
  });
});

describe('the check when asking for a reset link', () => {
  it('sends its pass along', async () => {
    auth.requestPasswordReset.mockResolvedValue(null);
    renderWithProviders(<ForgotPasswordForm email="r@example.com" onBackToLogin={() => undefined} />);
    act(() => pageSays({ kind: 'token', token: 'pass-2' }));
    await press('Send reset link');
    expect(auth.requestPasswordReset).toHaveBeenCalledWith('r@example.com', 'pass-2');
    expect(await screen.findByTestId('reset-sent-to')).toBeTruthy();
  });

  it('does not say a link is on its way when the check could not vouch for the request', async () => {
    auth.requestPasswordReset.mockResolvedValue(null);
    renderWithProviders(<ForgotPasswordForm email="r@example.com" onBackToLogin={() => undefined} />);
    act(() => pageFails());
    await press('Send reset link');
    expect(await screen.findByText(en['auth.challenge.failed'])).toBeTruthy();
    expect(screen.queryByTestId('reset-sent-to')).toBeNull();
  });
});

describe('the check when signing in', () => {
  function renderLogin() {
    const navigation = { navigate: vi.fn(), goBack: vi.fn(), canGoBack: () => false };
    const props = { navigation, route: { key: 'l', name: 'Login', params: { email: 'rojda@example.com' } } } as unknown as Parameters<typeof LoginScreen>[0];
    renderWithProviders(<LoginScreen {...props} />);
  }

  async function signIn(): Promise<void> {
    await press(en['common.continue']);
    fireEvent.change(await screen.findByTestId('password'), { target: { value: 'not-the-one-1' } });
    await press(en['auth.login.submit']);
  }

  it('starts only once the server asks, then sends its pass with the next Sign in', async () => {
    auth.login.mockResolvedValueOnce({ message: 'held back', code: 'CAPTCHA_REQUIRED' }).mockResolvedValueOnce(null);
    renderLogin();
    expect(pageShown()).toBeNull();
    await signIn();
    expect((await screen.findByTestId('login-held-back')).textContent).toContain(en['auth.challenge.login']);
    expect(pageShown()).toContain('action=login');
    act(() => pageSays({ kind: 'token', token: 'pass-3' }));
    await press(en['auth.login.submit']);
    await waitFor(() => expect(auth.login).toHaveBeenLastCalledWith('rojda@example.com', 'not-the-one-1', 'pass-3'));
  });

  it('says the check did not go through when the server asks again', async () => {
    auth.login.mockResolvedValue({ message: 'held back', code: 'CAPTCHA_REQUIRED' });
    renderLogin();
    await signIn();
    await screen.findByTestId('login-held-back');
    act(() => pageFails());
    await press(en['auth.login.submit']);
    await waitFor(() => expect(screen.getByTestId('login-held-back').textContent).toContain(en['auth.challenge.failed']));
  });
});
