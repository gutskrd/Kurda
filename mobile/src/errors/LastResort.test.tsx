// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
const reported = vi.hoisted(() => vi.fn());
vi.mock('./crashReporting', () => ({ reportRenderError: reported }));
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LastResort } from './LastResort';

/* A throw outside every provider still ends on a screen with a way back, in the app's language, with nothing else to lean on. */

afterEach(() => {
  cleanup();
  reported.mockReset();
  localStorage.clear();
  vi.restoreAllMocks();
});

const broken = { now: true };
function Providers(): React.JSX.Element {
  if (broken.now) throw new Error('a provider failed');
  return <span>the app</span>;
}

describe('LastResort', () => {
  it('shows a plain way back for a throw in the providers, reports it, and tries the app again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    broken.now = true;
    render(
      <LastResort>
        <Providers />
      </LastResort>,
    );
    await act(async () => undefined);
    expect(screen.getByTestId('last-resort')).toBeTruthy();
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(reported).toHaveBeenCalledTimes(1);
    expect(String((reported.mock.calls[0]![0] as Error).message)).toBe('a provider failed');
    broken.now = false;
    fireEvent.click(screen.getByTestId('last-resort-retry'));
    expect(screen.getByText('the app')).toBeTruthy();
  });

  it('speaks the language the app was set to', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    localStorage.setItem('kurda_locale_v1', 'nl');
    broken.now = true;
    render(
      <LastResort>
        <Providers />
      </LastResort>,
    );
    await act(async () => undefined);
    expect(screen.getByTestId('last-resort-retry').textContent).toBe('Opnieuw proberen');
  });
});
