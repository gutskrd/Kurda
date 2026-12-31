// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../../auth/guide/testing/navigation'));
const auth = vi.hoisted(() => ({
  register: vi.fn(),
  stopForAge: vi.fn(),
  client: { get: vi.fn() },
}));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => auth }));
// The app store's range for this phone, as the test sets it; null is a store that shares nothing.
const store = vi.hoisted(() => ({ range: null as { lower: number | null; upper: number | null } | null }));
vi.mock('../../auth/storeAge', async (original) => {
  const real = await original<typeof import('../../auth/storeAge')>();
  return { ...real, checkAgeWithStore: (age: number | null, refuse: (limit: number) => string) => real.checkAgeWithStore(age, refuse, async () => store.range) };
});
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { TRANSLATIONS } from '../../i18n/translations';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { ageRange, birthYearFrom, offsetForAge } from '../../auth/guide/age';
import { StepFlow } from '../../auth/guide/StepFlow';
import { useSignUpSteps } from './signUpSteps';

/*
 * Signing up, one question at a time: what is sent, what each refusal says and which question it goes back to, and
 * the notice that leads to signing in or a reset when the address may already have an account.
 */

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

beforeEach(() => {
  auth.client.get.mockResolvedValue({ ok: true, data: { available: true } });
});

afterEach(() => {
  cleanup();
  auth.register.mockReset();
  auth.stopForAge.mockReset();
  store.range = null;
});

/** The sign-up steps as the first-run flow shows them, its links to signing in and a reset going to `navigation`. */
function SignUp({ navigation }: { navigation: { navigate: (...args: unknown[]) => void } }) {
  const { steps, notice } = useSignUpSteps({
    onSignIn: (email) => navigation.navigate('Login', email ? { email } : undefined),
    onForgotPassword: (email) => navigation.navigate('ForgotPassword', { email }),
  });
  return <StepFlow steps={steps} notice={notice} onFinish={() => undefined} />;
}

function renderRegister() {
  const navigation = { navigate: vi.fn() };
  renderWithProviders(<SignUp navigation={navigation} />);
  return navigation;
}

/** Waits for the outgoing step to leave. */
async function turned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('[data-testid^="slide-out"]')).toBeNull());
}

async function press(name: string): Promise<void> {
  await turned();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

/** Slides the ruler until `age` is under its pointer. */
function chooseAge(age: number): void {
  act(() => {
    fireEvent.scroll(screen.getByTestId('age-ruler-scroll'), { target: { scrollLeft: offsetForAge(age, ageRange().min) } });
  });
}

/** Answers every question as someone `age` years old would, up to the review, and sends them. */
async function signUp(email: string, { send = true, age = 34, name = 'rojda_k' }: { send?: boolean; age?: number; name?: string } = {}) {
  fireEvent.change(screen.getByTestId('username'), { target: { value: name } });
  await press(en['common.continue']);
  // The ruler starts with no age, so slide to one.
  expect(await screen.findByRole('slider')).toBeTruthy();
  chooseAge(age);
  await press(en['common.continue']);
  fireEvent.click(await screen.findByRole('radio', { name: 'March' }));
  await press(en['common.continue']);
  fireEvent.change(await screen.findByTestId('email'), { target: { value: email } });
  await press(en['common.continue']);
  fireEvent.change(await screen.findByTestId('password'), { target: { value: 'berbang2026' } });
  await press(en['common.continue']);
  expect(await screen.findByText(en['auth.legal.terms'])).toBeTruthy();
  if (send) await press(en['auth.register.submit']);
}

describe('signing up', () => {
  it('asks one question at a time, Hevalo guiding, and sends exactly what the form sent', async () => {
    auth.register.mockResolvedValue(null);
    renderRegister();
    expect(screen.getByText(en['guide.register.name.question'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.register.name.says']);
    await signUp('rojda@example.com');
    await waitFor(() => expect(auth.register).toHaveBeenCalledTimes(1));
    expect(auth.register).toHaveBeenCalledWith({
      email: 'rojda@example.com',
      username: 'rojda_k',
      password: 'berbang2026',
      locale: 'en',
      birthMonth: 3,
      birthYear: birthYearFrom(34, 3),
    });
  });

  it('says a name is taken on its own question, and goes on when the server cannot say', async () => {
    renderRegister();
    auth.client.get.mockResolvedValue({ ok: true, data: { available: false, reason: 'taken' } });
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    expect(await screen.findByText(en['error.code.usernameTaken'])).toBeTruthy();
    expect(auth.client.get).toHaveBeenCalledWith('/auth/username-available?username=rojda_k');
    expect(screen.queryByRole('slider')).toBeNull();
    auth.client.get.mockResolvedValue({ ok: false, error: { kind: 'network' } });
    await press(en['common.continue']);
    expect(await screen.findByRole('slider')).toBeTruthy();
  });

  it('goes on with a free name offered in place of a taken one, in one tap', async () => {
    auth.register.mockResolvedValue(null);
    renderRegister();
    auth.client.get.mockResolvedValue({ ok: true, data: { available: false, reason: 'taken', instead: ['rojda_k_37', 'rojda_k_52', 'rojda_k_408'] } });
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    expect(screen.queryByTestId('name-instead')).toBeNull();
    await press(en['common.continue']);
    expect((await screen.findAllByTestId('name-instead')).map((pill) => pill.textContent)).toEqual(['rojda_k_37', 'rojda_k_52', 'rojda_k_408']);
    // Said once, by Hevalo.
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.register.name.taken']);
    expect(screen.queryByText(en['error.code.usernameTaken'])).toBeNull();
    auth.client.get.mockResolvedValue({ ok: true, data: { available: true, username: 'rojda_k_52' } });
    fireEvent.click(screen.getByRole('button', { name: 'rojda_k_52' }));
    expect(await screen.findByRole('slider')).toBeTruthy();
    expect(auth.client.get).toHaveBeenLastCalledWith('/auth/username-available?username=rojda_k_52');
  });

  it('puts the offered names away once another name is typed', async () => {
    renderRegister();
    auth.client.get.mockResolvedValue({ ok: true, data: { available: false, reason: 'taken', instead: ['rojda_k_37'] } });
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByTestId('name-instead');
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_ka' } });
    expect(screen.queryByTestId('name-instead')).toBeNull();
  });

  it('says why it asks each thing about the person, and who will see the name', async () => {
    renderRegister();
    const says = () => screen.getByTestId('speech-bubble').textContent;
    expect(says()).toBe('Silav! I’m Hevalo. Other learners will see the name you pick.');
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByRole('slider');
    expect(says()).toBe('Your age decides who can find and message you, and who your letters go to.');
    chooseAge(34);
    await press(en['common.continue']);
    await screen.findByRole('radio', { name: 'March' });
    expect(says()).toBe('The month you were born in, so your age is always right. Only the month and year are kept.');
  });

  // A keyboard that ends a word with a full stop still leaves the address as typed.
  it('writes the name in lowercase as it is typed, and sends it so', async () => {
    auth.register.mockResolvedValue(null);
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'Rojda.K' } });
    expect((screen.getByTestId('username') as HTMLInputElement).value).toBe('rojda.k');
    await signUp('rojda@example.com.', { send: false, name: 'ROJDA.K' });
    expect(screen.getByText('rojda.k')).toBeTruthy();
    expect(screen.getByText('rojda@example.com')).toBeTruthy();
    await press(en['auth.register.submit']);
    await waitFor(() => expect(auth.register).toHaveBeenCalledTimes(1));
    expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ email: 'rojda@example.com', username: 'rojda.k' }));
  });

  it('names a character a username cannot have as it is typed, and keeps it in the field', async () => {
    renderRegister();
    expect(screen.getByTestId('username-line').textContent).toBe('3–30 characters: lowercase letters, ç ê î ş û, numbers, dots and underscores.');
    fireEvent.change(screen.getByTestId('username'), { target: { value: '@rojda' } });
    expect((screen.getByTestId('username') as HTMLInputElement).value).toBe('@rojda');
    expect(screen.getByTestId('username-line').textContent).toBe('“@” can’t be in a username.');
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error').textContent).toBe('“@” can’t be in a username.');
    expect(screen.getByText(en['guide.register.name.question'])).toBeTruthy();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('waits for Continue to say what more typing may still mend', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda.' } });
    // The rule stays under the field while a name is still being typed.
    expect(screen.getByTestId('username-line').textContent).toBe(en['username.hint'].replace('{min}', '3').replace('{max}', '30'));
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error').textContent).toBe(en['username.rule.edge']);
  });

  it('does not go on from a name that breaks the rules, and says why under the field', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'ro' } });
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error').textContent).toBe('At least 3 characters.');
    expect(screen.getByText(en['guide.register.name.question'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.refused.says']);
    expect(auth.register).not.toHaveBeenCalled();
  });

  // The server reads the birth year as the age, so a preset age would make an adult of anyone who only tapped Continue.
  it('does not go on from the age until the ruler is moved, and chooses none for them', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByRole('slider');
    expect(screen.getByTestId('age-ruler-number').textContent).toBe('–');
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error').textContent).toBe(en['guide.register.age.required']);
    expect(screen.getByText(en['guide.register.age.question'])).toBeTruthy();
    // Sliding to an age removes the message, and then it continues.
    chooseAge(16);
    expect(screen.queryByTestId('step-error')).toBeNull();
    await press(en['common.continue']);
    expect(await screen.findByRole('radio', { name: 'March' })).toBeTruthy();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('does not go on from an age above the one the phone’s app store gives, and says the store’s limit', async () => {
    store.range = { lower: 13, upper: 15 };
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByRole('slider');
    chooseAge(34);
    await press(en['common.continue']);
    expect((await screen.findByTestId('step-error')).textContent).toBe(en['guide.register.age.store'].replace('{limit}', '16'));
    expect(screen.getByText(en['guide.register.age.question'])).toBeTruthy();
    // An age inside the range goes on.
    chooseAge(15);
    await press(en['common.continue']);
    expect(await screen.findByRole('radio', { name: 'March' })).toBeTruthy();
  });

  it('does not go on from the month until one is picked', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByRole('slider');
    chooseAge(34);
    await press(en['common.continue']);
    await screen.findByRole('radio', { name: 'March' });
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error').textContent).toBe(en['guide.register.month.required']);
    expect(screen.getByRole('radio', { name: 'March' })).toBeTruthy();
  });

  // The 409 REGISTRATION_FAILED is deliberately vague so nobody can learn which addresses are registered.
  it('offers Sign in and Reset password, carrying the address, when the address may already have an account', async () => {
    auth.register.mockResolvedValue({ message: 'unable to register', code: 'REGISTRATION_FAILED' });
    const navigation = renderRegister();
    await signUp('Name.Surname+tag@example.com');

    const notice = await screen.findByTestId('may-have-account');
    expect(notice.textContent).toContain('We couldn’t create an account with these details. If you already have one, sign in or reset your password.');
    expect(notice.textContent).not.toMatch(/already (registered|in use|exists)/i);
    // The address reaches the server exactly as typed.
    expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ email: 'Name.Surname+tag@example.com', birthMonth: 3 }));

    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Login', { email: 'Name.Surname+tag@example.com' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ForgotPassword', { email: 'Name.Surname+tag@example.com' });
  });

  it('goes back to the name when it is taken, with the server’s words and Hevalo’s gentle line', async () => {
    auth.register.mockResolvedValue({ message: 'That username is already taken.', code: 'USERNAME_TAKEN' });
    renderRegister();
    await signUp('name@example.com');
    expect(await screen.findByText('That username is already taken.')).toBeTruthy();
    expect(screen.getByText(en['guide.register.name.question'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.register.name.taken']);
    await turned();
    expect((screen.getByTestId('username') as HTMLInputElement).value).toBe('rojda_k');
    expect(screen.queryByTestId('may-have-account')).toBeNull();
  });

  it('goes back to the password when it has been in a data leak', async () => {
    const message = 'This password has shown up in a data leak, so it isn’t safe. Choose a different one.';
    auth.register.mockResolvedValue({ message, code: 'PASSWORD_BREACHED' });
    renderRegister();
    await signUp('name@example.com');
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByText(en['guide.register.password.question'])).toBeTruthy();
    await turned();
    expect(screen.getByTestId('password')).toBeTruthy();
  });

  it('says any other refusal under the last step, without the account notice', async () => {
    auth.register.mockResolvedValue({ message: 'Too many accounts from this network.', code: 'SIGNUP_BLOCKED' });
    renderRegister();
    await signUp('name@example.com');
    expect(await screen.findByText('Too many accounts from this network.')).toBeTruthy();
    expect(screen.queryByTestId('may-have-account')).toBeNull();
  });

  it('stops for somebody under 13 before an email or a password is asked', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByRole('slider');
    chooseAge(9);
    await press(en['common.continue']);
    fireEvent.click(await screen.findByRole('radio', { name: 'March' }));
    await press(en['common.continue']);
    await waitFor(() => expect(auth.stopForAge).toHaveBeenCalledWith('refused'));
    expect(screen.queryByTestId('email')).toBeNull();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('carries a country’s higher age to the explanation, and whether a parent’s child profile covers it', async () => {
    auth.register.mockResolvedValue({ message: 'too young here', code: 'UNDER_MINIMUM_AGE', details: { minimumAge: 14, country: 'KR' } });
    renderRegister();
    await signUp('name@example.com', { age: 13 });
    await waitFor(() => expect(auth.stopForAge).toHaveBeenCalledWith('refused', { minimumAge: 14, parentMakes: true }));
  });

  it('takes an Apple private relay address without a word from the phone', async () => {
    auth.register.mockResolvedValue(null);
    renderRegister();
    await signUp('x@privaterelay.appleid.com');
    await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ email: 'x@privaterelay.appleid.com' })));
    expect(screen.queryByText('That doesn’t look like an email address')).toBeNull();
  });

  // A keyboard that capitalises or corrects an address produces one the person did not mean.
  it('asks for the email with the email keyboard, no capitals and no autocorrect', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByRole('slider');
    chooseAge(34);
    await press(en['common.continue']);
    fireEvent.click(await screen.findByRole('radio', { name: 'March' }));
    await press(en['common.continue']);
    const field = await screen.findByTestId('email');
    expect(field.getAttribute('type') ?? field.getAttribute('inputmode')).toMatch(/email/);
    expect(field.getAttribute('autocapitalize')).toBe('none');
    expect(field.getAttribute('autocorrect')).toBe('off');
    expect(field.getAttribute('autocomplete')).toBe('email');
  });
});
