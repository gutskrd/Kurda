// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('expo-audio', () => import('../../reports/testing/stubs'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../auth/guide/testing/navigation'));
vi.mock('../../theme/Pressable', () => import('../../testing/reach'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo, Alert } from 'react-native';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { fakeClient, testAuth } from '../../reports/testing/auth';
import { forgetReach, reachOf } from '../../testing/reach';
import { heldJourney, holdJourney } from '../../onboarding/journey';
import { forgetCodeSent, noteCodeSent } from '../../auth/codeSent';
import { VerifyEmailScreen } from './VerifyEmailScreen';

patchReactNativeWeb({ reduceMotion: true });

/** What the screen asks of the session, as the test session answers it. */
type Session = typeof testAuth & {
  verifyEmailCode: (code: string) => Promise<string | null>;
  resendVerificationCode: () => Promise<string | null>;
  changePendingEmail: (email: string) => Promise<string | null>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<{ ok: true; graceDays: number } | { ok: false; message: string }>;
};

function unconfirmed(over: Partial<Session> = {}): Session {
  const session = testAuth as Session;
  session.client = fakeClient();
  session.user = { id: 'me', username: 'rojda', email: 'rojda@exmaple.com', displayName: null, profilePhotoUrl: null, emailVerified: false };
  session.verifyEmailCode = vi.fn(async () => null);
  session.resendVerificationCode = vi.fn(async () => null);
  session.changePendingEmail = vi.fn(async (email: string) => {
    session.user = { ...session.user, email };
    return null;
  });
  session.logout = vi.fn(async () => undefined);
  session.deleteAccount = vi.fn(async () => ({ ok: true as const, graceDays: 0 }));
  Object.assign(session, over);
  return session;
}

const type = (code: string): void => {
  fireEvent.change(screen.getByTestId('code'), { target: { value: code } });
};

afterEach(() => {
  cleanup();
  forgetReach();
  forgetCodeSent();
  vi.restoreAllMocks();
});

describe('confirming an address', () => {
  it('is asked the way the rest of signing up is: Hevalo says what happened, over one question', () => {
    unconfirmed();
    noteCodeSent();
    renderWithProviders(<VerifyEmailScreen />);
    expect(screen.getByText('I sent a code to your email. Type it in and we’re off!')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Confirm your email' })).toBeTruthy();
    // The address as typed, and how long each thing lasts.
    expect(screen.getByText('rojda@exmaple.com')).toBeTruthy();
    expect(screen.getByText(/The code expires 15 minutes after it was sent\. A sign-up that isn’t confirmed within 7 days is removed\./)).toBeTruthy();
    // One question, so no step count.
    expect(screen.queryByTestId('step-progress')).toBeNull();
  });

  it('greets someone signing in later without claiming a code was just sent, and points to a new one', () => {
    unconfirmed();
    noteCodeSent(Date.now() - 16 * 60_000);
    renderWithProviders(<VerifyEmailScreen />);
    expect(screen.getByText('Welcome back! Type the code from your email. If it has expired, send yourself a new one below.')).toBeTruthy();
    expect(screen.queryByText('I sent a code to your email. Type it in and we’re off!')).toBeNull();
  });

  it('takes a wrong code’s line away once a new code is on its way', async () => {
    const session = unconfirmed({ verifyEmailCode: vi.fn(async () => 'That code isn’t right.') });
    renderWithProviders(<VerifyEmailScreen />);
    type('111111');
    expect(await screen.findByText('That code isn’t right.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('resend'));
    await waitFor(() => expect(session.resendVerificationCode).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('We sent a new code. It can take a minute to arrive.')).toBeTruthy();
    expect(screen.queryByText('That code isn’t right.')).toBeNull();
  });

  it('answers the tap for a new code at once, and lets it be asked again if it could not be sent', async () => {
    let answer: (refusal: string | null) => void = () => undefined;
    const session = unconfirmed({ resendVerificationCode: vi.fn(() => new Promise<string | null>((resolve) => (answer = resolve))) });
    renderWithProviders(<VerifyEmailScreen />);
    const again = screen.getByTestId('resend');
    fireEvent.click(again);
    expect(again.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(again);
    expect(session.resendVerificationCode).toHaveBeenCalledTimes(1);
    await act(async () => answer('It could not be sent.'));
    expect(screen.getByText('It could not be sent.')).toBeTruthy();
    expect(again.getAttribute('aria-disabled')).not.toBe('true');
  });

  it('opens the address question without the code’s refusal', async () => {
    unconfirmed({ verifyEmailCode: vi.fn(async () => 'That code has expired.') });
    renderWithProviders(<VerifyEmailScreen />);
    type('111111');
    expect(await screen.findByText('That code has expired.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('change-address'));
    expect(await screen.findByRole('heading', { name: 'What’s your email?' })).toBeTruthy();
    expect(screen.queryByText('That code has expired.')).toBeNull();
  });

  it('carries the sign-up’s dots on as their last one straight after signing up, and only that once', () => {
    unconfirmed();
    holdJourney({ before: 14, count: 15 }, 'code');
    renderWithProviders(<VerifyEmailScreen />);
    const dots = screen.getByTestId('step-progress');
    expect(dots.getAttribute('aria-valuenow')).toBe('15');
    expect(dots.getAttribute('aria-valuemax')).toBe('15');
    expect(heldJourney('code')).toBeUndefined();
  });

  it('sends the code as its last digit lands, without the button', async () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    type('48213');
    expect(session.verifyEmailCode).not.toHaveBeenCalled();
    type('482137');
    await waitFor(() => expect(session.verifyEmailCode).toHaveBeenCalledWith('482137'));
    expect(session.verifyEmailCode).toHaveBeenCalledTimes(1);
  });

  it('keeps to digits, and to six of them', async () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    type('48-21 37 99');
    await waitFor(() => expect(session.verifyEmailCode).toHaveBeenCalledWith('482137'));
  });

  it('reads the digits an Arabic or a Soranî keyboard types, and a code pasted with the sentence around it', async () => {
    const session = unconfirmed({ verifyEmailCode: vi.fn(async () => 'That code isn’t right.') });
    renderWithProviders(<VerifyEmailScreen />);
    type('٤٨٢۱۳۷');
    await waitFor(() => expect(session.verifyEmailCode).toHaveBeenCalledWith('482137'));
    await screen.findByText('That code isn’t right.');
    type('Your Hevalo code is 913 550');
    await waitFor(() => expect(session.verifyEmailCode).toHaveBeenLastCalledWith('913550'));
  });

  it('leaves the field switched on while the code is checked, so the keyboard is there for another try', async () => {
    let answer: (said: string) => void = () => undefined;
    unconfirmed({ verifyEmailCode: vi.fn(() => new Promise<string>((done) => (answer = done))) });
    renderWithProviders(<VerifyEmailScreen />);
    type('111111');
    const field = screen.getByTestId('code') as HTMLInputElement;
    expect([field.readOnly, field.disabled]).toEqual([false, false]);
    // Nothing typed meanwhile is taken.
    type('11111');
    expect(field.value).toBe('111111');
    await act(async () => answer('That code isn’t right.'));
    expect(field.value).toBe('');
  });

  it('says a wrong code is wrong under the boxes, with Hevalo’s second look, and clears it to be typed again', async () => {
    const session = unconfirmed({ verifyEmailCode: vi.fn(async () => 'That code isn’t right.') });
    renderWithProviders(<VerifyEmailScreen />);
    type('111111');
    expect(await screen.findByText('That code isn’t right.')).toBeTruthy();
    expect(screen.getByText('Hmm, have another look at that one.')).toBeTruthy();
    expect((screen.getByTestId('code') as HTMLInputElement).value).toBe('');
    // The next complete code is sent again.
    type('482137');
    await waitFor(() => expect(session.verifyEmailCode).toHaveBeenCalledTimes(2));
  });

  it('asks for all six digits when the button is pressed early, and sends nothing', async () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    type('482');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm email' }));
    expect(await screen.findByText('Enter the 6-digit code from your email')).toBeTruthy();
    expect(session.verifyEmailCode).not.toHaveBeenCalled();
  });

  it('sends a new code, says so, and waits before offering another', async () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByTestId('resend'));
    await waitFor(() => expect(session.resendVerificationCode).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('We sent a new code. It can take a minute to arrive.')).toBeTruthy();
    expect(screen.getByTestId('resend').textContent).toMatch(/send a new code \(\d+s\)/);
    fireEvent.click(screen.getByTestId('resend'));
    expect(session.resendVerificationCode).toHaveBeenCalledTimes(1);
  });

  // A reach lost during the wait would be cut off at the footer's edge when it came back.
  it('keeps the same reach while it waits to offer another code', async () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    expect(reachOf('resend')).toEqual({ top: 2, bottom: 2, left: 0, right: 0 });
    fireEvent.click(screen.getByTestId('resend'));
    await waitFor(() => expect(session.resendVerificationCode).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('We sent a new code. It can take a minute to arrive.')).toBeTruthy();
    expect(screen.getByTestId('resend').getAttribute('aria-disabled')).toBe('true');
    expect(reachOf('resend')).toEqual({ top: 2, bottom: 2, left: 0, right: 0 });
  });

  // The bold words alone were a 22-point target in the middle of a line.
  it('makes the whole sentence the button that sends a new code, and names it by what it does', () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    const button = screen.getByRole('button', { name: 'send a new code' });
    expect(button.textContent).toMatch(/^Didn’t get it\?.*send a new code\.$/);
    fireEvent.click(button);
    expect(session.resendVerificationCode).toHaveBeenCalledTimes(1);
  });

  it('shows the whole address the code went to, on a second line where it is long', () => {
    unconfirmed({});
    testAuth.user = { ...testAuth.user, email: 'a.very.long.address.for.a.narrow.phone@example.org' };
    renderWithProviders(<VerifyEmailScreen />);
    const address = screen.getByText('a.very.long.address.for.a.narrow.phone@example.org');
    // A single line would be nowrap with an ellipsis.
    expect(getComputedStyle(address).whiteSpace).not.toBe('nowrap');
  });

  it('says so when no more emails can be sent today', async () => {
    unconfirmed({ resendVerificationCode: vi.fn(async () => 'Too many emails for today.') });
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByTestId('resend'));
    expect(await screen.findByText('Too many emails for today.')).toBeTruthy();
  });
});

describe('a mistyped address', () => {
  it('is put right in place: the address is the way in, and the code goes to the new one', async () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    // The field appears only once asked for.
    expect(screen.queryByTestId('new-address')).toBeNull();
    fireEvent.click(screen.getByTestId('change-address'));
    expect(await screen.findByRole('heading', { name: 'What’s your email?' })).toBeTruthy();
    expect(screen.getByText('No problem. Where should I send it?')).toBeTruthy();
    fireEvent.change(screen.getByTestId('new-address'), { target: { value: ' rojda@example.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send the code there' }));

    await waitFor(() => expect(session.changePendingEmail).toHaveBeenCalledWith('rojda@example.com'));
    // Back at the code, now on its way to the new address.
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeTruthy();
    expect(screen.getByText('We sent a code to your new address.')).toBeTruthy();
    expect(screen.queryByTestId('new-address')).toBeNull();
  });

  it('sends the code to the address meant when a second slip is put right with a tap', async () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByTestId('change-address'));
    fireEvent.change(await screen.findByTestId('new-address'), { target: { value: 'rojda@hotmial.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send the code there' }));
    fireEvent.click(await screen.findByTestId('email-meant'));
    await waitFor(() => expect(session.changePendingEmail).toHaveBeenCalledWith('rojda@hotmail.com'));
    expect(session.changePendingEmail).toHaveBeenCalledTimes(1);
  });

  it('stays on the question and says why when the address cannot be used', async () => {
    unconfirmed({ changePendingEmail: vi.fn(async () => 'That address can’t be used.') });
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByTestId('change-address'));
    fireEvent.change(await screen.findByTestId('new-address'), { target: { value: 'taken@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send the code there' }));
    expect(await screen.findByText('That address can’t be used.')).toBeTruthy();
    expect(screen.getByTestId('new-address')).toBeTruthy();
  });

  it('can be backed out of, to the code as it was', async () => {
    unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByTestId('change-address'));
    fireEvent.click(await screen.findByTestId('step-back'));
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeTruthy();
    expect(screen.getByText('rojda@exmaple.com')).toBeTruthy();
  });
});

describe('leaving instead', () => {
  it('offers to delete the sign-up, and says it goes at once rather than in fourteen days', async () => {
    const session = unconfirmed();
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByTestId('delete-account'));
    expect(await screen.findByText('Your sign-up will be deleted straight away. This can’t be undone.')).toBeTruthy();
    // A tap is not a hold: nothing is deleted, and nothing is said over the screen.
    fireEvent.click(screen.getByRole('button', { name: 'Hold to delete my account' }));
    expect(session.deleteAccount).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('says a refused deletion in the sheet with a shake, and keeps the sheet for another try', async () => {
    const session = unconfirmed({ deleteAccount: vi.fn(async () => ({ ok: false as const, message: 'Hevalo couldn’t be reached.' })) });
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByTestId('delete-account'));
    await screen.findByTestId('delete-account-sheet');
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Hold to delete my account' }));
    expect((await screen.findByTestId('delete-account-error')).textContent).toContain('Hevalo couldn’t be reached.');
    expect(session.deleteAccount).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Hold to delete my account' })).toBeTruthy();
  });

  it('signs out to start over', () => {
    const session = unconfirmed();
    renderWithProviders(<VerifyEmailScreen />);
    fireEvent.click(screen.getByText('Sign out and start over'));
    expect(session.logout).toHaveBeenCalledTimes(1);
  });
});
