// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/*
 * The camera as the scanner sees it: a permission a test sets, the asks it records, and the last camera drawn, whose
 * props a test calls as the camera would when it reads a code or fails to start.
 */
const camera = vi.hoisted(() => ({
  permission: null as null | { granted: boolean; status: string; canAskAgain: boolean },
  request: vi.fn(async () => undefined),
  get: vi.fn(async () => undefined),
  view: null as null | { onBarcodeScanned?: (scan: { type: string; data: string }) => void; onMountError?: () => void; barcodeScannerSettings?: unknown },
}));
vi.mock('expo-camera', () => ({
  CameraView: (props: NonNullable<typeof camera.view>) => {
    camera.view = props;
    return null;
  },
  useCameraPermissions: () => [camera.permission, camera.request, camera.get],
}));
const phone = vi.hoisted(() => ({ openSettings: vi.fn(async () => undefined) }));
vi.mock('react-native', async () => {
  // react-native-web ships no types, and has no settings to open.
  const rn = (await import('../play/testing/native')) as unknown as Record<string, object> & { Linking: object };
  return { ...rn, Linking: { ...rn.Linking, openSettings: phone.openSettings } };
});
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { onHaptic } from '../feedback/haptics';
import { ScanCodeScreen } from './ScanCodeScreen';

patchReactNativeWeb({ reduceMotion: true });

const ME = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const FRIEND = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const signedIn = testAuth.user;
const ON = { granted: true, status: 'granted', canAskAgain: true };

beforeEach(() => {
  navigation.replace.mockReset();
  camera.request.mockClear();
  camera.view = null;
  phone.openSettings.mockClear();
  testAuth.user = { ...signedIn, id: ME };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  testAuth.user = signedIn;
});

function open(permission: typeof camera.permission = ON): void {
  camera.permission = permission;
  renderWithProviders(<ScanCodeScreen onExit={() => undefined} />);
}

const scan = (data: string): void =>
  act(() => {
    camera.view?.onBarcodeScanned?.({ type: 'qr', data });
  });

describe('scanning a friend code', () => {
  it('reads QR codes only, and opens the person a code names with one buzz', () => {
    const felt: string[] = [];
    const stop = onHaptic((event) => felt.push(event));
    open();
    expect(camera.view?.barcodeScannerSettings).toEqual({ barcodeTypes: ['qr'] });
    // The code carries its address in capitals.
    scan(`HTTPS://HEVALO.APP/ADD/${FRIEND.toUpperCase()}`);
    scan(`HTTPS://HEVALO.APP/ADD/${FRIEND.toUpperCase()}`);
    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(navigation.replace).toHaveBeenCalledWith('UserProfile', { userId: FRIEND });
    expect(felt).toEqual(['correct']);
    stop();
  });

  it('opens a profile link copied from the website too', () => {
    open();
    scan(`https://hevalo.app/app/users/${FRIEND}`);
    expect(navigation.replace).toHaveBeenCalledWith('UserProfile', { userId: FRIEND });
  });

  it('says calmly that anything else isn’t a Hevalo code, and opens nothing', () => {
    vi.useFakeTimers();
    open();
    for (const data of ['https://example.com/add/' + FRIEND, `https://hevalo.app.example.com/add/${FRIEND}`, 'hello', `hevalo://add/${FRIEND}`]) {
      scan(data);
      expect(screen.getByText('That isn’t a Hevalo code.')).toBeTruthy();
      // The note clears after a moment, so the next code is read afresh.
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.queryByText('That isn’t a Hevalo code.')).toBeNull();
    }
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('says your own code is yours', () => {
    open();
    scan(`HTTPS://HEVALO.APP/ADD/${ME.toUpperCase()}`);
    expect(screen.getByText('That’s your own code.')).toBeTruthy();
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});

describe('the camera’s permission', () => {
  it('asks at once, the tap on Scan a code being the reason, with no screen of its own first', () => {
    open({ granted: false, status: 'undetermined', canAskAgain: true });
    expect(camera.request).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(camera.view).toBeNull();
  });

  it('explains a refusal and offers the phone’s settings once the phone will not ask again', () => {
    open({ granted: false, status: 'denied', canAskAgain: false });
    expect(camera.request).not.toHaveBeenCalled();
    expect(screen.getByText(/The camera is off for Hevalo/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open phone settings' }));
    expect(phone.openSettings).toHaveBeenCalledTimes(1);
  });

  it('lets the phone ask again where it still will', () => {
    open({ granted: false, status: 'denied', canAskAgain: true });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(camera.request).toHaveBeenCalledTimes(1);
  });

  it('says so when the camera cannot start', () => {
    open();
    act(() => {
      camera.view?.onMountError?.();
    });
    expect(screen.getByText('The camera isn’t available on this phone.')).toBeTruthy();
  });
});
