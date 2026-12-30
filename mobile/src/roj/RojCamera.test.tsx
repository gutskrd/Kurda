// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/** Whether the phone has said yes to the camera. */
const asked = vi.hoisted(() => ({ granted: true, request: vi.fn(async () => undefined) }));
/** The camera of a phone without Hevalo's own, one side at a time. */
const spare = vi.hoisted(() => ({
  take: vi.fn(),
  view: null as null | { onCameraReady?: () => void; onMountError?: () => void; facing?: string; flash?: string; mirror?: boolean },
}));
vi.mock('expo-camera', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    CameraView: (props: NonNullable<typeof spare.view> & { ref?: React.Ref<unknown> }) => {
      spare.view = props;
      useImperativeHandle(props.ref, () => ({ takePictureAsync: spare.take }));
      return null;
    },
    useMicrophonePermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, vi.fn(), vi.fn()],
    useCameraPermissions: () => [{ granted: asked.granted, status: asked.granted ? 'granted' : 'undetermined', canAskAgain: true }, asked.request, vi.fn(async () => undefined)],
  };
});
vi.mock('../../modules/hevalo-lens', async () => (await import('../camera/testing/lens')).lensModule);
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../legal/pictureCheck', () => ({ pictureCheckAllowed: () => true, allowsPictureCheck: async () => true }));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import type { RojCorner } from '@kurda/shared';
import { FACE, VIEW, phone, resetLens, say } from '../camera/testing/lens';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { RojCamera, waysFit, type RojWay } from './RojCamera';
import { stageFor } from './stage';

patchReactNativeWeb({ reduceMotion: true });

const picked = (shot: typeof VIEW) => ({ ...shot, contentType: 'image/jpeg' });

/** The camera with its page's part: which one is large, and in which corner the small one stands. */
function open(way: Exclude<RojWay, 'words'> = 'rubiru', post = false, height = 700) {
  const ways = { onWay: vi.fn(), onShots: vi.fn(), onLibrary: vi.fn(), onClose: vi.fn() };
  const stood = { swapped: false, corner: 'top-left' as RojCorner };
  function Page(): React.JSX.Element {
    const [swapped, setSwapped] = useState(false);
    const [corner, setCorner] = useState<RojCorner>('top-left');
    Object.assign(stood, { swapped, corner });
    return <RojCamera stage={stageFor({ width: 390, height }, 47)} foot={8} way={way} swapped={swapped} onSwapped={setSwapped} corner={corner} onCorner={setCorner} post={post} {...ways} />;
  }
  renderWithProviders(<Page />);
  return { ...ways, stood };
}
const settle = () => act(async () => undefined);
const press = (testID: string) => act(async () => void fireEvent.click(screen.getByTestId(testID)));
/** The finger lands on the shutter and has not lifted yet. */
const land = () => act(async () => void fireEvent.mouseDown(screen.getByTestId('roj-camera-shutter')));
const spareReady = () => act(async () => spare.view!.onCameraReady!());
/** The count from three, and the photo at its end. */
async function countDown(): Promise<void> {
  for (let i = 0; i < 5; i++) await act(async () => void (await vi.advanceTimersByTimeAsync(1100)));
}

beforeEach(() => {
  resetLens();
  asked.granted = true;
  asked.request.mockClear();
  spare.view = null;
  spare.take.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a phone that runs both cameras', () => {
  it('shows both, and takes both at the moment the finger lands', async () => {
    let started = (): void => undefined;
    phone.open.mockImplementationOnce(() => new Promise((resolve) => (started = resolve)));
    const { onShots } = open();
    await settle();
    expect(phone.open).toHaveBeenCalledWith(['back', 'front']);
    // Nothing is taken before both are showing.
    await land();
    expect(phone.take).not.toHaveBeenCalled();
    await act(async () => started());
    await land();
    expect(phone.take).toHaveBeenCalledTimes(1);
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
    // The finger lifting is not a second photo.
    await act(async () => void fireEvent.mouseUp(screen.getByTestId('roj-camera-shutter')));
    await press('roj-camera-shutter');
    expect(phone.take).toHaveBeenCalledTimes(1);
  });

  it('trades the large one and the small one with a tap on either, before anything is taken', async () => {
    const { onShots, stood } = open();
    await settle();
    await press('roj-swap');
    expect(stood.swapped).toBe(true);
    await press('roj-camera-turn');
    expect(stood.swapped).toBe(false);
    await press('roj-swap');
    // Both cameras stay on: trading them starts nothing again.
    expect(phone.open).toHaveBeenCalledTimes(1);
    await press('roj-camera-shutter');
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
  });

  it('takes the photo with a volume button too', async () => {
    const { onShots } = open();
    await settle();
    await act(async () => say('onButton'));
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
  });

  it('lights what is dark by itself, until it is told not to', async () => {
    open();
    await settle();
    await press('roj-camera-shutter');
    expect(phone.take).toHaveBeenLastCalledWith({ light: true });
    await press('roj-camera-light');
    await press('roj-camera-shutter');
    expect(phone.take).toHaveBeenLastCalledWith({ light: false });
  });

  it('goes nearer with a tap, on the large one', async () => {
    open();
    await settle();
    expect(screen.getByText('1×')).toBeTruthy();
    await press('roj-camera-near');
    expect(phone.near).toHaveBeenLastCalledWith('back', 2);
    await press('roj-camera-near');
    expect(phone.near).toHaveBeenLastCalledWith('back', 0.5);
    await press('roj-swap');
    await press('roj-camera-near');
    expect(phone.near).toHaveBeenLastCalledWith('front', 2);
  });

  it('takes them one after the other when they do not start together, or stop', async () => {
    phone.open.mockRejectedValueOnce(new Error('no'));
    open();
    await settle();
    expect(phone.open).toHaveBeenLastCalledWith(['back']);
    expect(screen.getByTestId('roj-next-front')).toBeTruthy();
    cleanup();
    resetLens();
    open();
    await settle();
    await act(async () => say('onLost'));
    expect(phone.open).toHaveBeenLastCalledWith(['back']);
  });

  it('runs one camera for a single photo, from the side that was turned to', async () => {
    const { onShots } = open('photo');
    await settle();
    expect(phone.open).toHaveBeenLastCalledWith(['back']);
    await press('roj-camera-turn');
    expect(phone.open).toHaveBeenLastCalledWith(['front']);
    await press('roj-camera-shutter');
    expect(onShots).toHaveBeenCalledWith(picked(FACE), null);
  });

  it('lets the camera go with the page', async () => {
    open();
    await settle();
    cleanup();
    expect(phone.close).toHaveBeenCalled();
  });
});

describe('a phone with one camera at a time', () => {
  beforeEach(() => {
    phone.together = false;
  });

  it('takes what you see, then you after a count from three', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    vi.useFakeTimers();
    const { onShots } = open();
    await settle();
    await press('roj-camera-shutter');
    expect(phone.open).toHaveBeenLastCalledWith(['front']);
    expect(screen.getByText('Now you!')).toBeTruthy();
    expect(onShots).not.toHaveBeenCalled();
    await countDown();
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
  });

  it('takes you first when you are the large one, then what you see', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    vi.useFakeTimers();
    const { onShots, stood } = open();
    await settle();
    await press('roj-swap');
    expect(screen.getByTestId('roj-next-back')).toBeTruthy();
    await press('roj-camera-shutter');
    expect(screen.getByText('Now what you see!')).toBeTruthy();
    await countDown();
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
    expect(stood.swapped).toBe(true);
  });

  it('keeps just the first when that is enough', async () => {
    const { onShots } = open();
    await settle();
    await press('roj-camera-shutter');
    await press('roj-camera-one');
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), null);
  });

  it('works again after a photo that did not come back', async () => {
    phone.take.mockRejectedValueOnce(new Error('no'));
    const { onShots } = open('photo');
    await settle();
    await press('roj-camera-shutter');
    expect(onShots).not.toHaveBeenCalled();
    await press('roj-camera-shutter');
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), null);
  });
});

describe('a phone without Hevalo’s own camera', () => {
  it('takes them one after the other with the other one', async () => {
    phone.has = false;
    spare.take.mockResolvedValueOnce(VIEW).mockResolvedValueOnce(FACE);
    const { onShots } = open();
    await settle();
    expect(spare.view).toMatchObject({ facing: 'back', flash: 'auto', mirror: true });
    // It cannot say how near it looks, so nothing offers to change it.
    expect(screen.queryByTestId('roj-camera-near')).toBeNull();
    await spareReady();
    await press('roj-camera-shutter');
    expect(spare.view).toMatchObject({ facing: 'front', flash: 'off' });
    await spareReady();
    await press('roj-camera-shutter');
    expect(onShots).toHaveBeenCalledWith(picked(VIEW), picked(FACE));
  });

  it('says so when no camera starts, and still offers the photos', async () => {
    phone.has = false;
    const { onLibrary } = open();
    await settle();
    await act(async () => spare.view!.onMountError!());
    expect(screen.queryByTestId('roj-camera-shutter')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Choose from photos' }));
    expect(onLibrary).toHaveBeenCalledTimes(1);
  });
});

describe('the camera behind the “+”', () => {
  it('offers a photo, both sides, writing and a poll, the last two leading on to their own page', async () => {
    const { onWay } = open('photo', true);
    await settle();
    expect(screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'))).toEqual(['Photo', 'Rûbirû']);
    expect(screen.getByRole('tab', { name: 'Photo' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Write' }));
    fireEvent.click(screen.getByRole('button', { name: 'Poll' }));
    expect(onWay.mock.calls.flat()).toEqual(['words', 'poll']);
  });

  it('keeps the shutter whole in half a screen, where its neighbours have no room', async () => {
    open('photo', false, 260);
    await settle();
    expect(screen.getByTestId('roj-camera-shutter')).toBeTruthy();
    expect(screen.queryByTestId('roj-camera-library')).toBeNull();
    expect(screen.queryByTestId('roj-camera-turn')).toBeNull();
  });

  it('waits to be opened the first time, so writing or choosing a photo asks for nothing', async () => {
    asked.granted = false;
    const { onLibrary } = open('photo', true);
    await settle();
    expect(phone.open).not.toHaveBeenCalled();
    expect(asked.request).not.toHaveBeenCalled();
    expect(screen.queryByTestId('roj-camera-shutter')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Choose from photos' }));
    expect(onLibrary).toHaveBeenCalledTimes(1);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Tap to open the camera' })));
    expect(asked.request).toHaveBeenCalledTimes(1);
  });

  it('asks at once on the day’s own page, where the camera is the point', async () => {
    asked.granted = false;
    open('photo');
    await settle();
    expect(asked.request).toHaveBeenCalledTimes(1);
  });
});

describe('the row under the camera', () => {
  it('stands evenly while every word fits its share, and else gives each word its own', () => {
    expect(waysFit([], 296)).toEqual({ fit: 1, even: true });
    expect(waysFit([46, 58, 44, 34], 360)).toEqual({ fit: 1, even: true });
    expect(waysFit([40, 58, 80, 68], 296)).toEqual({ fit: 1, even: false });
    // All of them shrink alike, and never to nothing.
    const tight = waysFit([50, 58, 90, 98], 296);
    expect(tight.even).toBe(false);
    expect(tight.fit).toBeGreaterThan(0.8);
    expect(tight.fit).toBeLessThan(1);
    expect(waysFit([200, 200, 200, 200], 296).fit).toBe(0.55);
  });
});
