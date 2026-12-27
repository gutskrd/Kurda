// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { forgetReach, reachOf } from '../testing/reach';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import type { NotificationPrefs } from './prefs';
import { NotificationsScreen } from './NotificationsScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
});

const PREFS: NotificationPrefs = {
  streak: true,
  friends: true,
  letters: true,
  messages: true,
  games: true,
  events: true,
  progress: true,
  garden: true,
  posts: true,
  marketing: false,
  quietStartMin: 22 * 60,
  quietEndMin: 7 * 60,
};
const offline: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'Network request failed' } };

const switchNamed = (name: string) => screen.getByRole('switch', { name });

describe('notification settings', () => {
  it('keeps a switch where it was moved once the server has it', async () => {
    const client = fakeClient({ 'GET /me/notification-prefs': ok(PREFS), 'PUT /me/notification-prefs': (body) => ok({ ...PREFS, ...(body as object) }) });
    testAuth.client = client;
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    const streak = await screen.findByRole('switch', { name: 'Daily streak' });
    await act(async () => {
      fireEvent.click(streak);
    });
    expect(switchNamed('Daily streak').getAttribute('aria-checked')).toBe('false');
    expect(client.calls.find((c) => c.method === 'PUT')?.body).toEqual({ streak: false });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('names the streak’s switch for what it is: the daily streak for a young learner, with what it does, and reminders for an adult', async () => {
    testAuth.client = fakeClient({ 'GET /me/notification-prefs': ok(PREFS) });
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    expect(await screen.findByRole('switch', { name: 'Daily streak' })).toBeTruthy();
    expect(screen.getByText('Counts your days in a row on Home and reminds you to keep going.')).toBeTruthy();
    cleanup();
    const before = testAuth.user;
    testAuth.user = { ...before, knownAdult: true };
    try {
      renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
      expect(await screen.findByRole('switch', { name: 'Learning reminders' })).toBeTruthy();
      expect(screen.queryByText('Counts your days in a row on Home and reminds you to keep going.')).toBeNull();
    } finally {
      testAuth.user = before;
    }
  });

  it('offers news and offers to an adult only, and tells anyone else when their nights stay silent', async () => {
    const night = { startMin: 21 * 60, endMin: 7 * 60 };
    testAuth.client = fakeClient({ 'GET /me/notification-prefs': ok({ ...PREFS, quietStartMin: null, quietEndMin: null, night }) });
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    expect(await screen.findByText('Notifications always stay silent at night, from 9:00 PM to 7:00 AM.')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'News and offers' })).toBeNull();
    cleanup();
    const before = testAuth.user;
    testAuth.user = { ...before, knownAdult: true };
    try {
      testAuth.client = fakeClient({ 'GET /me/notification-prefs': ok({ ...PREFS, night: null }) });
      renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
      expect(await screen.findByRole('switch', { name: 'News and offers' })).toBeTruthy();
      expect(screen.queryByText(/silent at night/)).toBeNull();
    } finally {
      testAuth.user = before;
    }
  });

  it('gives letters a switch of their own, beside friends', async () => {
    const client = fakeClient({ 'GET /me/notification-prefs': ok({ ...PREFS, letters: false }), 'PUT /me/notification-prefs': (body) => ok({ ...PREFS, ...(body as object) }) });
    testAuth.client = client;
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    const letters = await screen.findByRole('switch', { name: 'Letters' });
    expect(letters.getAttribute('aria-checked')).toBe('false');
    expect(switchNamed('Friend activity').getAttribute('aria-checked')).toBe('true');
    await act(async () => {
      fireEvent.click(letters);
    });
    expect(client.calls.find((c) => c.method === 'PUT')?.body).toEqual({ letters: true });
  });

  it('gives messages a switch of their own, apart from friends’ news', async () => {
    const client = fakeClient({ 'GET /me/notification-prefs': ok({ ...PREFS, friends: false }), 'PUT /me/notification-prefs': (body) => ok({ ...PREFS, ...(body as object) }) });
    testAuth.client = client;
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    const messages = await screen.findByRole('switch', { name: 'Messages' });
    expect(messages.getAttribute('aria-checked')).toBe('true');
    await act(async () => {
      fireEvent.click(messages);
    });
    expect(client.calls.find((c) => c.method === 'PUT')?.body).toEqual({ messages: false });
  });

  /*
   * A switch left where it was moved would claim a setting the server does not have: it goes back, and why is said
   * above the list.
   */
  it('puts a switch back and says why when the change did not save', async () => {
    testAuth.client = fakeClient({ 'GET /me/notification-prefs': ok(PREFS), 'PUT /me/notification-prefs': offline });
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    const streak = await screen.findByRole('switch', { name: 'Daily streak' });
    await act(async () => {
      fireEvent.click(streak);
    });
    expect(switchNamed('Daily streak').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Can’t reach Hevalo right now. Check your connection and try again.');
  });

  // "−" and "+" read aloud say nothing: each step is named for what it does.
  it('names each quiet-hours step for what it does, and moves the time by half an hour', async () => {
    const client = fakeClient({ 'GET /me/notification-prefs': ok(PREFS), 'PUT /me/notification-prefs': (body) => ok({ ...PREFS, ...(body as object) }) });
    testAuth.client = client;
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    const earlier = await screen.findByRole('button', { name: 'Start half an hour earlier' });
    expect(screen.getByRole('button', { name: 'Start half an hour later' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'End half an hour earlier' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'End half an hour later' })).toBeTruthy();
    await act(async () => {
      fireEvent.click(earlier);
    });
    // Both ends go together, as the server takes them.
    expect(client.calls.find((c) => c.method === 'PUT')?.body).toEqual({ quietStartMin: 21 * 60 + 30, quietEndMin: 7 * 60 });
    // In the reader's own way of writing the time: English counts twelve hours.
    expect(screen.getByText(/^9:30\sPM$/)).toBeTruthy();
  });

  it('moves the time at once on rapid steps and sends only the last once the first is answered', async () => {
    const answers: ((r: unknown) => void)[] = [];
    const client = fakeClient({
      'GET /me/notification-prefs': ok(PREFS),
      'PUT /me/notification-prefs': (body: unknown) => new Promise((resolve) => answers.push(() => resolve(ok({ ...PREFS, ...(body as object) })))),
    } as never);
    testAuth.client = client;
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    const earlier = await screen.findByRole('button', { name: 'Start half an hour earlier' });
    fireEvent.click(earlier);
    fireEvent.click(earlier);
    fireEvent.click(earlier);
    expect(screen.getByText(/^8:30\sPM$/)).toBeTruthy();
    const sent = () => client.calls.filter((c) => c.method === 'PUT').map((c) => (c.body as { quietStartMin: number }).quietStartMin);
    expect(sent()).toEqual([21 * 60 + 30]);
    await act(async () => answers[0]!(undefined));
    expect(sent()).toEqual([21 * 60 + 30, 20 * 60 + 30]);
    await act(async () => answers[1]!(undefined));
    expect(screen.getByText(/^8:30\sPM$/)).toBeTruthy();
  });

  // Each step is drawn 36pt across with the time between the two: nothing close, so it reaches a fingertip past every
  // edge.
  it('answers a finger a little off a quiet-hours step', async () => {
    testAuth.client = fakeClient({ 'GET /me/notification-prefs': ok(PREFS) });
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    await screen.findByRole('button', { name: 'Start half an hour earlier' });
    for (const step of ['Start half an hour earlier', 'Start half an hour later', 'End half an hour earlier', 'End half an hour later']) {
      expect(reachOf(step)).toEqual({ top: 8, bottom: 8, left: 8, right: 8 });
    }
  });

  // It is opened from the "Notifications" list, so this page is named as the gear that opens it.
  it('is called by the name of the gear that opens it, not by the list’s', async () => {
    testAuth.client = fakeClient({ 'GET /me/notification-prefs': ok(PREFS) });
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    expect(await screen.findByText('Notification settings')).toBeTruthy();
    expect(screen.queryByText('Notifications')).toBeNull();
  });

  it('puts quiet hours back too when turning them off did not save', async () => {
    testAuth.client = fakeClient({ 'GET /me/notification-prefs': ok(PREFS), 'PUT /me/notification-prefs': offline });
    renderWithProviders(<NotificationsScreen onExit={() => undefined} />);
    const quiet = await screen.findByRole('switch', { name: 'Turn on quiet hours' });
    await act(async () => {
      fireEvent.click(quiet);
    });
    expect(switchNamed('Turn on quiet hours').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/^10:00\sPM$/)).toBeTruthy();
  });
});
