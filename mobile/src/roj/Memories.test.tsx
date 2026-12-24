// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../composer/upload', () => ({ uploadPicture: vi.fn() }));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { NO_LAYERS, type RojItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { MemoriesRow } from './MemoriesRow';
import { MemoryMakeScreen } from './MemoryMakeScreen';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(cleanup);

const kept = (id: string, createdAt: string): RojItem => ({
  id, kind: 'words', picture: null, face: null, ground: 'meadow', card: null, layers: NO_LAYERS, createdAt, expiresAt: createdAt, seen: true, reaction: null,
});
const DAYS = [kept('d1', '2026-12-20T18:00:00Z'), kept('d2', '2026-12-20T08:00:00Z'), kept('d3', '2026-12-18T08:00:00Z')];
const MEMORY = { id: 'm1', title: 'Newroz', cover: DAYS[0], count: 2 };

function use(routes: Record<string, unknown>) {
  const client = fakeClient(routes as never);
  testAuth.client = client;
  return client;
}
const checked = (id: string): string | null => screen.getByTestId(`day-${id}`).getAttribute('aria-checked');

describe('the memories on a profile', () => {
  it('opens one, and on your own starts a new one', async () => {
    use({ 'GET /users/u1/memories': ok({ memories: [MEMORY] }) });
    renderWithProviders(<MemoriesRow userId="u1" name="Azad" own />);
    fireEvent.click(await screen.findByTestId('memories-m1'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { memoryId: 'm1' });
    fireEvent.click(screen.getByTestId('memories-new'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('MemoryMake');
  });

  it('takes no room on a friend’s profile without any', async () => {
    const client = use({ 'GET /users/u2/memories': ok({ memories: [] }) });
    renderWithProviders(<MemoriesRow userId="u2" name="Narîn" />);
    await waitFor(() => expect(client.calls).toHaveLength(1));
    expect(screen.queryByTestId('memories-row')).toBeNull();
  });
});

describe('making a memory', () => {
  it('shows a day with two sides by both, and says so', async () => {
    const page = { text: 'Roj baş', ground: 'dawn', font: 'clean', first: true } as const;
    use({ 'GET /roj/kept': ok({ items: [{ ...DAYS[0], id: 'two', kind: 'photo', picture: 'https://cdn.test/p.jpg', layers: { ...NO_LAYERS, page } }], next: null }) });
    renderWithProviders(<MemoryMakeScreen onExit={vi.fn()} />);
    const tile = await screen.findByTestId('day-two');
    expect(tile.getAttribute('aria-label')).toMatch(/a photo and words/);
    expect(tile.textContent).toContain('Roj baş');
    expect(tile.querySelector('img')).not.toBeNull();
  });

  it('keeps the chosen days in the order they were tapped, under a name', async () => {
    const client = use({ 'GET /roj/kept': ok({ items: DAYS, next: null }), 'POST /roj/memories': ok(MEMORY) });
    const onExit = vi.fn();
    renderWithProviders(<MemoryMakeScreen onExit={onExit} />);
    fireEvent.click(await screen.findByTestId('day-d3'));
    fireEvent.click(screen.getByTestId('day-d2'));
    fireEvent.click(screen.getByTestId('day-d1'));
    fireEvent.click(screen.getByTestId('day-d2'));
    expect(['d1', 'd2', 'd3'].map(checked)).toEqual(['true', 'false', 'true']);
    fireEvent.click(screen.getByTestId('memory-keep'));
    fireEvent.change(await screen.findByTestId('memory-title'), { target: { value: ' Newroz ' } });
    fireEvent.click(screen.getByTestId('memory-save'));
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
    expect(client.calls.find((c) => c.method === 'POST')?.body).toEqual({ title: 'Newroz', items: ['d3', 'd1'] });
  });

  it('adds to a memory without asking its name again, leaving out what is already in it', async () => {
    const client = use({
      'GET /roj/kept': ok({ items: DAYS, next: null }),
      'GET /roj/memories/m1': ok({ ...MEMORY, items: [DAYS[0]] }),
      'PATCH /roj/memories/m1': ok(MEMORY),
    });
    const onExit = vi.fn();
    renderWithProviders(<MemoryMakeScreen memoryId="m1" onExit={onExit} />);
    fireEvent.click(await screen.findByTestId('day-d2'));
    expect(screen.queryByTestId('day-d1')).toBeNull();
    fireEvent.click(screen.getByTestId('memory-keep'));
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
    expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ items: ['d1', 'd2'] });
  });

  it('says what went wrong and keeps what was chosen', async () => {
    use({ 'GET /roj/kept': ok({ items: DAYS, next: null }), 'POST /roj/memories': fail({ kind: 'server', status: 500, message: 'x' }) });
    const onExit = vi.fn();
    renderWithProviders(<MemoryMakeScreen onExit={onExit} />);
    fireEvent.click(await screen.findByTestId('day-d1'));
    fireEvent.click(screen.getByTestId('memory-keep'));
    fireEvent.click(await screen.findByTestId('memory-save'));
    await waitFor(() => expect(screen.getByTestId('memory-naming').textContent).toMatch(/try again|went wrong|reach/i));
    expect(onExit).not.toHaveBeenCalled();
    expect(checked('d1')).toBe('true');
  });
});
