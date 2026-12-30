// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
vi.mock('../lesson/useRecorder', () => import('../lesson/useRecorder.native'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import type { RootNavigation } from '../navigation/rootStack';
import { PracticeScreen } from './PracticeScreen';
import { pressBack, resetHardwareBack } from '../navigation/testing/hardwareBack';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  resetHardwareBack();
});

const navigation = { navigate: vi.fn(), replace: vi.fn() } as unknown as RootNavigation;
const session = ok({ sessionId: 'p1', exercises: [{ id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'] }] });

describe('practice', () => {
  // "Practise these now" from a lesson's results: the server builds the session from those, not from what is due.
  it('practises the exercises it is given', async () => {
    const client = fakeClient({ 'POST /practice/session?checks=1': session, 'GET /me': ok({ user: {} }) });
    testAuth.client = client;
    renderWithProviders(<PracticeScreen navigation={navigation} exerciseIds={['mc2', 'tr']} onExit={() => undefined} />);
    expect(await screen.findByText('Bread?')).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/practice/session?checks=1')?.body).toEqual({ exerciseIds: ['mc2', 'tr'] });
  });

  it('starts the kind of practice the hub chose', async () => {
    const client = fakeClient({ 'POST /practice/session?checks=1': session, 'GET /me': ok({ user: {} }) });
    testAuth.client = client;
    renderWithProviders(<PracticeScreen navigation={navigation} mode="unit" unitId="u1" onExit={() => undefined} />);
    expect(await screen.findByText('Bread?')).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/practice/session?checks=1')?.body).toEqual({ mode: 'unit', unitId: 'u1' });
  });

  it('says plainly when a kind of practice has nothing in it', async () => {
    testAuth.client = fakeClient({ 'POST /practice/session?checks=1': ok({ empty: true, suggestion: { lessonId: 'l1', title: 'Food' } }) });
    renderWithProviders(<PracticeScreen navigation={navigation} mode="listen" onExit={() => undefined} />);
    expect(await screen.findByText('Nothing to practise here right now')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  });

  // A full-screen modal with no header: the lesson it suggests is never the only way out of it.
  it('offers the next lesson when nothing is due, and a way back beside it', async () => {
    testAuth.client = fakeClient({ 'POST /practice/session?checks=1': ok({ empty: true, suggestion: { lessonId: 'l1', title: 'Food', courseId: 'c1' } }) });
    const onExit = vi.fn();
    const replace = vi.fn();
    renderWithProviders(<PracticeScreen navigation={{ ...navigation, replace } as unknown as RootNavigation} onExit={onExit} />);
    expect(await screen.findByText('Nothing to review yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Start: Food' }));
    // With its course, so the lesson’s results can offer the one after it.
    expect(replace).toHaveBeenCalledWith('Lesson', { lessonId: 'l1', courseId: 'c1' });
  });

  it('says when practice would not start, with another try and a way back', async () => {
    let tries = 0;
    testAuth.client = fakeClient({
      'POST /practice/session?checks=1': () => (++tries === 1 ? fail({ kind: 'network', message: 'offline', status: undefined }) : session),
      'GET /me': ok({ user: {} }),
    });
    const onExit = vi.fn();
    renderWithProviders(<PracticeScreen navigation={navigation} onExit={onExit} />);
    expect(await screen.findByText('Couldn’t start practice.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Bread?')).toBeTruthy();
  });

  // A full-screen modal with no header: while the session is on its way, the ✕ is the way out.
  it('can be closed while it is still starting', () => {
    testAuth.client = fakeClient({ 'POST /practice/session?checks=1': () => new Promise<ApiResult<never>>(() => undefined) });
    const onExit = vi.fn();
    renderWithProviders(<PracticeScreen navigation={navigation} onExit={onExit} />);
    expect(screen.getByLabelText('Loading…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  // Learn's Continue review: the unfinished session, read back with its answers, rather than a new one.
  it('picks up a review left part-way through where it stopped', async () => {
    const client = fakeClient({
      'GET /practice/sessions/p9?checks=1': ok({
        sessionId: 'p9',
        completed: false,
        exercises: [
          { id: 'mc1', type: 'multiple_choice', prompt: 'Water?', options: ['av', 'nan'] },
          { id: 'mc2', type: 'multiple_choice', prompt: 'Bread?', options: ['av', 'nan'] },
        ],
        answered: { mc1: { verdict: 'correct', accepted: true } },
      }),
      'GET /me': ok({ user: {} }),
    });
    testAuth.client = client;
    renderWithProviders(<PracticeScreen navigation={navigation} sessionId="p9" onExit={() => undefined} />);
    expect(await screen.findByText('Bread?')).toBeTruthy();
    expect(screen.queryByText('Water?')).toBeNull();
    expect(client.calls.some((c) => c.path === '/practice/session?checks=1')).toBe(false);

    // Android's back asks before leaving a review with answers in it, as the ✕ does.
    const onExit = vi.fn();
    cleanup();
    renderWithProviders(<PracticeScreen navigation={navigation} sessionId="p9" onExit={onExit} />);
    await screen.findByText('Bread?');
    act(() => {
      pressBack();
    });
    expect(await screen.findByText('Leave for now?')).toBeTruthy();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('practises what is due when it is given nothing', async () => {
    const client = fakeClient({ 'POST /practice/session?checks=1': session, 'GET /me': ok({ user: {} }) });
    testAuth.client = client;
    renderWithProviders(<PracticeScreen navigation={navigation} onExit={() => undefined} />);
    await waitFor(() => expect(client.calls.some((c) => c.path === '/practice/session?checks=1')).toBe(true));
    expect(client.calls.find((c) => c.path === '/practice/session?checks=1')?.body).toBeUndefined();
  });
});
