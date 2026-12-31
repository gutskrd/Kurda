// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../../auth/guide/testing/navigation'));
vi.mock('../../navigation/hardwareBack', () => import('../../navigation/testing/hardwareBack'));
const auth = vi.hoisted(() => ({
  oauthSignIn: vi.fn(),
  continueAsGuest: vi.fn(),
  register: vi.fn(),
  stopForAge: vi.fn(),
  keepRoad: vi.fn(),
  user: null,
  ended: null as 'account' | 'guest' | null,
  client: { get: vi.fn(), put: vi.fn() },
  baseUrl: 'https://api.test',
}));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../auth/google', () => ({ signInWithGoogle: vi.fn(), isGoogleConfigured: false }));
const apple = vi.hoisted(() => ({ signInAsync: vi.fn() }));
// Apple's sheet is native: the button is a plain one here, and the sheet answers as each test says.
vi.mock('expo-apple-authentication', async () => {
  const { createElement } = await import('react');
  return {
    isAvailableAsync: async () => true,
    signInAsync: apple.signInAsync,
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 },
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) =>
      createElement('button', { type: 'button', onClick: onPress }, 'Continue with Apple'),
  };
});
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import { TRANSLATIONS } from '../../i18n/translations';
import { memoryStore } from '../../keyboard/deviceStore';
import type { FirstRunStep } from '../../navigation/authStack';
import { heldJourney, releaseJourney } from '../../onboarding/journey';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { keepRoadDraft, setDraftStore } from '../../road/draft';
import { ageRange, offsetForAge } from '../../auth/guide/age';
import { plain } from '../../welcome/Emphasis';
import { FirstRunFlow } from './FirstRunFlow';

/*
 * Everything before the app as one flow under one row of dots: the intro (skipped or seen once), the road, the
 * sign-in choice with Apple, Google and email as a page of its own, and signing up, which leaves its place for the
 * emailed code to carry on.
 */

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

const g = globalThis as typeof globalThis & { __DEV__?: boolean };

beforeEach(() => {
  // A release build has no connection readout, so no health check to stub.
  g.__DEV__ = false;
  globalThis.localStorage?.clear();
  auth.oauthSignIn.mockResolvedValue(null);
  auth.client.get.mockResolvedValue({ ok: true, data: { goal: 20 } });
  setDraftStore(memoryStore());
});

afterEach(() => {
  cleanup();
  for (const fn of [auth.oauthSignIn, auth.continueAsGuest, auth.register, auth.stopForAge, auth.client.get, apple.signInAsync]) fn.mockReset();
  releaseJourney();
  auth.ended = null;
  delete g.__DEV__;
});

function renderFlow({ opensOn = 'choice', at, onIntroSeen = () => undefined }: { opensOn?: FirstRunStep; at?: FirstRunStep; onIntroSeen?: () => void } = {}) {
  const navigation = { navigate: vi.fn(), goBack: vi.fn(), canGoBack: () => false };
  const route = { key: 'w', name: 'Welcome', params: at ? { at } : undefined };
  const props = { navigation, route } as unknown as Parameters<typeof FirstRunFlow>[0];
  const view = renderWithProviders(<FirstRunFlow {...props} opensOn={opensOn} onIntroSeen={onIntroSeen} />);
  return { navigation, view, props };
}

async function turned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('[data-testid^="slide-out"]')).toBeNull());
}

async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

async function press(name: string): Promise<void> {
  await turned();
  await tap(screen.getByRole('button', { name }));
}

const dots = () => screen.getByRole('progressbar');

/** A question on the sky's sheet, or the heading of a page of its own. */
const asked = (text: string) => screen.findByRole('heading', { name: plain(text) });

/** The sign-in choice is showing: its ways in are there. */
const onChoice = () => screen.findByRole('button', { name: en['welcome.email'] });

function credential(fullName: { givenName: string | null; familyName: string | null } | null) {
  return {
    user: '001234.abcdef',
    state: null,
    fullName: fullName && { namePrefix: null, middleName: null, nameSuffix: null, nickname: null, ...fullName },
    email: null,
    realUserStatus: 1,
    identityToken: 'identity-token-from-apple',
    authorizationCode: 'c1a2b3.0.authorization-code',
  };
}

async function continueWithApple(): Promise<void> {
  renderFlow();
  await tap(await screen.findByRole('button', { name: 'Continue with Apple' }));
}

it('says on the sign-in choice that Hevalo ended the session of whoever was here', async () => {
  auth.ended = 'account';
  renderFlow();
  await onChoice();
  expect(screen.getByText(en['error.sessionExpired'])).toBeTruthy();
  expect(screen.queryByText(en['welcome.title'])).toBeNull();
});

it('tells a guest who was away too long what became of their account', async () => {
  auth.ended = 'guest';
  renderFlow();
  await onChoice();
  expect(screen.getByText('Your guest account has been deleted. A guest account that isn’t used for 60 days is deleted.')).toBeTruthy();
});

describe('the first launch', () => {
  it('opens on the language, with Skip going on to the road and the intro counted as seen once', async () => {
    const onIntroSeen = vi.fn();
    renderFlow({ opensOn: 'language', onIntroSeen });
    expect(await asked(en['welcome.ask.language'])).toBeTruthy();
    expect(dots().getAttribute('aria-valuenow')).toBe('1');
    await tap(screen.getByTestId('step-skip'));
    // The road opens on which Kurdish, so a Soranî learner hears what their road holds before the rest.
    expect(await asked(en['welcome.ask.dialect'])).toBeTruthy();
    expect(dots().getAttribute('aria-valuenow')).toBe('2');
    expect(onIntroSeen).toHaveBeenCalledTimes(1);
    // The road has no Skip: what it asks shapes the lessons.
    expect(screen.queryByTestId('step-skip')).toBeNull();
    await press(en['common.back']);
    expect(await asked(en['welcome.ask.language'])).toBeTruthy();
    expect(onIntroSeen).toHaveBeenCalledTimes(1);
  });

  it('counts every step from the language to the last of signing up on one row of dots', async () => {
    renderFlow({ opensOn: 'language' });
    // One intro step, six road questions and six sign-up questions: the welcome and the sign-in choice are not questions.
    expect(dots().getAttribute('aria-valuemax')).toBe('13');
  });

  it('opens on the welcome, where Get started goes on to the language and the quiet link opens signing in', async () => {
    const { navigation } = renderFlow({ opensOn: 'welcome' });
    // The opening waits to be swiped up, or its knob tapped.
    await tap(screen.getByRole('button', { name: en['welcome.swipe'] }));
    expect(await asked(en['welcome.sky.title'])).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    await tap(screen.getByRole('button', { name: en['welcome.haveAccount'] }));
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
    await tap(screen.getByRole('button', { name: en['welcome.start'] }));
    expect(await asked(en['welcome.ask.language'])).toBeTruthy();
    expect(dots().getAttribute('aria-valuenow')).toBe('1');
  });
});

describe('the sign-in choice', () => {
  it('opens on the choice after the first launch as a page of its own on the sky, each way in its own button', async () => {
    renderFlow();
    await onChoice();
    expect(await asked(en['welcome.end.title'])).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeTruthy();
    // No bar, no guide's line and no main button: the page draws itself.
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByTestId('speech-bubble')).toBeNull();
    expect(screen.queryByTestId('step-continue')).toBeNull();
  });

  it('marks the way in used last on this phone, and only that one', async () => {
    localStorage.setItem('kurda_last_way_in_v1', 'email');
    renderFlow();
    expect(await screen.findByText(en['welcome.lastUsed'])).toBeTruthy();
    expect(screen.getAllByText(en['welcome.lastUsed'])).toHaveLength(1);
  });

  it('marks no way in on a phone never signed in on', async () => {
    localStorage.setItem('kurda_last_way_in_v1', 'carrier pigeon');
    renderFlow();
    await onChoice();
    await act(async () => undefined);
    expect(screen.queryByText(en['welcome.lastUsed'])).toBeNull();
  });

  it('goes on to the first sign-up question from email, and back to the choice', async () => {
    renderFlow();
    await tap(screen.getByRole('button', { name: en['welcome.email'] }));
    expect(await asked(en['guide.register.name.question'])).toBeTruthy();
    expect(dots().getAttribute('aria-valuenow')).toBe('8');
    await press(en['common.back']);
    expect(await onChoice()).toBeTruthy();
  });

  it('moves to the first sign-up question when Create account is followed from signing in', async () => {
    renderFlow({ at: 'username' });
    expect(await screen.findByText(en['guide.register.name.question'])).toBeTruthy();
  });

  it('opens signing in, and a child’s code, over the flow', async () => {
    const { navigation } = renderFlow();
    await tap(screen.getByTestId('welcome-sign-in'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Login');
    await tap(screen.getByTestId('welcome-child-code'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ChildCode');
  });
});

describe('with a road built before the account', () => {
  const road = { name: 'Rojîn', title: null, dialect: 'kmr', for: 'family', level: 'new', goal: 30, when: 'dinner' } as const;

  it('says the road is ready over the ways in, and goes back to its last question to change it', async () => {
    await keepRoadDraft(road);
    renderFlow();
    expect(await screen.findByText(en['welcome.end.lead'])).toBeTruthy();
    await tap(screen.getByTestId('step-back'));
    expect(await asked(en['welcome.ask.name'])).toBeTruthy();
    await press(en['common.back']);
    expect(await asked(en['welcome.ask.when'])).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('road-when-dinner').getAttribute('aria-checked')).toBe('true'));
    for (let i = 0; i < 3; i++) await press(en['common.back']);
    expect(await asked(en['welcome.ask.for'])).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('road-for-family').getAttribute('aria-checked')).toBe('true'));
  });

  it('leads with the first lesson, which starts a guest at once, and keeps every way to an account under it', async () => {
    auth.continueAsGuest.mockResolvedValue(null);
    await keepRoadDraft(road);
    const { navigation } = renderFlow();
    const start = await screen.findByRole('button', { name: en['welcome.firstLesson'] });
    // The account is still a full choice under it, and signing in is one tap.
    expect(screen.getByRole('button', { name: en['welcome.email'] })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeTruthy();
    expect(screen.getByTestId('welcome-sign-in')).toBeTruthy();
    // The small link to try first gives way to the lesson.
    expect(screen.queryByTestId('welcome-guest')).toBeNull();
    await tap(start);
    await waitFor(() => expect(auth.continueAsGuest).toHaveBeenCalledTimes(1));
    // No goal to ask again: the road brings its own, and the app opens the lesson by itself.
    expect(screen.queryByText(en['guide.guest.goal.question'])).toBeNull();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('starts someone who knows some Kurdish learning on the road, where they may skip ahead', async () => {
    auth.continueAsGuest.mockResolvedValue(null);
    await keepRoadDraft({ ...road, level: 'some' });
    renderFlow();
    await tap(await screen.findByRole('button', { name: en['guide.guest.start'] }));
    expect(screen.queryByRole('button', { name: en['welcome.firstLesson'] })).toBeNull();
    await waitFor(() => expect(auth.continueAsGuest).toHaveBeenCalledTimes(1));
  });

  it('says why under the button when the lesson could not start, and stays on the choice', async () => {
    auth.continueAsGuest.mockResolvedValue({ message: 'Hevalo can’t be reached right now.', code: 'NETWORK' });
    await keepRoadDraft(road);
    renderFlow();
    await tap(await screen.findByRole('button', { name: en['welcome.firstLesson'] }));
    expect(await screen.findByText('Hevalo can’t be reached right now.')).toBeTruthy();
    expect(screen.getByText(en['welcome.end.lead'])).toBeTruthy();
  });

  it('offers signing in, or signing up from its first question, when no guest may start here', async () => {
    auth.continueAsGuest.mockResolvedValue({ message: 'not now', code: 'SIGNUP_REJECTED' });
    await keepRoadDraft(road);
    const { navigation } = renderFlow();
    await tap(await screen.findByRole('button', { name: en['welcome.firstLesson'] }));
    expect(await screen.findByText(en['guide.guest.refused.question'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.guest.refused.says']);
    await press(`${en['auth.register.haveAccount']} ${en['auth.login.submit']}`);
    expect(navigation.navigate).toHaveBeenLastCalledWith('Login');
    await tap(await screen.findByRole('button', { name: en['welcome.firstLesson'] }));
    await screen.findByText(en['guide.guest.refused.question']);
    await press(en['auth.register.submit']);
    expect(await screen.findByTestId('username')).toBeTruthy();
    expect(auth.continueAsGuest).toHaveBeenCalledTimes(2);
  });
});

describe('signing up in the flow', () => {
  /** Answers every sign-up question and sends them. */
  async function signUp(): Promise<void> {
    await tap(screen.getByRole('button', { name: en['welcome.email'] }));
    fireEvent.change(await screen.findByTestId('username'), { target: { value: 'rojda_k' } });
    await press(en['common.continue']);
    await screen.findByRole('slider');
    act(() => {
      fireEvent.scroll(screen.getByTestId('age-ruler-scroll'), { target: { scrollLeft: offsetForAge(34, ageRange().min) } });
    });
    await press(en['common.continue']);
    fireEvent.click(await screen.findByRole('radio', { name: 'March' }));
    await press(en['common.continue']);
    fireEvent.change(await screen.findByTestId('email'), { target: { value: 'rojda@example.com' } });
    await press(en['common.continue']);
    fireEvent.change(await screen.findByTestId('password'), { target: { value: 'berbang2026' } });
    await press(en['common.continue']);
    await press(en['auth.register.submit']);
  }

  it('leaves the next dot for the emailed code once the account is made', async () => {
    auth.register.mockResolvedValue(null);
    renderFlow();
    await signUp();
    await waitFor(() => expect(auth.register).toHaveBeenCalledTimes(1));
    expect(heldJourney('code')).toEqual({ before: 13, count: 14, carriedOn: true });
    // Only the code carries it on, not the birth month asked after Apple or Google.
    expect(heldJourney('birth')).toBeUndefined();
  });

  it('keeps no place for the code when the account was refused', async () => {
    auth.register.mockResolvedValue({ message: 'Too many accounts from this network.', code: 'SIGNUP_BLOCKED' });
    renderFlow();
    await signUp();
    expect(await screen.findByText('Too many accounts from this network.')).toBeTruthy();
    expect(heldJourney('code')).toBeUndefined();
  });
});

describe('trying Hevalo first', () => {
  it('introduces Hevalo, starts a guest session at the end, and navigates nowhere', async () => {
    auth.continueAsGuest.mockResolvedValue(null);
    const { navigation } = renderFlow();
    await tap(await screen.findByRole('button', { name: en['welcome.tryFirst'] }));
    expect(await screen.findByText(en['guide.guest.hello.question'])).toBeTruthy();
    expect(auth.continueAsGuest).not.toHaveBeenCalled();
    await press(en['common.continue']);
    await screen.findByText(en['guide.guest.goal.question']);
    await press(en['guide.guest.start']);
    await waitFor(() => expect(auth.continueAsGuest).toHaveBeenCalledTimes(1));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('comes back to the choice from the introduction’s first step', async () => {
    renderFlow();
    await tap(await screen.findByRole('button', { name: en['welcome.tryFirst'] }));
    await screen.findByText(en['guide.guest.hello.question']);
    await press(en['common.back']);
    expect(await onChoice()).toBeTruthy();
  });
});

describe('continuing with Apple', () => {
  it('sends the authorization code and the shared name with the identity token', async () => {
    apple.signInAsync.mockResolvedValue(credential({ givenName: ' Rojda ', familyName: 'Amed ' }));
    await continueWithApple();
    expect(auth.oauthSignIn).toHaveBeenCalledTimes(1);
    expect(auth.oauthSignIn).toHaveBeenCalledWith('apple', 'identity-token-from-apple', {
      authorizationCode: 'c1a2b3.0.authorization-code',
      fullName: 'Rojda Amed',
    });
    // A new account asks the birth month next, as the following dots.
    expect(heldJourney('birth')).toEqual({ before: 7, count: 9, carriedOn: true });
  });

  it('still sends the code on a later sign-in, when Apple shares no name', async () => {
    apple.signInAsync.mockResolvedValue(credential({ givenName: null, familyName: null }));
    await continueWithApple();
    expect(auth.oauthSignIn).toHaveBeenCalledWith('apple', 'identity-token-from-apple', {
      authorizationCode: 'c1a2b3.0.authorization-code',
      fullName: null,
    });
  });

  // The SDK's own message is English and technical, with a code.
  it('says a failed Apple sheet in the reader’s words, without the SDK’s message or code', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    apple.signInAsync.mockRejectedValue(Object.assign(new Error('The authorization attempt failed for an unknown reason'), { code: 'ERR_REQUEST_UNKNOWN' }));
    await continueWithApple();
    expect(alert).toHaveBeenCalledWith(en['welcome.appleFailed'], en['common.tryAgain']);
    expect(JSON.stringify(alert.mock.calls)).not.toMatch(/ERR_REQUEST_UNKNOWN|unknown reason/);
    alert.mockRestore();
  });

  it('says nothing when the person cancels the Apple sheet', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    apple.signInAsync.mockRejectedValue(Object.assign(new Error('The user canceled the authorization attempt'), { code: 'ERR_REQUEST_CANCELED' }));
    await continueWithApple();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});
