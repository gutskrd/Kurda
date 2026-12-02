// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { QuestDay } from '@kurda/shared';
import type { ApiResult } from '../api/types';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { QuestsTile } from './QuestsTile';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(cleanup);

const day: QuestDay = {
  date: '2026-10-29',
  monthDone: 3,
  waiting: [],
  quests: [
    { id: 'q:streak', kind: 'streak', target: 1, progress: 1, chest: 'common', claimable: true, claimed: false },
    { id: 'q:xp', kind: 'xp', target: 40, progress: 25, chest: 'rare', claimable: false, claimed: false },
    { id: 'q:lessons', kind: 'lessons', target: 2, progress: 0, chest: 'epic', claimable: false, claimed: false },
  ],
};
const opened = day.quests.map((q) => ({ ...q, claimable: false, claimed: q.progress >= q.target }));
const offline: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'network request failed' } };

describe('the quests tile on Home', () => {
  it('holds its place while today’s quests load, then shows how many are done, an arc for each and a chest waiting', async () => {
    let answer: (r: ApiResult<QuestDay>) => void = () => undefined;
    testAuth.client = fakeClient({ 'GET /me/quests': () => new Promise<ApiResult<QuestDay>>((resolve) => (answer = resolve)) });
    renderWithProviders(<QuestsTile />);
    expect(screen.getByTestId('home-tile-quests-loading')).toBeTruthy();

    answer(ok(day));
    const tile = await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done, Chest ready to open' });
    expect(within(tile).getByText('1/3')).toBeTruthy();
    expect(within(tile).getByText('quests')).toBeTruthy();
    // The first quest is done and the second part of the way; the third has not begun.
    expect(screen.getAllByTestId('quests-tile-arc-done')).toHaveLength(1);
    expect(screen.getAllByTestId('quests-tile-arc')).toHaveLength(1);
    // A chest waits, so it glows.
    expect(screen.getByTestId('quests-tile-glow')).toBeTruthy();
    fireEvent.click(tile);
    expect(navigation.navigate).toHaveBeenCalledWith('Quests');
  });

  it('has no glow once every chest is open', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': ok({ ...day, quests: opened }) });
    renderWithProviders(<QuestsTile />);
    expect(await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done' })).toBeTruthy();
    expect(screen.queryByTestId('quests-tile-glow')).toBeNull();
  });

  it('glows for an earlier day’s chest still unopened', async () => {
    const earlier = { id: '2026-10-27:lessons', kind: 'lessons' as const, target: 2, progress: 2, chest: 'rare' as const, claimable: true, claimed: false };
    testAuth.client = fakeClient({ 'GET /me/quests': ok({ ...day, quests: opened, waiting: [earlier] }) });
    renderWithProviders(<QuestsTile />);
    expect(await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done, Chest ready to open' })).toBeTruthy();
    expect(screen.getByTestId('quests-tile-glow')).toBeTruthy();
  });

  it('says when the quests did not load, and asks again at a tap', async () => {
    let calls = 0;
    testAuth.client = fakeClient({ 'GET /me/quests': () => (calls++ === 0 ? offline : ok(day)) });
    renderWithProviders(<QuestsTile />);
    fireEvent.click(await screen.findByRole('button', { name: 'Today’s quests didn’t load. Tap to try again.' }));
    expect(await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done, Chest ready to open' })).toBeTruthy();
  });

  it('keeps its place on a day with no quests, and still opens the quests', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': ok({ ...day, quests: [] }) });
    renderWithProviders(<QuestsTile />);
    await waitFor(() => expect(screen.queryByTestId('home-tile-quests-loading')).toBeNull());
    const tile = await screen.findByRole('button', { name: 'Daily quests, Today’s quests will be here soon.' });
    expect(within(tile).getByText('–')).toBeTruthy();
    fireEvent.click(tile);
    expect(navigation.navigate).toHaveBeenCalledWith('Quests');
  });
});
