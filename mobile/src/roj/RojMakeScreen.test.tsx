// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
/** The camera as this page sees it: what it was given last, whose `onShots` a test calls with the photos. */
const camera = vi.hoisted(() => ({ now: null as null | { done?: boolean; way: string; swapped: boolean; onSwapped: (swapped: boolean) => void; onCorner: (corner: string) => void; onShots: (view: unknown, face: unknown) => void } }));
vi.mock('./RojCamera', () => ({
  RojCamera: (props: NonNullable<typeof camera.now>) => {
    camera.now = props;
    return null;
  },
}));
const sent = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('./sending', async (real) => ({ ...(await real<object>()), sendRoj: sent.run }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { backOut } from '../play/testing/navigation';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { RojMakeScreen } from './RojMakeScreen';
import type { Made, MadeCard } from './sending';

patchReactNativeWeb({ reduceMotion: true });
const VIEW = { uri: 'file:///view.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
const FACE = { uri: 'file:///face.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };

function open(props: { start?: 'words'; made?: Made; card?: MadeCard } = {}) {
  const onExit = vi.fn();
  renderWithProviders(<RojMakeScreen {...props} onExit={onExit} />);
  return onExit;
}
const settle = () => act(async () => undefined);
beforeEach(() => {
  camera.now = null;
  sent.run.mockReset();
});
afterEach(cleanup);

describe('making a day', () => {
  it('shares and is gone at once, without waiting for anything to go up', async () => {
    const onExit = open();
    await settle();
    act(() => camera.now!.onShots(VIEW, FACE));
    fireEvent.click(screen.getByTestId('roj-swap'));
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(sent.run).toHaveBeenCalledTimes(1);
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ kind: 'rubiru', view: VIEW, face: FACE, swapped: true, corner: 'top-left', things: [] });
  });

  it('opens on a card already made, with no camera, and shares that card', async () => {
    const card: MadeCard = { id: 'c1', card: { of: 'chapter', unit: 0, title: 'Silav', garden: null } };
    const onExit = open({ card });
    await settle();
    expect(camera.now).toBeNull();
    expect(screen.queryByTestId('roj-make-again')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ kind: 'card', card, view: null, face: null });
  });

  it('keeps the large one and the corner as they stood in the camera', async () => {
    open();
    await settle();
    act(() => camera.now!.onSwapped(true));
    expect(camera.now!.swapped).toBe(true);
    act(() => camera.now!.onCorner('bottom-right'));
    act(() => camera.now!.onShots(VIEW, FACE));
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ swapped: true, corner: 'bottom-right' });
  });

  it('keeps the camera’s last sight under the picture until that is on the screen', async () => {
    open();
    await settle();
    act(() => camera.now!.onShots(VIEW, null));
    expect(camera.now!.done).toBe(true);
    expect(screen.getByTestId('roj-edit')).toBeTruthy();
  });

  it('asks before it throws away what was made, whichever way out was taken', async () => {
    const onExit = open();
    await settle();
    act(() => camera.now!.onShots(VIEW, null));
    act(() => backOut());
    fireEvent.click(await screen.findByRole('button', { name: 'Throw away' }));
    expect(sent.run).not.toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('says so when there are no words to share yet', async () => {
    const onExit = open({ start: 'words' });
    await settle();
    // The writer has the whole screen until the words are done.
    expect(screen.queryByTestId('roj-make-share')).toBeNull();
    fireEvent.click(screen.getByTestId('roj-writing-done'));
    fireEvent.click(await screen.findByTestId('roj-make-share'));
    expect(screen.getByText('Write something first.')).toBeTruthy();
    expect(onExit).not.toHaveBeenCalled();
    expect(sent.run).not.toHaveBeenCalled();
  });

  it('tells someone under 18 who will see it before the camera opens, once', async () => {
    const adult = testAuth.user;
    testAuth.user = { ...adult, id: 'teen', minor: true } as never;
    open();
    fireEvent.click(await screen.findByTestId('roj-told-start'));
    expect(screen.queryByText('Your friends can see it for 24 hours.')).toBeNull();
    expect(camera.now).not.toBeNull();
    await settle();
    cleanup();
    camera.now = null;
    open();
    await waitFor(() => expect(camera.now).not.toBeNull());
    expect(screen.queryByTestId('roj-told-start')).toBeNull();
    testAuth.user = adult;
  });

  it('opens one that could not be shared as it was made', async () => {
    const made: Made = { kind: 'rubiru', view: VIEW, face: FACE, swapped: true, corner: 'bottom-left', ground: 'tea', things: [{ key: 3, kind: 'sticker', at: { kind: 'heart', x: 500, y: 900, size: 280, turn: 0 } }] };
    open({ made });
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(sent.run.mock.calls[0]![1]).toEqual({ ...made, card: null });
  });
});
