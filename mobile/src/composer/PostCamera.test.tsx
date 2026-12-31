// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/*
 * The camera as the composer sees it: a permission a test sets, the asks it records, the last camera drawn (whose
 * props a test calls as the camera would when it is ready or fails to start) and the photo it takes.
 */
const camera = vi.hoisted(() => ({
  permission: null as null | { granted: boolean; status: string; canAskAgain: boolean },
  request: vi.fn(async () => undefined),
  get: vi.fn(async () => undefined),
  take: vi.fn(async (_options?: unknown) => ({ uri: 'file:///cache/Camera/shot.jpg', width: 1536, height: 2048, format: 'jpg' })),
  view: null as null | { onCameraReady?: () => void; onMountError?: () => void; facing?: string; flash?: string },
}));
vi.mock('expo-camera', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    CameraView: (props: NonNullable<typeof camera.view> & { ref?: React.Ref<unknown> }) => {
      camera.view = props;
      useImperativeHandle(props.ref, () => ({ takePictureAsync: camera.take }));
      return null;
    },
    useCameraPermissions: () => [camera.permission, camera.request, camera.get],
  };
});
const phone = vi.hoisted(() => ({ openSettings: vi.fn(async () => undefined) }));
vi.mock('react-native', async () => {
  // react-native-web ships no types, and has no settings to open.
  const rn = (await import('../play/testing/native')) as unknown as Record<string, object> & { Linking: object };
  return { ...rn, Linking: { ...rn.Linking, openSettings: phone.openSettings } };
});
const lost = vi.hoisted(() => vi.fn());
vi.mock('../errors/crashReporting', () => ({ reportLostPhoto: lost }));
vi.mock('../../modules/hevalo-lens', () => ({ lensCamera: null, LensView: null }));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { watchNotices } from '../testing/notices';
import { PostCamera } from './PostCamera';

patchReactNativeWeb({ reduceMotion: true });

const ON = { granted: true, status: 'granted', canAskAgain: true };
const OFF = { granted: false, status: 'denied', canAskAgain: false };

function open(permission: typeof camera.permission = ON) {
  camera.permission = permission;
  const ways = { onPicture: vi.fn(), onDone: vi.fn(), onClose: vi.fn(), onLibrary: vi.fn() };
  renderWithProviders(<PostCamera {...ways} />);
  return ways;
}

const ready = (): void =>
  act(() => {
    camera.view?.onCameraReady?.();
  });
const shutter = () => screen.getByRole('button', { name: 'Take a photo' });

beforeEach(() => {
  camera.request.mockClear();
  camera.take.mockClear();
  camera.view = null;
  phone.openSettings.mockClear();
  resetHaptics();
});
afterEach(cleanup);

describe('the camera for a post', () => {
  it('asks the phone’s own question as it first opens, once, with nothing of ours before it', () => {
    open({ granted: false, status: 'undetermined', canAskAgain: true });
    expect(camera.request).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/The camera is off/)).toBeNull();
    expect(camera.view).toBeNull();
  });

  it('waits for the camera before the shutter takes, then takes a photo without its location and hands it over at once', async () => {
    const felt: string[] = [];
    const stop = onHaptic((event) => felt.push(event));
    const ways = open();
    expect(camera.view?.facing).toBe('back');
    expect(shutter().getAttribute('aria-disabled')).toBe('true');
    ready();
    expect(shutter().getAttribute('aria-disabled')).not.toBe('true');

    fireEvent.click(shutter());
    await waitFor(() => expect(ways.onPicture).toHaveBeenCalledWith({ uri: 'file:///cache/Camera/shot.jpg', contentType: 'image/jpeg', width: 1536, height: 2048 }));
    expect(camera.take).toHaveBeenCalledTimes(1);
    expect(camera.take).toHaveBeenCalledWith({ quality: 0.7, exif: false });

    // The instant print: the photo in its white frame, a knock as it lands, then into the post.
    expect(screen.getByTestId('post-camera-print').querySelector('img')?.getAttribute('src')).toBe('file:///cache/Camera/shot.jpg');
    expect(screen.queryByRole('button', { name: 'Take a photo' })).toBeNull();
    await waitFor(() => expect(ways.onDone).toHaveBeenCalledTimes(1), { timeout: 2000 });
    stop();
    expect(felt).toContain('tap');
    expect(ways.onClose).not.toHaveBeenCalled();
  });

  it('takes one photo for one press, however fast the thumb', async () => {
    const ways = open();
    ready();
    fireEvent.click(shutter());
    fireEvent.click(shutter());
    await waitFor(() => expect(ways.onPicture).toHaveBeenCalledTimes(1));
    expect(camera.take).toHaveBeenCalledTimes(1);
  });

  it('lights what is dark by itself until it is told not to, and turns to the other camera', async () => {
    open();
    await ready();
    expect(camera.view?.flash).toBe('auto');
    fireEvent.click(screen.getByRole('button', { name: 'Automatic flash' }));
    expect(camera.view?.flash).toBe('off');
    fireEvent.click(screen.getByRole('button', { name: 'Flash off' }));
    expect(camera.view?.flash).toBe('auto');

    fireEvent.click(screen.getByRole('button', { name: 'Switch camera' }));
    expect(camera.view?.facing).toBe('front');
    // The other side is not ready yet, so nothing can be taken from it.
    expect(shutter().getAttribute('aria-disabled')).toBe('true');
  });

  it('closes from its ✕, and goes to the photos already on the phone from the thumbnail', () => {
    const ways = open();
    fireEvent.click(screen.getByRole('button', { name: 'Choose from photos' }));
    expect(ways.onLibrary).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(ways.onClose).toHaveBeenCalledTimes(1);
    expect(ways.onPicture).not.toHaveBeenCalled();
  });

  it('after a refusal says where the camera is turned on, and offers the photos instead, never a dead end', () => {
    const ways = open(OFF);
    expect(camera.request).not.toHaveBeenCalled();
    expect(camera.view).toBeNull();
    expect(screen.getByText(/^The camera is off for Hevalo\. You can turn it on in your phone’s settings/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open phone settings' }));
    expect(phone.openSettings).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Choose from photos' }));
    expect(ways.onLibrary).toHaveBeenCalledTimes(1);
  });

  it('asks again where the phone still will, rather than sending anyone to settings', () => {
    open({ granted: false, status: 'denied', canAskAgain: true });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(camera.request).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Open phone settings' })).toBeNull();
  });

  it('says so when the camera cannot start, and still offers the photos', () => {
    const ways = open();
    act(() => {
      camera.view?.onMountError?.();
    });
    expect(screen.getByText('The camera isn’t available on this phone.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Take a photo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Choose from photos' }));
    expect(ways.onLibrary).toHaveBeenCalledTimes(1);
  });

  it('says when no photo came, tells Hevalo why, and takes the next one', async () => {
    const said = watchNotices();
    const ways = open();
    ready();
    const why = new Error('The photo could not be taken');
    camera.take.mockRejectedValueOnce(why);
    fireEvent.click(shutter());
    await waitFor(() => expect(said).toHaveBeenCalledWith('The photo couldn’t be saved. Please try again.'));
    expect(lost).toHaveBeenCalledWith(why);
    expect(ways.onPicture).not.toHaveBeenCalled();
    fireEvent.click(shutter());
    await waitFor(() => expect(ways.onPicture).toHaveBeenCalledTimes(1));
    expect(said).toHaveBeenCalledTimes(1);
  });

  it('says nothing of a photo that stopped because its page was left', async () => {
    const said = watchNotices();
    lost.mockClear();
    open();
    ready();
    let stop = (_why: Error): void => undefined;
    camera.take.mockReturnValueOnce(new Promise((_, no) => (stop = no)));
    fireEvent.click(shutter());
    cleanup();
    await act(async () => stop(new Error('gone')));
    expect(said).not.toHaveBeenCalled();
    expect(lost).not.toHaveBeenCalled();
  });
});
