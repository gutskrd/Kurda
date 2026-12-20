// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * The fades by hand: each records whether it was stopped, and the test ends it. Stopping a value stops whatever runs on
 * it, so a stopped fade-out after the fade-in began would leave the tile's value hidden.
 */
const fades: { to: number; stopped: boolean; end: (finished: boolean) => void }[] = [];
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

import { act, cleanup, screen } from '@testing-library/react';
import { Animated } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { QuickTile } from './list';

patchReactNativeWeb({ reduceMotion: false });

beforeEach(() => {
  vi.spyOn(Animated, 'timing').mockImplementation((_value, config) => {
    const fade = { to: Number(config.toValue), stopped: false, end: (_: boolean) => undefined as void };
    fades.push(fade);
    return {
      start: (done?: (r: { finished: boolean }) => void) => {
        fade.end = (finished) => done?.({ finished });
      },
      stop: () => {
        fade.stopped = true;
        fade.end(false);
      },
      reset: () => undefined,
    };
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  fades.length = 0;
});

describe('a quick tile', () => {
  it('fades its new value in after a tap and never stops that fade-in', async () => {
    const { rerender } = renderWithProviders(<QuickTile icon="speaker-high" name="Sounds" value="On" onPress={() => undefined} />);
    rerender(<QuickTile icon="speaker-high" name="Sounds" value="Off" onPress={() => undefined} />);
    const out = fades.find((f) => f.to === 0)!;
    expect(out).toBeTruthy();
    await act(async () => out.end(true));
    const back = fades.find((f) => f.to === 1)!;
    expect(back).toBeTruthy();
    expect(screen.getByText('Off')).toBeTruthy();
    expect(out.stopped).toBe(false);
    expect(back.stopped).toBe(false);
  });

  it('stops a fade-out still under way when the value changes again, and shows the latest', async () => {
    const { rerender } = renderWithProviders(<QuickTile icon="palette" name="Appearance" value="Light" onPress={() => undefined} />);
    rerender(<QuickTile icon="palette" name="Appearance" value="Dark" onPress={() => undefined} />);
    rerender(<QuickTile icon="palette" name="Appearance" value="System" onPress={() => undefined} />);
    expect(fades[0]!.stopped).toBe(true);
    await act(async () => fades.at(-1)!.end(true));
    expect(screen.getByText('System')).toBeTruthy();
  });
});
