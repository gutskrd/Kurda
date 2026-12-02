// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

/** The phone's network and the app's place on screen, moved by hand. */
const phone = vi.hoisted(() => ({
  net: new Set<(state: { isConnected: boolean | null }) => void>(),
  app: new Set<(state: string) => void>(),
  wake: vi.fn(),
}));
vi.mock('@react-native-community/netinfo', () => ({
  default: {
    addEventListener: (listener: (state: { isConnected: boolean | null }) => void) => {
      phone.net.add(listener);
      listener({ isConnected: true });
      return () => phone.net.delete(listener);
    },
  },
}));
vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_type: string, listener: (state: string) => void) => {
      phone.app.add(listener);
      return { remove: () => phone.app.delete(listener) };
    },
  },
}));
vi.mock('./CheckoutProvider', () => ({ useCheckout: () => ({ wake: phone.wake }) }));
import { act, cleanup, render } from '@testing-library/react';
import { CheckoutWake } from './CheckoutWake';

const go = (state: string) => act(() => phone.app.forEach((l) => l(state)));
const online = (isConnected: boolean) => act(() => phone.net.forEach((l) => l({ isConnected })));

afterEach(() => {
  cleanup();
  phone.wake.mockClear();
});

describe('waking the checkout', () => {
  it('wakes it back from the background and back online, not at the first report on startup', () => {
    render(<CheckoutWake />);
    expect(phone.wake).not.toHaveBeenCalled();
    go('background');
    go('active');
    expect(phone.wake).toHaveBeenCalledTimes(1);
    online(true);
    expect(phone.wake).toHaveBeenCalledTimes(1);
    online(false);
    online(true);
    expect(phone.wake).toHaveBeenCalledTimes(2);
  });

  it('stops listening once gone', () => {
    const { unmount } = render(<CheckoutWake />);
    unmount();
    expect(phone.net.size).toBe(0);
    expect(phone.app.size).toBe(0);
  });
});
