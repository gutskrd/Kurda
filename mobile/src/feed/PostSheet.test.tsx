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
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { rowOpen } from '../testing/postSheet';
import { PostSheet, type PostWay } from './PostSheet';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
beforeEach(() => {
  testAuth.user = signedIn;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const friend = (n: number) => ({ userId: `u${n}`, username: `heval${n}`, displayName: `Heval ${n}`, avatarUrl: null, online: false, lastSeenAt: null });
const friends = (count: number) => ({ 'GET /friends?limit=500': ok({ total: count, friends: Array.from({ length: count }, (_, i) => friend(i + 1)) }) });
const group = (over: object) => ({ id: 'g1', name: 'Malbat', photoUrl: null, archivedAt: null, lastAt: '2026-12-20T10:00:00Z', ...over });
const report: PostWay = { key: 'report', icon: 'flag', label: 'Report', onPress: () => undefined };
const post = { href: '/library/p1', title: null, excerpt: 'Silav ji Kolnê!' };
const open = (props: Partial<Parameters<typeof PostSheet>[0]> = {}) => renderWithProviders(<PostSheet post={post} ways={[report]} onClose={() => undefined} {...props} />);

describe('a post’s sheet', () => {
  it('sends to a group as to a friend, the one written with last leading, and none that is put away', async () => {
    const client = fakeClient({
      ...friends(1),
      'GET /me/groups': ok({ groups: [group({}), group({ id: 'g2', name: 'Berê', archivedAt: '2026-12-01T10:00:00Z' })] }),
      'POST /groups/g1/chat': ok({ id: 'm1' }),
    });
    testAuth.client = client;
    open();
    const rows = (await screen.findAllByTestId(/^post-send-/)).map((row) => row.getAttribute('data-testid'));
    expect(rows).toEqual(['post-send-g1', 'post-send-u1']);
    await act(async () => fireEvent.click(screen.getByTestId('post-send-g1')));
    expect(screen.getByRole('button', { name: 'Sent to Malbat.' })).toBeTruthy();
    expect(client.calls.at(-1)).toMatchObject({ path: '/groups/g1/chat', body: { body: 'Silav ji Kolnê!\nhttps://hevalo.app/library/p1' } });
  });

  it('is searched by name once there are more than fit', async () => {
    testAuth.client = fakeClient(friends(6));
    open();
    await screen.findByTestId('post-send-u1');
    expect(screen.queryByRole('searchbox')).toBeNull();
    cleanup();
    testAuth.client = fakeClient(friends(9));
    open();
    await screen.findByTestId('post-send-u9');
    fireEvent.change(screen.getByLabelText('Search friends'), { target: { value: 'heval 7' } });
    expect(screen.getAllByTestId(/^post-send-/).map((row) => row.getAttribute('data-testid'))).toEqual(['post-send-u7']);
  });

  it('says that the friends could not be read, never that there are none, and reads them again', async () => {
    let reads = 0;
    testAuth.client = fakeClient({ 'GET /friends?limit=500': () => (reads++ === 0 ? fail({ status: 500, kind: 'server', message: 'down' }) : friends(1)['GET /friends?limit=500']) } as never);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('post-send-u1')).toBeTruthy();
  });

  it('is only what can be done and whom to send to: no name over it, and nothing to close it with but the finger', async () => {
    testAuth.client = fakeClient(friends(1));
    open();
    await screen.findByTestId('post-send-u1');
    expect(rowOpen()).toEqual(['Report', 'Copy link', 'Other apps']);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Share with friends']);
    expect(within(screen.getByTestId('post-sheet')).queryByRole('button', { name: 'Close' })).toBeNull();
    cleanup();
    open({ ways: undefined });
    await screen.findByTestId('post-send-u1');
    expect(rowOpen()).toEqual(['Copy link', 'Other apps']);
  });

  it('gives a guest the link in the row of buttons, and reads nobody', () => {
    const client = fakeClient({});
    testAuth.client = client;
    testAuth.user = { ...signedIn, guest: true };
    open();
    expect(rowOpen()).toEqual(['Report', 'Copy link', 'Other apps']);
    expect(screen.queryByText('Share with friends')).toBeNull();
    expect(client.calls).toEqual([]);
  });

  it('passes on nothing of a post nobody else may open yet', () => {
    const client = fakeClient({});
    testAuth.client = client;
    open({ post: { excerpt: 'Silav' } });
    expect(rowOpen()).toEqual(['Report']);
    expect(screen.queryByText('Share with friends')).toBeNull();
    expect(client.calls).toEqual([]);
  });
});
