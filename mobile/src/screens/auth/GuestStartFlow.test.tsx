// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../../auth/guide/testing/navigation'));
const auth = vi.hoisted(() => ({ continueAsGuest: vi.fn(), client: { put: vi.fn() } }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => auth }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { TRANSLATIONS } from '../../i18n/translations';
import { memoryStore } from '../../keyboard/deviceStore';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { keepRoadDraft, setDraftStore } from '../../road/draft';
import { GuestStartFlow } from './GuestStartFlow';

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

beforeEach(() => {
  setDraftStore(memoryStore());
});

afterEach(() => {
  cleanup();
  auth.continueAsGuest.mockReset();
  auth.client.put.mockReset();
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

describe('starting as a guest', () => {
  it('introduces Hevalo and what a guest can do, asks the daily goal, and starts the session with it', async () => {
    auth.continueAsGuest.mockResolvedValue(null);
    auth.client.put.mockResolvedValue({ ok: true, data: {} });
    renderWithProviders(<GuestStartFlow onExit={() => undefined} onSignIn={() => undefined} onRegister={() => undefined} />);
    expect(screen.getByText(en['guide.guest.hello.question'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.guest.hello.says']);
    for (const word of ['learn.view.lessons', 'learn.view.games', 'nav.dictionary'] as const) {
      expect(screen.getByText(en[word])).toBeTruthy();
    }
    await press(en['common.continue']);
    expect(await screen.findByText(en['guide.guest.goal.question'])).toBeTruthy();
    await turned();
    fireEvent.click(screen.getByRole('radio', { name: '30 XP a day' }));
    await press(en['guide.guest.start']);
    await waitFor(() => expect(auth.continueAsGuest).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(auth.client.put).toHaveBeenCalledWith('/me/daily-goal', { goal: 30 }));
  });

  it('leaves the goal alone when the one everyone starts with is kept', async () => {
    auth.continueAsGuest.mockResolvedValue(null);
    renderWithProviders(<GuestStartFlow onExit={() => undefined} onSignIn={() => undefined} onRegister={() => undefined} />);
    await press(en['common.continue']);
    await screen.findByText(en['guide.guest.goal.question']);
    await press(en['guide.guest.start']);
    await waitFor(() => expect(auth.continueAsGuest).toHaveBeenCalledTimes(1));
    expect(auth.client.put).not.toHaveBeenCalled();
  });

  it('says a refusal under the picker and stays', async () => {
    auth.continueAsGuest.mockResolvedValue({ message: 'Too many accounts from this network.', code: 'SIGNUP_BLOCKED' });
    renderWithProviders(<GuestStartFlow onExit={() => undefined} onSignIn={() => undefined} onRegister={() => undefined} />);
    await press(en['common.continue']);
    await screen.findByText(en['guide.guest.goal.question']);
    await press(en['guide.guest.start']);
    expect((await screen.findByTestId('step-error')).textContent).toBe('Too many accounts from this network.');
    expect(screen.getByText(en['guide.guest.goal.question'])).toBeTruthy();
  });

  it('offers an account, new or already made, when no guest can be started here', async () => {
    auth.continueAsGuest.mockResolvedValue({ message: en['error.code.signupRejected'], code: 'SIGNUP_REJECTED' });
    const onSignIn = vi.fn();
    const onRegister = vi.fn();
    renderWithProviders(<GuestStartFlow onExit={() => undefined} onSignIn={onSignIn} onRegister={onRegister} />);
    await press(en['common.continue']);
    await screen.findByText(en['guide.guest.goal.question']);
    await press(en['guide.guest.start']);
    // Hevalo says why, and the two ways in take the place of the picker and the server's own line.
    expect(await screen.findByText(en['guide.guest.refused.question'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['guide.guest.refused.says']);
    expect(screen.queryByText(en['guide.guest.goal.question'])).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByTestId('step-error')).toBeNull();
    expect(screen.queryByRole('button', { name: en['guide.guest.start'] })).toBeNull();
    await press(`${en['auth.register.haveAccount']} ${en['auth.login.submit']}`);
    expect(onSignIn).toHaveBeenCalledTimes(1);
    await press(en['auth.register.submit']);
    expect(onRegister).toHaveBeenCalledTimes(1);
    expect(auth.continueAsGuest).toHaveBeenCalledTimes(1);
  });

  it('turns the single step into the same question when a built road meets a refusal', async () => {
    auth.continueAsGuest.mockResolvedValue({ message: en['error.code.signupRejected'], code: 'SIGNUP_REJECTED' });
    await keepRoadDraft({ name: 'Rojîn', title: null, dialect: 'kmr', for: 'self', level: 'new', goal: 30, when: 'dinner' });
    const onSignIn = vi.fn();
    renderWithProviders(<GuestStartFlow onExit={() => undefined} onSignIn={onSignIn} onRegister={() => undefined} />);
    await press(en['guide.guest.start']);
    expect(await screen.findByText(en['guide.guest.refused.question'])).toBeTruthy();
    expect(screen.queryByTestId('guest-can-do')).toBeNull();
    await press(`${en['auth.register.haveAccount']} ${en['auth.login.submit']}`);
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('goes back out to the sign-in choice from the first step', async () => {
    const onExit = vi.fn();
    renderWithProviders(<GuestStartFlow onExit={onExit} onSignIn={() => undefined} onRegister={() => undefined} />);
    await press(en['common.back']);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('starts learning from the first step when a road was built, leaving the goal to the road', async () => {
    auth.continueAsGuest.mockResolvedValue(null);
    await keepRoadDraft({ name: 'Rojîn', title: null, dialect: 'kmr', for: 'self', level: 'new', goal: 30, when: 'dinner' });
    renderWithProviders(<GuestStartFlow onExit={() => undefined} onSignIn={() => undefined} onRegister={() => undefined} />);
    expect(screen.getByText(en['guide.guest.hello.question'])).toBeTruthy();
    expect(screen.queryByTestId('step-progress')).toBeNull();
    await press(en['guide.guest.start']);
    await waitFor(() => expect(auth.continueAsGuest).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(en['guide.guest.goal.question'])).toBeNull();
    expect(auth.client.put).not.toHaveBeenCalled();
  });
});
