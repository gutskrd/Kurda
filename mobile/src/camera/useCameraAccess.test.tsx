// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const camera = vi.hoisted(() => ({
  permission: null as null | { granted: boolean; status: string; canAskAgain: boolean },
  request: vi.fn(async () => undefined),
  get: vi.fn(async () => undefined),
}));
vi.mock('expo-camera', () => ({ useCameraPermissions: () => [camera.permission, camera.request, camera.get] }));
/** Whether the person said yes before, and what they answer when asked now. */
const check = vi.hoisted(() => ({ known: true, ask: vi.fn(async () => true) }));
vi.mock('../legal/pictureCheck', () => ({ pictureCheckAllowed: () => check.known, allowsPictureCheck: check.ask }));
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { AppState } from 'react-native';
import { act, cleanup } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { useCameraAccess, type CameraAccess } from './useCameraAccess';

const ON = { granted: true, status: 'granted', canAskAgain: true };
const UNASKED = { granted: false, status: 'undetermined', canAskAgain: true };
const REFUSED = { granted: false, status: 'denied', canAskAgain: false };

let access: CameraAccess;
const onNoCheck = vi.fn();
function Camera({ wanted, rests }: { wanted?: boolean; rests?: boolean }): null {
  access = useCameraAccess({ wanted, rests, onNoCheck });
  return null;
}
async function open(permission: typeof camera.permission, wanted?: boolean, rests?: boolean): Promise<void> {
  camera.permission = permission;
  renderWithProviders(<Camera wanted={wanted} rests={rests} />);
  await act(async () => undefined);
}
beforeEach(() => {
  check.known = true;
  check.ask.mockReset().mockResolvedValue(true);
  [camera.request, camera.get, onNoCheck].forEach((spy) => spy.mockClear());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('whether the camera may be used', () => {
  it('is on at once for someone who agreed before', async () => {
    await open(ON);
    expect(access.state).toBe('on');
    expect(check.ask).not.toHaveBeenCalled();
    expect(camera.request).not.toHaveBeenCalled();
  });

  it('has the phone ask its own question once, as the camera opens', async () => {
    await open(UNASKED);
    expect(access.state).toBe('waiting');
    expect(camera.request).toHaveBeenCalledTimes(1);
  });

  it('asks about the picture check first, and leaves the camera alone after a no', async () => {
    check.known = false;
    check.ask.mockResolvedValue(false);
    await open(UNASKED);
    expect(onNoCheck).toHaveBeenCalledTimes(1);
    expect(camera.request).not.toHaveBeenCalled();
  });

  it('asks nothing while no camera is wanted', async () => {
    check.known = false;
    await open(UNASKED, false);
    expect(check.ask).not.toHaveBeenCalled();
    expect(camera.request).not.toHaveBeenCalled();
  });

  it('rests until it is opened where it need not be used, and rests again after a no to the picture check', async () => {
    check.known = false;
    await open(UNASKED, undefined, true);
    expect(access.state).toBe('resting');
    expect(check.ask).not.toHaveBeenCalled();
    expect(camera.request).not.toHaveBeenCalled();
    check.ask.mockResolvedValueOnce(false);
    await act(async () => access.open());
    expect(onNoCheck).toHaveBeenCalledTimes(1);
    expect(access.state).toBe('resting');
    expect(camera.request).not.toHaveBeenCalled();
    await act(async () => access.open());
    expect(camera.request).toHaveBeenCalledTimes(1);
  });

  it('does not rest for someone who has used it before, nor for one who refused it', async () => {
    await open(ON, undefined, true);
    expect(access.state).toBe('on');
    cleanup();
    await open(REFUSED, undefined, true);
    expect(access.state).toBe('off');
  });

  it('reads a refusal again when the app is come back to', async () => {
    const heard: ((state: string) => void)[] = [];
    vi.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      heard.push(listener as (state: string) => void);
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    await open(REFUSED);
    expect(access).toMatchObject({ state: 'off', mayAsk: false });
    heard.forEach((listener) => listener('background'));
    expect(camera.get).not.toHaveBeenCalled();
    heard.forEach((listener) => listener('active'));
    expect(camera.get).toHaveBeenCalled();
  });
});
