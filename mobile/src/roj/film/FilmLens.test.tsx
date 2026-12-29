// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/** The phone's camera for videos: `end` gives back what was recorded. */
const camera = vi.hoisted(() => ({
  microphone: { granted: true, status: 'granted', canAskAgain: true },
  askMicrophone: vi.fn(async () => undefined),
  record: vi.fn(),
  stop: vi.fn(),
  view: null as null | { onCameraReady?: () => void; onMountError?: () => void; facing?: string; mute?: boolean; mode?: string; enableTorch?: boolean },
}));
vi.mock('expo-camera', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    CameraView: (props: NonNullable<typeof camera.view> & { ref?: React.Ref<unknown> }) => {
      camera.view = props;
      useImperativeHandle(props.ref, () => ({ recordAsync: camera.record, stopRecording: camera.stop }));
      return null;
    },
    useCameraPermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, vi.fn(), vi.fn()],
    useMicrophonePermissions: () => [camera.microphone, camera.askMicrophone, vi.fn()],
  };
});
vi.mock('../../../modules/hevalo-lens', async () => (await import('../../camera/testing/lens')).lensModule);
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { resetLens } from '../../camera/testing/lens';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { RojCamera, type RojWay } from '../RojCamera';
import { stageFor } from '../stage';

patchReactNativeWeb({ reduceMotion: true });

let recorded: (made: { uri: string } | undefined) => void = () => undefined;
beforeEach(() => {
  vi.useFakeTimers();
  resetLens();
  camera.microphone = { granted: true, status: 'granted', canAskAgain: true };
  camera.askMicrophone.mockClear();
  camera.record.mockReset().mockImplementation(() => new Promise((resolve) => (recorded = resolve)));
  camera.stop.mockReset().mockImplementation(() => recorded({ uri: 'file:///clip.mp4' }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function open(way: Exclude<RojWay, 'words'> = 'video', films = true) {
  const onFilm = vi.fn();
  const ways = { onWay: vi.fn(), onShots: vi.fn(), onLibrary: vi.fn(), onClose: vi.fn(), ...(films ? { onFilm } : {}) };
  const page = (now: Exclude<RojWay, 'words'>) => (
    <RojCamera
      way={now}
      stage={stageFor({ width: 390, height: 844 }, 47)}
      foot={34}
      swapped={false}
      onSwapped={() => undefined}
      corner="top-left"
      onCorner={() => undefined}
      {...ways}
    />
  );
  const shown = renderWithProviders(page(way));
  return { ...ways, onFilm, turnTo: (now: Exclude<RojWay, 'words'>) => shown.rerender(page(now)) };
}
const settle = (ms = 0) => act(async () => vi.advanceTimersByTimeAsync(ms));
const starts = async () => {
  await settle();
  act(() => camera.view?.onCameraReady?.());
};
const button = () => screen.getByTestId('roj-camera-film');

describe('the camera for a video', () => {
  it('begins with a tap and ends with another, and hands over what it recorded', async () => {
    const { onFilm } = open();
    await starts();
    expect(camera.view).toMatchObject({ mode: 'video', mute: false });
    fireEvent.click(button());
    expect(camera.record).toHaveBeenCalledWith({ maxDuration: 15, codec: 'avc1' });
    expect(button().getAttribute('aria-label')).toBe('Stop recording');
    await settle(4000);
    fireEvent.click(button());
    await settle(10);
    expect(onFilm).toHaveBeenCalledTimes(1);
    expect(onFilm).toHaveBeenCalledWith({ uri: 'file:///clip.mp4', ms: expect.any(Number) });
    expect(onFilm.mock.calls[0]![0].ms).toBeGreaterThanOrEqual(4000);
    expect(onFilm.mock.calls[0]![0].ms).toBeLessThan(4200);
  });

  it('ends by itself when the phone says its time is up', async () => {
    const { onFilm } = open();
    await starts();
    fireEvent.click(button());
    await settle(15_300);
    await act(async () => recorded({ uri: 'file:///long.mp4' }));
    expect(onFilm).toHaveBeenCalledWith({ uri: 'file:///long.mp4', ms: 15_000 });
  });

  it('waits a moment before it ends, so a slip of the finger still leaves a video', async () => {
    open();
    await starts();
    fireEvent.click(button());
    await settle(200);
    fireEvent.click(button());
    expect(camera.stop).not.toHaveBeenCalled();
    await settle(900);
    expect(camera.stop).toHaveBeenCalledTimes(1);
  });

  it('shows nothing but the picture and its button while it records', async () => {
    open();
    await starts();
    expect(screen.queryByTestId('roj-camera-turn')).not.toBeNull();
    fireEvent.click(button());
    expect(screen.queryByTestId('roj-camera-turn')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Photo' })).toBeNull();
  });

  it('throws away what was recorded when the page is left', async () => {
    const { onFilm, turnTo } = open();
    await starts();
    fireEvent.click(button());
    await settle(3000);
    turnTo('photo');
    await act(async () => recorded({ uri: 'file:///half.mp4' }));
    expect(onFilm).not.toHaveBeenCalled();
  });

  it('records without a sound where the microphone was refused', async () => {
    camera.microphone = { granted: false, status: 'denied', canAskAgain: false };
    open();
    await starts();
    expect(camera.askMicrophone).not.toHaveBeenCalled();
    expect(camera.view).toMatchObject({ mute: true });
    fireEvent.click(button());
    expect(camera.record).toHaveBeenCalled();
  });

  it('asks for the microphone only once a video is what was chosen', async () => {
    camera.microphone = { granted: false, status: 'undetermined', canAskAgain: true };
    const { turnTo } = open('photo');
    await settle();
    expect(camera.askMicrophone).not.toHaveBeenCalled();
    turnTo('video');
    await settle();
    expect(camera.askMicrophone).toHaveBeenCalledTimes(1);
  });

  it('is not offered where no video can be shared', async () => {
    open('photo', false);
    await settle();
    expect(screen.queryAllByText('Photo').length).toBeGreaterThan(0);
    expect(screen.queryByText('Video')).toBeNull();
  });
});
