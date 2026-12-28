// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { Providers, renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { TakeButton } from './TakeButton';

beforeEach(() => patchReactNativeWeb());
afterEach(cleanup);

const noop = (): void => undefined;
const quiet = { recording: false, busy: false, durationMs: 0, levels: [] };
const take = (level: number, durationMs = 3400) => ({ recording: true, busy: false, durationMs, levels: [level] });
/** How wide the halo round the button stands, 1 at its loudest. */
const halo = (): number => Number(/scale\(([\d.]+)\)/.exec((screen.getByTestId('lesson-take').parentElement!.parentElement!.firstElementChild as HTMLElement).style.transform)?.[1]);

describe('the speaking exercise’s button', () => {
  it('records, then stops, saying which and how long the take has run', () => {
    const record = vi.fn();
    const stop = vi.fn();
    const { rerender } = renderWithProviders(<TakeButton recorder={quiet} disabled={false} onRecord={record} onStop={stop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start recording' }));
    expect(record).toHaveBeenCalledOnce();
    rerender(<Providers><TakeButton recorder={take(-30)} disabled={false} onRecord={record} onStop={stop} /></Providers>);
    expect(screen.getByText(/^3\.4/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    expect(stop).toHaveBeenCalledOnce();
  });

  it('swells with the voice it hears, and stays small in silence', () => {
    const { rerender } = renderWithProviders(<TakeButton recorder={take(-160)} disabled={false} onRecord={noop} onStop={noop} />);
    const silent = halo();
    rerender(<Providers><TakeButton recorder={take(-6)} disabled={false} onRecord={noop} onStop={noop} /></Providers>);
    expect(halo()).toBeGreaterThan(silent + 0.1);
  });

  it('cannot be pressed while the answer is checked or the microphone made ready', () => {
    renderWithProviders(<TakeButton recorder={{ ...quiet, busy: true }} disabled={false} onRecord={noop} onStop={noop} />);
    expect(screen.getByRole('button', { name: 'Start recording' }).getAttribute('aria-disabled')).toBe('true');
  });
});
