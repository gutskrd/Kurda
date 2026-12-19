// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { act, cleanup, render } from '@testing-library/react';
import { GARDEN_FIRST_WELL, GARDEN_MIDDLE } from '@kurda/shared';
import { Animated } from 'react-native';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { GardenScene, type SceneThing } from './GardenScene';

/* How the phone's garden scene draws its things: each fills its own square's box, and a planted one rises out of the ground. */

patchReactNativeWeb();

const OAK: SceneThing = { id: 'oak', kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 2, ready: false, level: 1 };
const WELL: SceneThing = { id: 'well', kind: 'well', ...GARDEN_FIRST_WELL, stage: 0, ready: false, level: 1 };
const PLANTED: ReadonlySet<string> = new Set(['oak']);

/** The picture drawn for a thing, found by its file, leaving out its shadow. */
const picture = (root: HTMLElement, name: string) => {
  const img = [...root.querySelectorAll('img')].find((i) => {
    const src = i.getAttribute('src') ?? '';
    return src.includes(`/${name}`) && !src.includes('.shadow.');
  });
  if (!img?.parentElement?.parentElement) throw new Error(`no picture for ${name}`);
  return { layer: img.parentElement, thing: img.parentElement.parentElement };
};

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('garden scene on the phone', () => {
  it('draws each thing at the size of its square’s box, not at its picture file’s own size', () => {
    const { container } = render(<GardenScene level={1} things={[OAK]} width={360} label="garden" />);
    const { layer, thing } = picture(container, 'beru-2');
    expect(getComputedStyle(layer).width).toBe('100%');
    expect(getComputedStyle(layer).height).toBe('100%');
    expect(parseFloat(thing.style.width)).toBeGreaterThan(0);
  });

  it('raises a planted thing out of the ground and drops anything else in from above', () => {
    const { rerender } = render(<GardenScene level={1} things={[]} width={360} label="garden" sprout={PLANTED} />);
    const set = vi.spyOn(Animated.Value.prototype, 'setValue');
    act(() => rerender(<GardenScene level={1} things={[OAK, WELL]} width={360} label="garden" sprout={PLANTED} />));
    const starts = set.mock.calls.map(([value]) => value);
    // The oak starts small at its foot; the well starts a little above its square (the wind's lean stays within ±1).
    expect(starts.filter((value) => value === 0.15)).toHaveLength(1);
    expect(starts.filter((value) => value < -1)).toHaveLength(1);
  });
});
