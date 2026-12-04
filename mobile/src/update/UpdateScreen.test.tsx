// @vitest-environment jsdom
/**
 * Asking people to update the app: the update screen while the server says this version is too old, gone once it no
 * longer is; the offer of a newer version once a launch, never over a lesson, resting a week after "Not now".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { AppState, Linking } from 'react-native';
import { UPDATE_OFFER_AGAIN_DAYS, type AppUpdate } from '@kurda/shared';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { TRANSLATIONS } from '../i18n/translations';
import { noteCurrentRoute } from '../navigation/currentRoute';
import { currentAppUpdate, mayOffer, noteAppUpdate, noteStatusUpdate, onUpdateLifted, snoozeOffer } from './appUpdate';
import { UpdateHost } from './UpdateScreen';

patchReactNativeWeb();

const en = TRANSLATIONS.en;
const DAY_MS = 86_400_000;

beforeEach(() => {
  globalThis.localStorage?.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  noteAppUpdate(null);
  noteCurrentRoute(undefined);
});

/** A client whose `GET /status` answers each of `updates` in turn, then the last one again. */
function statusSays(...updates: Array<AppUpdate | null>): ReturnType<typeof fakeClient> {
  const answers = [...updates];
  const client = fakeClient({ 'GET /status': () => ok({ maintenance: null, update: answers.length > 1 ? answers.shift() : answers[0] }) });
  testAuth.client = client;
  return client;
}

/** Captures the app-state listener so a test can bring the app back to the front. */
function appState(): (state: string) => void {
  const listeners: Array<(state: string) => void> = [];
  vi.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, cb: (state: string) => void) => {
    listeners.push(cb);
    return { remove: () => undefined };
  }) as unknown as typeof AppState.addEventListener);
  return (state) => act(() => listeners.forEach((cb) => cb(state)));
}

describe('what the server said about updating', () => {
  it('tells everything waiting on a required update when it is lifted, and only then', () => {
    const lifted = vi.fn();
    const stop = onUpdateLifted(lifted);
    noteAppUpdate({ required: false, latest: '1.5.0' });
    noteAppUpdate({ required: true, latest: '1.5.0' });
    expect(lifted).not.toHaveBeenCalled();
    noteAppUpdate({ required: false, latest: '1.5.0' });
    expect(lifted).toHaveBeenCalledOnce();
    stop();
  });

  it('changes nothing on a status answer that says nothing of updates', () => {
    noteAppUpdate({ required: true, latest: '1.5.0' });
    noteStatusUpdate({ maintenance: null });
    expect(currentAppUpdate()).toEqual({ required: true, latest: '1.5.0' });
    noteStatusUpdate({ maintenance: null, update: null });
    expect(currentAppUpdate()).toBeNull();
  });

  it('rests the offer of one version for a week after “Not now”, and offers a newer one at once', async () => {
    const now = Date.UTC(2026, 11, 4);
    expect(await mayOffer('1.5.0', now)).toBe(true);
    await snoozeOffer('1.5.0', now);
    expect(await mayOffer('1.5.0', now + DAY_MS)).toBe(false);
    expect(await mayOffer('1.6.0', now + DAY_MS)).toBe(true);
    expect(await mayOffer('1.5.0', now + UPDATE_OFFER_AGAIN_DAYS * DAY_MS)).toBe(true);
  });

  it('reads a damaged note as never asked', async () => {
    globalThis.localStorage.setItem('hevalo_update_offer_v1', '{not json');
    expect(await mayOffer('1.5.0')).toBe(true);
  });
});

describe('the update screen', () => {
  it('is not there when the app is up to date', async () => {
    const client = statusSays(null);
    renderWithProviders(<UpdateHost />);
    await waitFor(() => expect(client.calls.some((c) => c.path === '/status')).toBe(true));
    expect(screen.queryByTestId('update-required')).toBeNull();
    expect(screen.queryByTestId('update-offer')).toBeNull();
  });

  it('covers the app when this version is too old, and its one button goes to the store', async () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    statusSays({ required: true, latest: '1.5.0' });
    renderWithProviders(<UpdateHost />);
    expect(await screen.findByTestId('update-required')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toBe(en['update.required.title']);
    expect(screen.getByText(en['update.required.body'])).toBeTruthy();
    expect(screen.getByText(/· Newest 1\.5\.0$/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('update-now'));
    // The web preview has no store page, so it goes to the website.
    expect(open).toHaveBeenCalledWith('https://hevalo.app');
  });

  it('asks again each time the app comes back, and goes once the update is no longer required', async () => {
    const foreground = appState();
    const client = statusSays({ required: true, latest: '1.5.0' }, { required: true, latest: '1.5.0' }, null);
    renderWithProviders(<UpdateHost />);
    expect(await screen.findByTestId('update-required')).toBeTruthy();
    foreground('active');
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/status')).toHaveLength(2));
    expect(screen.getByTestId('update-required')).toBeTruthy();
    foreground('active');
    await waitFor(() => expect(screen.queryByTestId('update-required')).toBeNull());
  });

  it('comes up when any call is refused as too old, without waiting for the status', async () => {
    const client = statusSays(null);
    renderWithProviders(<UpdateHost />);
    await waitFor(() => expect(client.calls.some((c) => c.path === '/status')).toBe(true));
    await act(async () => undefined);
    act(() => noteAppUpdate({ required: true, latest: null }));
    expect(await screen.findByTestId('update-required')).toBeTruthy();
    // With no newest version set, only this one is named.
    expect(screen.getByText(/^Your version \S+$/)).toBeTruthy();
  });
});

describe('the offer of a newer version', () => {
  it('is made once a launch, and “Not now” puts it away for the week', async () => {
    statusSays({ required: false, latest: '1.5.0' });
    const first = renderWithProviders(<UpdateHost />);
    expect(await screen.findByTestId('update-offer')).toBeTruthy();
    expect(screen.getByText(en['update.offer.title'])).toBeTruthy();
    fireEvent.click(screen.getByTestId('update-offer-later'));
    await waitFor(() => expect(screen.queryByTestId('update-offer')).toBeNull());
    expect(await mayOffer('1.5.0')).toBe(false);
    first.unmount();

    noteAppUpdate(null);
    const client = statusSays({ required: false, latest: '1.5.0' });
    renderWithProviders(<UpdateHost />);
    await waitFor(() => expect(client.calls.some((c) => c.path === '/status')).toBe(true));
    await act(async () => undefined);
    expect(screen.queryByTestId('update-offer')).toBeNull();
  });

  it('goes to the store from “Update now” and is not shown again this launch', async () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    statusSays({ required: false, latest: '1.5.0' });
    renderWithProviders(<UpdateHost />);
    fireEvent.click(await screen.findByTestId('update-offer-now'));
    expect(open).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByTestId('update-offer')).toBeNull());
  });

  it('never comes up over a lesson, and waits for the lesson to end', async () => {
    noteCurrentRoute({ name: 'Lesson' });
    const client = statusSays({ required: false, latest: '1.5.0' });
    renderWithProviders(<UpdateHost />);
    await waitFor(() => expect(client.calls.some((c) => c.path === '/status')).toBe(true));
    await act(async () => undefined);
    expect(screen.queryByTestId('update-offer')).toBeNull();
    act(() => noteCurrentRoute({ name: 'Home' }));
    expect(await screen.findByTestId('update-offer')).toBeTruthy();
  });
});
