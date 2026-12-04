// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { onHaptic, resetHaptics, setHapticDriver } from '../../feedback/haptics';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { ToyStamp } from './ToyStamp';

afterEach(() => {
  cleanup();
  resetHaptics();
});

async function tapped(reduceMotion: boolean): Promise<string[]> {
  patchReactNativeWeb({ reduceMotion });
  const restore = setHapticDriver(() => undefined);
  const felt: string[] = [];
  const stop = onHaptic((event) => felt.push(event));
  renderWithProviders(<ToyStamp toy="lessons" label="Lessons" width={112} />);
  // Reduce Motion is read after the first paint.
  await act(async () => undefined);
  await act(async () => {
    fireEvent.click(screen.getByTestId('toy-lessons'));
  });
  stop();
  restore();
  return felt;
}

describe('a toy in its stamp', () => {
  it('shows its word to everyone and keeps the toy from screen readers', () => {
    patchReactNativeWeb();
    renderWithProviders(<ToyStamp toy="dictionary" label="Dictionary" width={112} />);
    expect(screen.getByText('Dictionary')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('plays with a light tap when touched', async () => {
    expect(await tapped(false)).toEqual(['tap']);
  });

  it('stays still under Reduce Motion', async () => {
    expect(await tapped(true)).toEqual([]);
  });
});
