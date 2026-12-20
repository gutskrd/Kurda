// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
const device = vi.hoisted(() => ({
  readPermission: vi.fn(async () => ({ status: 'undetermined', canAsk: true })),
  requestPermission: vi.fn(async () => ({ status: 'granted', canAsk: false })),
}));
vi.mock('../push/device', () => device);
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach } from '../testing/reach';
import { PlusWelcome } from './CheckoutMoments';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
  device.readPermission.mockClear();
  device.requestPermission.mockClear();
});

describe('the welcome after Hevalo+ begins', () => {
  it('after a free week starts, leads a phone never asked on to its own notification prompt with one Continue', async () => {
    const done = vi.fn();
    renderWithProviders(<PlusWelcome onDone={done} freeWeek />);
    await waitFor(() => expect(screen.getByText('We can send the reminder to your phone too. Your phone will ask you next.')).toBeTruthy());
    expect(screen.queryByTestId('plus-welcome-done')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(device.requestPermission).toHaveBeenCalledWith({ all: 'Notifications', messages: 'Messages' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('asks nothing of a phone that already allows notifications, or after a purchase with no free week', async () => {
    device.readPermission.mockResolvedValueOnce({ status: 'granted', canAsk: false });
    renderWithProviders(<PlusWelcome onDone={() => undefined} freeWeek />);
    await waitFor(() => expect(device.readPermission).toHaveBeenCalled());
    expect(screen.queryByTestId('plus-welcome-push')).toBeNull();
    cleanup();
    device.readPermission.mockClear();
    const done = vi.fn();
    renderWithProviders(<PlusWelcome onDone={done} />);
    fireEvent.click(screen.getByTestId('plus-welcome-done'));
    expect(done).toHaveBeenCalled();
    expect(device.readPermission).not.toHaveBeenCalled();
    expect(device.requestPermission).not.toHaveBeenCalled();
  });
});
