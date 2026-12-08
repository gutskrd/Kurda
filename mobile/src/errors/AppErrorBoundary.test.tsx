// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { Text } from 'react-native';
import { AppErrorBoundary } from './AppErrorBoundary';
import { reportRenderError } from './crashReporting';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('./crashReporting', () => ({ reportRenderError: vi.fn() }));

function BrokenCard(): React.JSX.Element {
  throw new TypeError('lesson is undefined');
}

describe('the error boundary round the screens', () => {
  beforeEach(() => {
    // A store build: the crash screen leaves out the developer’s detail line.
    vi.stubGlobal('__DEV__', false);
    // React logs the caught error on its own; it is expected here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the crash screen and reports the error, with the components that were rendering', async () => {
    renderWithProviders(
      <AppErrorBoundary>
        <BrokenCard />
      </AppErrorBoundary>,
    );
    expect(await screen.findByTestId('crash-retry')).toBeTruthy();
    // The puzzled Hevalo the offline state wears, not a red alarm: it is never the reader's doing.
    expect(within(screen.getByTestId('crash-art')).getByTestId('hevalo-peek')).toBeTruthy();
    expect(reportRenderError).toHaveBeenCalledTimes(1);
    const [error, componentStack] = vi.mocked(reportRenderError).mock.calls[0]!;
    expect((error as Error).message).toBe('lesson is undefined');
    expect(componentStack).toContain('BrokenCard');
    // Round the whole app there is nowhere to go back to.
    expect(screen.queryByTestId('crash-back')).toBeNull();
  });

  it('keeps a page’s trouble to that page, with the way back it came beside another try', async () => {
    const back = vi.fn();
    renderWithProviders(
      <>
        <AppErrorBoundary onBack={back}>
          <BrokenCard />
        </AppErrorBoundary>
        <Text>The rest of the app</Text>
      </>,
    );
    expect(await screen.findByTestId('crash-retry')).toBeTruthy();
    expect(screen.getByText('The rest of the app')).toBeTruthy();
    fireEvent.click(screen.getByTestId('crash-back'));
    expect(back).toHaveBeenCalledTimes(1);
  });
});
