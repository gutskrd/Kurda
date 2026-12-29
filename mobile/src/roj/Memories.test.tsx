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
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { NO_LAYERS, ROJ_MEMORY_ITEMS_MAX, type RojItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { forgetReach, pressablePropsOf } from '../testing/reach';
import { watchNotices } from '../testing/notices';
import { useMemories } from './memories';
import { MemoriesRow } from './MemoriesRow';
import { MemoryMakeScreen } from './MemoryMakeScreen';
import { RojKeepSheet } from './RojSheets';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(() => {
  cleanup();
  forgetReach();
});

const kept = (id: string, createdAt: string): RojItem => ({
  id, kind: 'words', picture: null, face: null, ground: 'meadow', card: null, layers: NO_LAYERS, createdAt, expiresAt: createdAt, seen: true, reaction: null,
});
const DAYS = [kept('d1', '2026-12-20T18:00:00Z'), kept('d2', '2026-12-20T08:00:00Z'), kept('d3', '2026-12-18T08:00:00Z')];
const MEMORY = { id: 'm1', title: 'Newroz', cover: DAYS[0], count: 2 };

function serve(routes: Record<string, unknown>) {
  const client = fakeClient(routes as never);
  testAuth.client = client;
  return client;
}
const checked = (id: string): string | null => screen.getByTestId(`day-${id}`).getAttribute('aria-checked');

describe('keeping a day', () => {
  const me = testAuth.user!.id;
  it('ticks the memory the day is in already, and asks nothing of the server when that one is pressed', async () => {
    const other = { ...MEMORY, id: 'm2', title: 'Wan', holds: false };
    const client = serve({
      [`GET /users/${me}/memories?holding=d1`]: ok({ memories: [{ ...MEMORY, holds: true }, other] }),
      'GET /roj/memories/m2': ok({ user: { id: me }, memory: other, items: [DAYS[1]] }),
      'PATCH /roj/memories/m2': ok({ ...other, count: 2 }),
    });
    const onKept = vi.fn();
    renderWithProviders(<RojKeepSheet item="d1" day="2026-12-20T18:00:00Z" onClose={() => undefined} onKept={onKept} />);
    const held = await screen.findByTestId('memory-m1');
    expect(held.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('memory-m2').getAttribute('aria-selected')).toBeNull();
    fireEvent.click(held);
    expect(onKept).toHaveBeenCalledWith('Newroz');
    expect(client.calls).toHaveLength(1);
    fireEvent.click(screen.getByTestId('memory-m2'));
    await waitFor(() => expect(onKept).toHaveBeenLastCalledWith('Wan'));
    expect(client.calls.at(-1)).toMatchObject({ path: '/roj/memories/m2', body: { items: ['d2', 'd1'] } });
  });
});

/** The row as a profile lays it out, which asks for them itself. */
function Row({ userId, ...row }: { userId: string; name: string; own?: boolean }): React.JSX.Element {
  return <MemoriesRow of={useMemories(userId)} {...row} />;
}

describe('the memories on a profile', () => {
  it('opens one, and on your own starts a new one', async () => {
    serve({ 'GET /users/u1/memories': ok({ memories: [MEMORY] }) });
    renderWithProviders(<Row userId="u1" name="Azad" own />);
    fireEvent.click(await screen.findByTestId('memories-m1'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { memoryId: 'm1' });
    fireEvent.click(screen.getByTestId('memories-new'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('MemoryMake');
  });

  it('takes no room on a friend’s profile without any', async () => {
    const client = serve({ 'GET /users/u2/memories': ok({ memories: [] }) });
    renderWithProviders(<Row userId="u2" name="Narîn" />);
    await waitFor(() => expect(client.calls).toHaveLength(1));
    expect(screen.queryByTestId('memories-row')).toBeNull();
  });
});

describe('a memory of your own held down', () => {
  const hold = async (routes: Record<string, unknown> = {}) => {
    const client = serve({ 'GET /users/u1/memories': ok({ memories: [MEMORY] }), ...routes });
    renderWithProviders(<Row userId="u1" name="Azad" own />);
    await screen.findByTestId('memories-m1');
    act(() => pressablePropsOf('memories-m1').onLongPress?.({} as never));
    await screen.findByTestId('memory-menu');
    return client;
  };

  it('has its days chosen again', async () => {
    await hold();
    fireEvent.click(screen.getByRole('button', { name: 'Add or take out days' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenLastCalledWith('MemoryMake', { memoryId: 'm1' }));
  });

  it('is given another name, seen in the row at once', async () => {
    const client = await hold({ 'PATCH /roj/memories/m1': ok({ ...MEMORY, title: 'Li gund' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Change the name' }));
    const field = await screen.findByTestId('memory-title');
    expect((field as HTMLInputElement).value).toBe('Newroz');
    fireEvent.change(field, { target: { value: 'Li gund' } });
    fireEvent.click(screen.getByTestId('memory-save'));
    expect(await screen.findByRole('button', { name: 'Li gund' })).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ title: 'Li gund' });
  });

  it('is deleted after a question, and is back with the reason when that did not get through', async () => {
    const said = watchNotices();
    const client = await hold({ 'DELETE /roj/memories/m1': fail({ kind: 'network', message: 'x' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Delete the memory' }));
    expect(await screen.findByText('Delete “Newroz”?')).toBeTruthy();
    expect(screen.getByText('Days older than 30 days are then gone for good.')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByTestId('roj-action-delete-yes'));
    expect(screen.queryByTestId('memories-m1')).toBeNull();
    await waitFor(() => expect(said).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('memories-m1')).toBeTruthy();
  });

  it('is only the owner’s: a friend’s has nothing behind a hold', async () => {
    serve({ 'GET /users/u2/memories': ok({ memories: [MEMORY] }) });
    renderWithProviders(<Row userId="u2" name="Narîn" />);
    await screen.findByTestId('memories-m1');
    expect(pressablePropsOf('memories-m1').onLongPress).toBeUndefined();
  });
});

describe('making a memory', () => {
  it('shows a day with two sides by both, and says so', async () => {
    const page = { text: 'Roj baş', ground: 'dawn', font: 'clean', first: true } as const;
    serve({ 'GET /roj/kept': ok({ items: [{ ...DAYS[0], id: 'two', kind: 'photo', picture: 'https://cdn.test/p.jpg', layers: { ...NO_LAYERS, page } }], next: null }) });
    renderWithProviders(<MemoryMakeScreen onExit={vi.fn()} />);
    const tile = await screen.findByTestId('day-two');
    expect(tile.getAttribute('aria-label')).toMatch(/a photo and words/);
    expect(tile.textContent).toContain('Roj baş');
    expect(tile.querySelector('img')).not.toBeNull();
  });

  it('keeps the chosen days in the order they were tapped, under a name', async () => {
    const client = serve({ 'GET /roj/kept': ok({ items: DAYS, next: null }), 'POST /roj/memories': ok(MEMORY) });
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

  it('opens a memory’s own days chosen, the older ones after the last 30, to add to and take from', async () => {
    const old = kept('old', '2026-06-01T08:00:00Z');
    const client = serve({
      'GET /roj/kept': ok({ items: DAYS, next: null }),
      'GET /roj/memories/m1': ok({ memory: MEMORY, user: { id: 'me' }, items: [DAYS[0], old] }),
      'PATCH /roj/memories/m1': ok(MEMORY),
    });
    const onExit = vi.fn();
    renderWithProviders(<MemoryMakeScreen memoryId="m1" onExit={onExit} />);
    await screen.findByTestId('day-d1');
    expect(screen.getByRole('heading', { name: 'Newroz' })).toBeTruthy();
    expect(screen.getAllByRole('checkbox').map((d) => d.getAttribute('data-testid'))).toEqual(['day-d1', 'day-d2', 'day-d3', 'day-old']);
    expect(['d1', 'd2', 'd3', 'old'].map(checked)).toEqual(['true', 'false', 'false', 'true']);
    // Nothing to save until something is changed.
    expect(screen.queryByTestId('memory-keep')).toBeNull();
    fireEvent.click(screen.getByTestId('day-d2'));
    fireEvent.click(screen.getByTestId('day-old'));
    fireEvent.click(screen.getByTestId('memory-keep'));
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
    expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ items: ['d1', 'd2'] });
    expect(screen.queryByTestId('memory-title')).toBeNull();
  });

  it(`holds up to ${ROJ_MEMORY_ITEMS_MAX} days, and says when no more fit`, async () => {
    const inside = Array.from({ length: ROJ_MEMORY_ITEMS_MAX }, (_, i) => kept(`in${i}`, '2026-05-01T08:00:00Z'));
    serve({ 'GET /roj/kept': ok({ items: DAYS, next: null }), 'GET /roj/memories/m1': ok({ memory: MEMORY, user: { id: 'me' }, items: inside }) });
    renderWithProviders(<MemoryMakeScreen memoryId="m1" onExit={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('day-d1'));
    expect(screen.getByText('No more fits.')).toBeTruthy();
    expect(checked('d1')).toBe('false');
  });

  it('says what went wrong and keeps what was chosen', async () => {
    serve({ 'GET /roj/kept': ok({ items: DAYS, next: null }), 'POST /roj/memories': fail({ kind: 'server', status: 500, message: 'x' }) });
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
