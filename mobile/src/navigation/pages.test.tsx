// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { pageLayout } from './pages';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../errors/crashReporting', () => ({ reportRenderError: vi.fn() }));

function BrokenPage(): React.JSX.Element {
  throw new TypeError('riddle is undefined');
}

describe('the frame every page is drawn in', () => {
  beforeEach(() => {
    vi.stubGlobal('__DEV__', false);
    // React logs the caught error on its own; it is expected here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps a page’s crash to that page, with the way back it came', async () => {
    const navigation = { goBack: vi.fn(), setOptions: vi.fn() };
    renderWithProviders(pageLayout({ children: <BrokenPage />, route: { name: 'Riddle' }, options: { presentation: 'card' }, navigation }));
    fireEvent.click(await screen.findByTestId('crash-back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('offers only another try on the home, which has nowhere to go back to', async () => {
    renderWithProviders(pageLayout({ children: <BrokenPage />, route: { name: 'Tabs' }, options: {}, navigation: { goBack: vi.fn(), setOptions: vi.fn() } }));
    expect(await screen.findByTestId('crash-retry')).toBeTruthy();
    expect(screen.queryByTestId('crash-back')).toBeNull();
  });
});
