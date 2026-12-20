// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GARDEN_FIRST_WELL, GARDEN_MIDDLE } from '@kurda/shared';
import { Animated } from 'react-native';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { ThemeProvider } from '../theme/ThemeProvider';
import { GardenScene, thingPoint, type SceneThing } from './GardenScene';

/* How the phone's garden scene draws its things: each fills its own square's box, and a planted one rises out of the ground. */

patchReactNativeWeb();

const OAK: SceneThing = { id: 'oak', kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 2, ready: false, level: 1 };
const WELL: SceneThing = { id: 'well', kind: 'well', ...GARDEN_FIRST_WELL, stage: 0, ready: false, level: 1 };
const PLANTED: ReadonlySet<string> = new Set(['oak']);
/** Ripe tomatoes just behind the oak, whose crown hides them from the front. */
const TOMATOES: SceneThing = { id: 'tom', kind: 'tomatoes', u: GARDEN_MIDDLE - 1, v: GARDEN_MIDDLE - 1, stage: 2, ready: true, level: 1, pays: 3 };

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

  it('draws a ready crop’s sign over the tree in front of it, and a tap on the sign picks the crop', () => {
    const onThing = vi.fn();
    const { container } = render(
      <ThemeProvider>
        <GardenScene level={1} things={[TOMATOES, OAK]} width={360} label="garden" onThing={onThing} />
      </ThemeProvider>,
    );
    const oak = picture(container, 'beru-2').thing;
    const sign = screen.getByTestId('garden-ready-sign');
    expect(oak.contains(sign)).toBe(false);
    expect(oak.compareDocumentPosition(sign) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The sign's middle, just above the top of the tomatoes' picture, where the oak's crown is painted too.
    const left = parseFloat(sign.style.left) + 15;
    const top = parseFloat(sign.style.top) + 15;
    expect(thingPoint(1, 360, [TOMATOES, OAK], 'tom')).not.toBeNull();
    const touch = screen.getByTestId('garden-touch');
    fireEvent.mouseDown(touch, { clientX: left, clientY: top, pageX: left, pageY: top, button: 0 });
    fireEvent.mouseUp(touch, { clientX: left, clientY: top, pageX: left, pageY: top, button: 0 });
    expect(onThing).toHaveBeenCalledWith('tom');
  });
});
