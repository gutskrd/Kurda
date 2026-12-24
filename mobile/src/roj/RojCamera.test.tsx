// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/*
 * The two kinds of camera as this page sees them: the one that takes one side at a time, and the view that shows both
 * at once on a phone that can. `phone.together` says which phone this is.
 */
const camera = vi.hoisted(() => ({
  take: vi.fn(),
  view: null as null | { onCameraReady?: () => void; facing?: string; flash?: string; mirror?: boolean },
}));
const phone = vi.hoisted(() => ({ together: false, takeBoth: vi.fn(), pair: null as null | { onReady?: () => void; onBroken?: () => void; flash?: string; small?: { x: number; edge: number } } }));
vi.mock('expo-camera', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    CameraView: (props: NonNullable<typeof camera.view> & { ref?: React.Ref<unknown> }) => {
      camera.view = props;
      useImperativeHandle(props.ref, () => ({ takePictureAsync: camera.take }));
      return null;
    },
    useCameraPermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, vi.fn(async () => undefined), vi.fn(async () => undefined)],
  };
});
vi.mock('../../modules/hevalo-rubiru', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    get TOGETHER() {
      return phone.together;
    },
    RubiruCamera: (props: NonNullable<typeof phone.pair> & { ref?: React.Ref<unknown> }) => {
      phone.pair = props;
      useImperativeHandle(props.ref, () => ({ takeAsync: phone.takeBoth }));
      return null;
    },
  };
});
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../legal/pictureCheck', () => ({ pictureCheckAllowed: () => true, allowsPictureCheck: async () => true }));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { RojCamera, type RojWay } from './RojCamera';
import { stageFor } from './stage';

patchReactNativeWeb({ reduceMotion: true });

const VIEW = { uri: 'file:///view.jpg', width: 1080, height: 1920 };
const FACE = { uri: 'file:///face.jpg', width: 1080, height: 1920 };
const picked = (shot: typeof VIEW) => ({ ...shot, contentType: 'image/jpeg' });

function open(way: Exclude<RojWay, 'words'> = 'rubiru') {
  const ways = { onWay: vi.fn(), onShots: vi.fn(), onLibrary: vi.fn(), onClose: vi.fn() };
  renderWithProviders(<RojCamera stage={stageFor({ width: 390, height: 700 }, 47)} foot={8} way={way} {...ways} />);
  return ways;
}
const settle = () => act(async () => undefined);
const press = (testID: string) => act(async () => void fireEvent.click(screen.getByTestId(testID)));

beforeEach(() => {
  phone.together = false;
  phone.pair = null;
  camera.view = null;
  camera.take.mockReset().mockResolvedValueOnce(VIEW).mockResolvedValueOnce(FACE);
  phone.takeBoth.mockReset().mockResolvedValue({ view: VIEW, face: FACE });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a phone that runs both cameras', () => {
  beforeEach(() => {
    phone.together = true;
  });

  it('shows both, and one press takes both at the same moment', async () => {
    const { onShots } = open();
    await settle();
    expect(camera.view).toBeNull();
    // Nothing is taken before both are showing.
    await press('roj-camera-shutter');
    expect(phone.takeBoth).not.toHaveBeenCalled();
    act(() => phone.pair!.onReady!());
    await press('roj-camera-shutter');
    expect(phone.takeBoth).toHaveBeenCalledTimes(1);
    expect(phone.takeBoth).toHaveBeenCalledWith({ bright: false });
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
  });

  it('lights the face with the screen when the flash is on', async () => {
    open();
    await settle();
    act(() => phone.pair!.onReady!());
    while (phone.pair!.flash !== 'on') await press('roj-camera-flash');
    await press('roj-camera-shutter');
    expect(phone.takeBoth).toHaveBeenCalledWith({ bright: true });
  });

  it('takes them one after the other when they do not start together', async () => {
    open();
    await settle();
    act(() => phone.pair!.onBroken!());
    expect(camera.view?.facing).toBe('back');
  });

  it('uses the one camera for a single photo', async () => {
    open('photo');
    await settle();
    expect(phone.pair).toBeNull();
    expect(camera.view?.facing).toBe('back');
  });
});

describe('a phone with one camera at a time', () => {
  it('takes what you see, then you after a count from three', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    vi.useFakeTimers();
    const { onShots } = open();
    await settle();
    act(() => camera.view!.onCameraReady!());
    await press('roj-camera-shutter');
    expect(camera.view?.facing).toBe('front');
    expect(onShots).not.toHaveBeenCalled();
    act(() => camera.view!.onCameraReady!());
    for (let i = 0; i < 5; i++) await act(async () => vi.advanceTimersByTimeAsync(1100));
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
  });

  it('lets you stay out of it', async () => {
    const { onShots } = open();
    await settle();
    act(() => camera.view!.onCameraReady!());
    await press('roj-camera-shutter');
    await press('roj-camera-without');
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), null);
  });

  it('works again after a photo that did not come back', async () => {
    camera.take.mockReset().mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce(VIEW);
    const { onShots } = open('photo');
    await settle();
    act(() => camera.view!.onCameraReady!());
    await press('roj-camera-shutter');
    expect(onShots).not.toHaveBeenCalled();
    await press('roj-camera-shutter');
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), null);
  });
});
