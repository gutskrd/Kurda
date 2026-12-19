// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-clipboard', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('./AuthContext', () => import('../reports/testing/auth'));
// The check's own page has its tests (challenge/useChallenge.test.tsx); here it hands over a pass at once.
const held = vi.hoisted(() => ({ shown: null as null | (() => Promise<boolean>), spend: vi.fn(), token: async () => 'pass' }));
vi.mock('./challenge/useChallenge', () => ({
  useChallenge: () => ({ view: null, token: held.token, spend: held.spend, failed: false, present: true }),
}));
vi.mock('../api/client', async (actual) => ({
  ...(await actual<typeof import('../api/client')>()),
  onHumanCheck: (handler: () => Promise<boolean>) => {
    held.shown = handler;
    return () => undefined;
  },
}));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { HumanCheck } from './HumanCheck';

patchReactNativeWeb({ reduceMotion: true });
Object.defineProperty(window, 'visualViewport', { value: { height: 800, width: 390, scale: 1 }, configurable: true });
window.dispatchEvent(new Event('resize'));

afterEach(() => {
  cleanup();
  testAuth.client = fakeClient();
  held.spend.mockReset();
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

/** Asks for the check as a refused lesson start would; `passed` settles with whether it was passed. */
async function ask(): Promise<{ passed: Promise<boolean> }> {
  let passed: Promise<boolean> = Promise.resolve(false);
  await act(async () => {
    passed = held.shown!();
  });
  // Wrapped, since an async function handing back a promise would wait for it to settle.
  return { passed };
}

describe('the short check before a lesson', () => {
  it('runs the check, tells the server, and lets the lesson start', async () => {
    const client = fakeClient({ 'POST /antibot/challenge': ok({ required: false }) });
    testAuth.client = client;
    renderWithProviders(<HumanCheck />);
    const { passed } = await ask();
    await settle();
    expect(await passed).toBe(true);
    expect(client.calls).toContainEqual({ method: 'POST', path: '/antibot/challenge', body: { captchaToken: 'pass' } });
    expect(held.spend).toHaveBeenCalled();
  });

  it('says when the check did not go through and tries again on request', async () => {
    let tries = 0;
    testAuth.client = fakeClient({
      'POST /antibot/challenge': () => Promise.resolve(++tries === 1 ? fail({ status: 403, kind: 'client', code: 'CHALLENGE_FAILED' }) : ok({ required: false })),
    });
    renderWithProviders(<HumanCheck />);
    const { passed } = await ask();
    await settle();
    expect(screen.getByText('The safety check didn’t go through. Check your connection, then try again.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('human-check-retry'));
    await settle();
    expect(await passed).toBe(true);
    expect(tries).toBe(2);
  });

  it('answers that it was not passed when closed', async () => {
    testAuth.client = fakeClient({ 'POST /antibot/challenge': () => new Promise(() => undefined) });
    renderWithProviders(<HumanCheck />);
    const { passed } = await ask();
    await settle();
    expect(screen.getByText('Checking…')).toBeTruthy();
    fireEvent.click(screen.getByTestId('human-check-cancel'));
    expect(await passed).toBe(false);
  });
});
