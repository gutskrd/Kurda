// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('./storeReview', () => ({ requestStoreReview: vi.fn(async () => true) }));
// The host reads the app's navigation from this context; a test hands it a fake one.
vi.mock('@react-navigation/native', async () => {
  const { createContext } = await import('react');
  return { NavigationContainerRefContext: createContext<unknown>(undefined) };
});
// Every control noted as it is drawn, so its reach can be read.
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { Linking, Platform } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { RatingBox } from './RatingBox';
import { APP_FEEDBACK_DELAY_MS } from '@kurda/shared';
import { setCelebrating } from '../badges/calm';
import { GameFeedbackHost, STORE_PROMPT_DELAY_MS } from './GameFeedbackHost';
import { FeedbackSettingsRows } from './FeedbackSettings';
import { fadeOut } from '../testing/sheets';
import { leftResults, reportGameFinished } from './gameFinished';
import { FeedbackSession } from './session';
import { requestStoreReview } from './storeReview';
import { APP_VERSION } from './appInfo';
import { forgetKept } from '../api/kept';
import { DARK, LIGHT } from '../theme/palette';
import { ReachGroup } from '../theme/Pressable';
import { forgetReach, reachLimitOf, reachOf } from '../testing/reach';

patchReactNativeWeb({ reduceMotion: true });

const STATE = `GET /me/app-feedback/state?platform=web&appVersion=${APP_VERSION}`;

beforeEach(() => {
  testAuth.user = { ...testAuth.user, id: 'me' };
  vi.mocked(requestStoreReview).mockClear();
});
afterEach(() => {
  cleanup();
  forgetReach();
  forgetKept();
});

describe('RatingBox, as a choice is marked', () => {
  // A rating given is a choice, so violet; gold is kept for what is earned.
  it('fills the chosen stars and marks a chosen topic in the ink, leaving the accent to Send alone', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<RatingBox source="settings" onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    const star = screen.getByRole('radio', { name: '1 star' }).querySelector('svg')!.outerHTML.toLowerCase();
    expect([LIGHT.primary, DARK.primary].some((ink) => star.includes(ink.toLowerCase()))).toBe(true);
    expect([LIGHT.accent, DARK.accent].some((violet) => star.includes(violet.toLowerCase()))).toBe(false);
    const bugs = screen.getByRole('checkbox', { name: 'Bugs' });
    fireEvent.click(bugs);
    expect(bugs.getAttribute('aria-checked')).toBe('true');
    // A chosen chip is the ink, never the main button's violet.
    const send = getComputedStyle(screen.getByRole('button', { name: 'Send' }).firstElementChild as HTMLElement).backgroundColor;
    expect(getComputedStyle(bugs).backgroundColor).not.toBe(send);
  });
});

describe('RatingBox after a first game', () => {
  it('asks under three stars what could be better, and sends the stars, the chips and the words', async () => {
    const client = fakeClient({ 'POST /me/app-feedback': ok({ id: 'f1' }) });
    testAuth.client = client;
    const onClose = vi.fn();
    renderWithProviders(<RatingBox source="first_game" onClose={onClose} />);

    expect(screen.getByText('How are you enjoying Hevalo?')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: '2 stars' }));
    expect(screen.getByRole('radio', { name: '2 stars' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Thanks for telling us. What could be better?')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bugs' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Too hard' }));
    fireEvent.change(screen.getByLabelText('What could be better?'), { target: { value: '  The race froze  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Thank you. We read every message.')).toBeTruthy();
    expect(client.calls[0]).toMatchObject({
      method: 'POST',
      path: '/me/app-feedback',
      body: {
        stars: 2,
        categories: ['bugs', 'too_hard'],
        comment: 'The race froze',
        source: 'first_game',
        platform: 'web',
        appVersion: APP_VERSION,
        locale: 'en',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledWith('answered');
  });

  it('thanks three stars and up, with an optional “what do you love?”, and no store link anywhere', async () => {
    const client = fakeClient({ 'POST /me/app-feedback': ok({ id: 'f2' }) });
    testAuth.client = client;
    renderWithProviders(<RatingBox source="first_game" onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    expect(screen.getByText('Thank you!')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Bugs' })).toBeNull();
    expect(screen.getByLabelText('What do you love?')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/store|App Store|Google Play/i);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await screen.findByText('Thank you. We read every message.');
    expect(client.calls[0]?.body).toEqual({ stars: 4, source: 'first_game', platform: 'web', appVersion: APP_VERSION, locale: 'en' });
  });

  it('asks each question once: a label that stays, never repeated by the line above it or the placeholder', () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<RatingBox source="first_game" onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: '2 stars' }));
    // The thank-you line already asks; the box keeps its name for a screen reader only.
    expect(screen.queryByText('What could be better?')).toBeNull();
    expect(screen.getByLabelText('What could be better?').getAttribute('placeholder')).toBe('Tell us more (optional)');
    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    expect(screen.getAllByText('What do you love?')).toHaveLength(1);
    expect(screen.getByLabelText('What do you love?').getAttribute('placeholder')).toBe('Tell us more (optional)');
  });

  it('keeps chips picked under three out of a happy answer changed to five', async () => {
    const client = fakeClient({ 'POST /me/app-feedback': ok({ id: 'f3' }) });
    testAuth.client = client;
    renderWithProviders(<RatingBox source="first_game" onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: '1 star' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lessons' }));
    fireEvent.click(screen.getByRole('radio', { name: '5 stars' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await screen.findByText('Thank you. We read every message.');
    expect(client.calls[0]?.body).not.toHaveProperty('categories');
  });

  it('closes on “Not now” and tells the server it was shown', async () => {
    const client = fakeClient({ 'POST /me/app-feedback/dismiss': ok({ ok: true }) });
    testAuth.client = client;
    const onClose = vi.fn();
    renderWithProviders(<RatingBox source="first_game" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onClose).toHaveBeenCalledWith('dismissed');
    expect(client.calls.map((c) => c.path)).toEqual(['/me/app-feedback/dismiss']);
  });

  it('sends stars already tapped when “Not now” closes it, rather than throwing them away', () => {
    const client = fakeClient({ 'POST /me/app-feedback': ok({ id: 'f5' }) });
    testAuth.client = client;
    const onClose = vi.fn();
    renderWithProviders(<RatingBox source="first_game" onClose={onClose} />);
    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onClose).toHaveBeenCalledWith('dismissed');
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0]).toMatchObject({ path: '/me/app-feedback', body: { stars: 4, source: 'first_game' } });
  });

  it('thanks for the stars, and asks nothing more', async () => {
    testAuth.client = fakeClient({ 'POST /me/app-feedback': ok({ id: 'f6' }) });
    renderWithProviders(<RatingBox source="first_game" onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: '1 star' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Thank you. We read every message.');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  });

  it('says what went wrong when sending fails, and keeps what was written', async () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<RatingBox source="first_game" onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: '2 stars' }));
    fireEvent.change(screen.getByLabelText('What could be better?'), { target: { value: 'slow' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.queryByText('Thank you. We read every message.')).toBeNull());
    expect((screen.getByLabelText('What could be better?') as HTMLTextAreaElement).value).toBe('slow');
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  });
});

describe('Send feedback from Settings', () => {
  it('still has the words begun when it is opened again, until they are sent', async () => {
    testAuth.client = fakeClient({ 'POST /me/app-feedback': ok({ id: 'f5' }) });
    const words = (): HTMLTextAreaElement => screen.getByRole<HTMLTextAreaElement>('textbox');
    const first = renderWithProviders(<RatingBox source="settings" onClose={() => undefined} />);
    fireEvent.change(words(), { target: { value: 'More poems, please' } });
    first.unmount();
    const second = renderWithProviders(<RatingBox source="settings" onClose={() => undefined} />);
    expect(words().value).toBe('More poems, please');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Thank you. We read every message.');
    second.unmount();
    renderWithProviders(<RatingBox source="settings" onClose={() => undefined} />);
    expect(words().value).toBe('');
  });

  it('is the same form, all at once, with the stars optional', async () => {
    const client = fakeClient({ 'POST /me/app-feedback': ok({ id: 'f4' }) });
    testAuth.client = client;
    renderWithProviders(<FeedbackSettingsRows os="ios" />);
    // No store address in app.json yet, so no "Rate Hevalo".
    expect(screen.queryByRole('button', { name: 'Rate Hevalo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    expect(await screen.findByRole('checkbox', { name: 'Stories' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stories' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Thank you. We read every message.');
    expect(client.calls[0]?.body).toMatchObject({ categories: ['stories'], source: 'settings' });
    expect(client.calls[0]?.body).not.toHaveProperty('stars');
  });

  it('starts its sheet afresh from the settings’ own groups, with a close that reaches past every edge', async () => {
    testAuth.client = fakeClient();
    // The settings list's rows, as tightly grouped as a list can be: nothing of that reaches the sheet.
    renderWithProviders(
      <ReachGroup gap={0} rowGap={0}>
        <FeedbackSettingsRows os="ios" />
      </ReachGroup>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    await screen.findByRole('checkbox', { name: 'Stories' });
    expect(reachLimitOf('Close')).toBeNull();
    // 44 and alone at the top of the sheet: 8 past every edge.
    expect(reachOf('Close')).toEqual({ top: 8, bottom: 8, left: 8, right: 8 });
  });

  it('opens the store page at its reviews once the address exists', async () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<FeedbackSettingsRows os="ios" storeUrls={{ ios: 'https://apps.apple.com/app/id1' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rate Hevalo' }));
    expect(open).toHaveBeenCalledWith('https://apps.apple.com/app/id1?action=write-review');
    open.mockRestore();
  });
});

/*
 * The host asks the server, then waits: the box shortly into the results, the store prompt a little later. Tests
 * advance the clock rather than sleep, and check "never opens" well past the moment it would have.
 */
describe('GameFeedbackHost', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  /** A game ends, and the server's answer (a promise, not on the clock) comes back. */
  const finished = async (finish: Parameters<typeof reportGameFinished>[0]) => {
    act(() => reportGameFinished(finish));
    await act(async () => undefined);
  };
  const after = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  it('opens the box a moment after the first finished game, over the results', async () => {
    testAuth.client = fakeClient({ [STATE]: ok({ shouldPrompt: true, storeReviewEligible: false }) });
    const session = new FeedbackSession();
    renderWithProviders(<GameFeedbackHost session={session} />);
    await finished({ moment: 'won' });
    after(APP_FEEDBACK_DELAY_MS - 1);
    expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
    after(1);
    expect(screen.getByText('How are you enjoying Hevalo?')).toBeTruthy();
    expect(session.boxShown).toBe(true);
    // A second game this session does not open it again.
    await finished({ moment: 'won' });
    after(APP_FEEDBACK_DELAY_MS);
    expect(screen.getAllByText('How are you enjoying Hevalo?')).toHaveLength(1);
  });

  it('waits while a win or a badge has its moment, and comes a moment after it', async () => {
    testAuth.client = fakeClient({ [STATE]: ok({ shouldPrompt: true, storeReviewEligible: false }) });
    renderWithProviders(<GameFeedbackHost session={new FeedbackSession()} />);
    setCelebrating(true);
    await finished({ moment: 'won' });
    after(APP_FEEDBACK_DELAY_MS * 4);
    expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
    act(() => setCelebrating(false));
    after(APP_FEEDBACK_DELAY_MS - 1);
    expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
    after(1);
    expect(screen.getByText('How are you enjoying Hevalo?')).toBeTruthy();
  });

  it('closes when the player leaves the results, and never opens on a screen they already left', async () => {
    testAuth.client = fakeClient({ [STATE]: ok({ shouldPrompt: true, storeReviewEligible: false }) });
    let route = 'race-1';
    const listeners = new Set<() => void>();
    const nav = {
      isReady: () => true,
      getCurrentRoute: () => ({ key: route }),
      addListener: (_: 'state', l: () => void) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    };
    const go = (key: string) =>
      act(() => {
        route = key;
        for (const l of listeners) l();
      });
    const session = new FeedbackSession();
    renderWithProviders(
      <NavigationContainerRefContext.Provider value={nav as never}>
        <GameFeedbackHost session={session} />
      </NavigationContainerRefContext.Provider>,
    );
    await finished({ moment: 'won' });
    after(APP_FEEDBACK_DELAY_MS);
    expect(screen.getByText('How are you enjoying Hevalo?')).toBeTruthy();
    go('play-tab');
    fadeOut('rating-box');
    expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
    // Unanswered, so the server is not told; this session does not offer it again.
    expect(session.boxShown).toBe(true);

    // A player who left before it appeared never sees it, and a later game may offer it.
    const later = new FeedbackSession();
    cleanup();
    route = 'race-2';
    renderWithProviders(
      <NavigationContainerRefContext.Provider value={nav as never}>
        <GameFeedbackHost session={later} />
      </NavigationContainerRefContext.Provider>,
    );
    act(() => reportGameFinished({ moment: 'won' }));
    go('home');
    await act(async () => undefined);
    after(APP_FEEDBACK_DELAY_MS * 2);
    expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
    expect(later.boxShown).toBe(false);
  });

  it('closes when a new game starts on the same screen', async () => {
    testAuth.client = fakeClient({ [STATE]: ok({ shouldPrompt: true, storeReviewEligible: false }) });
    renderWithProviders(<GameFeedbackHost session={new FeedbackSession()} />);
    await finished({ moment: 'other' });
    after(APP_FEEDBACK_DELAY_MS);
    expect(screen.getByText('How are you enjoying Hevalo?')).toBeTruthy();
    act(() => leftResults());
    fadeOut('rating-box');
    expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
  });

  it('never opens it after a game given up', async () => {
    const client = fakeClient({ [STATE]: ok({ shouldPrompt: true, storeReviewEligible: false }) });
    testAuth.client = client;
    const session = new FeedbackSession();
    renderWithProviders(<GameFeedbackHost session={session} />);
    await finished({ moment: 'other', gaveUp: true });
    expect(client.calls).toHaveLength(1);
    after(APP_FEEDBACK_DELAY_MS * 2);
    expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
    expect(session.boxShown).toBe(false);
  });

  it('asks for the system’s store prompt after a win on a phone, when the API allows it, and records it', async () => {
    const os = Platform.OS;
    (Platform as { OS: string }).OS = 'ios';
    try {
      const client = fakeClient({
        [`GET /me/app-feedback/state?platform=ios&appVersion=${APP_VERSION}`]: ok({ shouldPrompt: false, storeReviewEligible: true }),
        'POST /me/store-review/prompted': ok({ ok: true }),
      });
      testAuth.client = client;
      const session = new FeedbackSession();
      renderWithProviders(<GameFeedbackHost session={session} />);
      await finished({ moment: 'won' });
      after(STORE_PROMPT_DELAY_MS - 1);
      expect(requestStoreReview).not.toHaveBeenCalled();
      after(1);
      expect(requestStoreReview).toHaveBeenCalledOnce();
      // The system says it asked (a promise), and the server is told.
      await act(async () => undefined);
      expect(client.calls.map((c) => c.path)).toContain('/me/store-review/prompted');
      expect(client.calls.find((c) => c.path === '/me/store-review/prompted')?.body).toEqual({ appVersion: APP_VERSION });
      // And never the box in the same session.
      expect(session.storeAsked).toBe(true);
      expect(screen.queryByText('How are you enjoying Hevalo?')).toBeNull();
    } finally {
      (Platform as { OS: string }).OS = os;
    }
  });
});
