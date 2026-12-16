// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
// The phone's own view, not the stand-in every other test gets.
vi.mock('./ChallengeView', async () => await vi.importActual('./ChallengeView'));
import { act, cleanup, render, screen } from '@testing-library/react';
import { I18nProvider } from '../../i18n/I18nContext';
import { CHALLENGE_PAGE } from './page';
import { mayLoad, pageFails, pageSays, pageShown } from './testing/webview';
import { useChallenge, type Challenge } from './useChallenge';

/*
 * The check out of sight: the page it opens, what it hears from that page and from nowhere else, the tick box it
 * shows only when asked, and the token a step waits for.
 */

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

let challenge: Challenge;
function Probe({ dark = true }: { dark?: boolean }) {
  challenge = useChallenge('signup', { dark });
  return <>{challenge.view}</>;
}

function open(dark?: boolean) {
  render(
    <I18nProvider>
      <Probe dark={dark} />
    </I18nProvider>,
  );
}

describe('the human check on the phone', () => {
  it('opens its page out of sight, in the sheet’s scheme', () => {
    open();
    expect(challenge.present).toBe(true);
    expect(pageShown()).toBe(`${CHALLENGE_PAGE}?action=signup&l=en&theme=dark`);
    expect(screen.getByTestId('challenge').getAttribute('aria-hidden')).toBe('true');
  });

  it('hands the page’s token to the step, once it arrives', async () => {
    open();
    const waited = challenge.token();
    act(() => pageSays({ kind: 'token', token: 'pass-1' }));
    await expect(waited).resolves.toBe('pass-1');
    // Already there for the next ask.
    await expect(challenge.token()).resolves.toBe('pass-1');
  });

  it('hears nothing from another page', async () => {
    vi.useFakeTimers();
    open();
    const waited = challenge.token();
    act(() => pageSays({ kind: 'token', token: 'forged' }, 'https://example.com/challenge?action=signup'));
    act(() => vi.advanceTimersByTime(15_000));
    await expect(waited).resolves.toBeNull();
  });

  it('keeps its page: a link in the tick box does not take the view away', () => {
    open();
    expect(mayLoad(`${CHALLENGE_PAGE}?action=signup`)).toBe(true);
    expect(mayLoad('https://example.com/elsewhere')).toBe(false);
    // The check draws its tick box in a frame of its own.
    expect(mayLoad('https://frames.example.com/box', false)).toBe(true);
  });

  it('shows the tick box only while it asks for a tap, and waits longer then', async () => {
    vi.useFakeTimers();
    open();
    const waited = challenge.token();
    act(() => pageSays({ kind: 'ask' }));
    expect(screen.getByTestId('challenge').getAttribute('aria-hidden')).toBeNull();
    // Past the usual wait, a person may still be ticking.
    act(() => vi.advanceTimersByTime(20_000));
    act(() => pageSays({ kind: 'asked' }));
    act(() => pageSays({ kind: 'token', token: 'ticked' }));
    await expect(waited).resolves.toBe('ticked');
    expect(screen.getByTestId('challenge').getAttribute('aria-hidden')).toBe('true');
  });

  it('answers at once, with nothing, when the page cannot load', async () => {
    open();
    act(() => pageFails());
    expect(challenge.failed).toBe(true);
    await expect(challenge.token()).resolves.toBeNull();
  });

  it('starts a fresh page once a token is spent', async () => {
    vi.useFakeTimers();
    open();
    act(() => pageSays({ kind: 'token', token: 'used' }));
    act(() => challenge.spend());
    const waited = challenge.token();
    act(() => pageSays({ kind: 'token', token: 'fresh' }));
    await expect(waited).resolves.toBe('fresh');
  });

  it('forgets a token that ran out', async () => {
    vi.useFakeTimers();
    open();
    act(() => pageSays({ kind: 'token', token: 'old' }));
    act(() => pageSays({ kind: 'expired' }));
    const waited = challenge.token();
    act(() => vi.advanceTimersByTime(15_000));
    await expect(waited).resolves.toBeNull();
  });

  it('follows a light screen', () => {
    open(false);
    expect(pageShown()).toContain('theme=light');
  });
});
