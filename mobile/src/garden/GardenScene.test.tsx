// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { GARDEN_FIRST_WELL, GARDEN_MAIL_LAID, GARDEN_MIDDLE, WAITING_PLACE, gardenCamera, gardenLight, squareMiddle, visitorBox, type GardenLevel, type GardenVisitorKey } from '@kurda/shared';
import { Animated } from 'react-native';
import { onHaptic, resetHaptics, type HapticEvent } from '../feedback/haptics';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { drag, touch, type At } from '../testing/finger';
import { ThemeProvider } from '../theme/ThemeProvider';
import { GardenScene, thingPoint, type SceneThing } from './GardenScene';

/*
 * How the phone's garden scene draws its things: each fills its own square's box, and a planted one rises out of the
 * ground; and what a finger does on it: taps, carries a thing held still, or draws a path.
 */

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
  // The picture lies in the part that sways, that in the one a finger presses, and that in the thing's own box on its square.
  const sways = img?.parentElement?.parentElement;
  const thing = sways?.parentElement?.parentElement;
  if (!img?.parentElement || !sways || !thing) throw new Error(`no picture for ${name}`);
  return { layer: img.parentElement, sways, thing };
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

  it('sways a plant and the light on it as one part, and bobs every sign as one', () => {
    render(
      <ThemeProvider>
        <GardenScene level={1} things={[OAK, TOMATOES]} width={360} label="garden" light={gardenLight(new Date(2026, 5, 1, 23), 'default')} onThing={() => undefined} />
      </ThemeProvider>,
    );
    const { layer, sways, thing } = picture(screen.getByTestId('garden-scene'), 'beru-2');
    // The picture and its light: neither moves in itself.
    expect(sways.childElementCount).toBe(2);
    expect(thing.contains(sways)).toBe(true);
    for (const still of sways.children) expect((still as HTMLElement).style.transform).toBe('');
    expect(layer.style.transform).toBe('');
    expect(sways.style.transform).toContain('skewX');
    const sign = screen.getByTestId('garden-ready-sign');
    expect(sign.style.transform).not.toContain('translate');
    expect(sign.parentElement!.style.transform).toContain('translateY');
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

/** Long enough to lift a thing. */
const HELD = 320;
const LEVEL: GardenLevel = 2;
const M = GARDEN_MIDDLE;

describe('a finger on the garden', () => {
  let felt: HapticEvent[] = [];
  let stop = (): void => undefined;

  beforeEach(() => {
    vi.useRealTimers();
    resetHaptics();
    felt = [];
    stop = onHaptic((e) => felt.push(e));
  });
  afterEach(() => stop());

  /** A garden 360 points wide that keeps what is set down in it, and the point of the screen each square's middle is at. */
  function open(props: Partial<Parameters<typeof GardenScene>[0]> = {}, first: readonly SceneThing[] = [OAK]) {
    const told = { carry: vi.fn(), drop: vi.fn(), thing: vi.fn(), refuse: vi.fn(), closed: vi.fn() };
    function Garden(): React.JSX.Element {
      const [things, setThings] = useState(first);
      return (
        <ThemeProvider>
          <GardenScene
            level={LEVEL}
            things={things}
            width={360}
            label="garden"
            onThing={told.thing}
            onCarry={told.carry}
            onDrop={(id, u, v) => {
              told.drop(id, u, v);
              setThings((all) => all.map((x) => (x.id === id ? { ...x, u, v } : x)));
            }}
            onRefuse={told.refuse}
            onDropClosed={told.closed}
            {...props}
          />
        </ThemeProvider>
      );
    }
    render(<Garden />);
    const view = gardenCamera(props.level ?? LEVEL);
    const k = 360 / view.width;
    const at = (u: number, v: number): [number, number] => {
      const [x, y] = squareMiddle(u, v);
      return [(x - view.left) * k, (y - view.top) * k];
    };
    return { layer: screen.getByTestId('garden-touch'), told, at, by: (from: At, to: At): At => [to[0] - from[0], to[1] - from[1]] };
  }

  /** How far the carried picture has been moved from where its thing stood, in points. */
  const moved = (): number[] => [...screen.getByTestId('garden-carried').style.transform.matchAll(/translate[XY]\((-?[\d.e-]+)px\)/g)].map((m) => Number(m[1]));
  const standing = (id: string): string => screen.getByTestId(`garden-thing-${id}`).style.left;

  it('keeps a lifted thing under the finger, without drawing the garden again while it moves', async () => {
    // Asked for with every drawing of the garden.
    const thingLabel = vi.fn(() => 'Oak');
    const { layer, told, at, by } = open({ thingLabel });
    const from = at(M, M);
    const up = await drag(layer, [4, 0], { from, hold: HELD, lift: false });
    expect(told.carry.mock.calls).toEqual([['oak']]);
    const [x, y] = moved();
    expect(x).toBeCloseTo(4, 3);
    // It rides a little above the ground it is held over.
    expect(y).toBeLessThan(0);
    thingLabel.mockClear();
    const way = by(from, at(M + 1, M));
    fireEvent.mouseMove(layer, { clientX: from[0] + way[0], clientY: from[1] + way[1] });
    expect(moved()[0]).toBeCloseTo(way[0], 3);
    expect(moved()[1]).toBeCloseTo(y! + way[1], 3);
    expect(screen.getByTestId('garden-square-free').style.opacity).toBe('1');
    expect(thingLabel).not.toHaveBeenCalled();
    act(() => up());
    // Lifted, then over one other square.
    expect(felt).toEqual(['hold', 'select']);
  });

  it('sets a lifted thing down on the square under the finger, however fast it was let go', async () => {
    const { layer, told, at, by } = open();
    const was = standing('oak');
    const from = at(M, M);
    await act(async () => void (await drag(layer, by(from, at(M, M + 1)), { from, hold: HELD, flick: true })));
    expect(told.drop.mock.calls).toEqual([['oak', M, M + 1]]);
    expect(told.carry.mock.calls).toEqual([['oak'], [null]]);
    expect(standing('oak')).not.toBe(was);
    expect(screen.queryByTestId('garden-carried')).toBeNull();
    // Lifted again at once, it is carried from where it now stands.
    const next = at(M, M + 1);
    await act(async () => void (await drag(layer, by(next, at(M, M)), { from: next, hold: HELD })));
    expect(told.drop.mock.calls.at(-1)).toEqual(['oak', M, M]);
    expect(standing('oak')).toBe(was);
    expect(told.thing).not.toHaveBeenCalled();
  });

  it('puts a lifted thing back where it stood when it is let go there, taken, or on closed land', async () => {
    const { layer, told, at, by } = open({}, [OAK, WELL]);
    const was = standing('oak');
    const from = at(M, M);
    await act(async () => void (await drag(layer, [4, 2], { from, hold: HELD })));
    expect(screen.queryByTestId('garden-refused')).toBeNull();
    await act(async () => void (await drag(layer, by(from, at(WELL.u, WELL.v)), { from, hold: HELD })));
    expect(told.refuse).toHaveBeenCalledWith('oak', WELL.u, WELL.v);
    expect(told.closed).not.toHaveBeenCalled();
    await act(async () => void (await drag(layer, by(from, at(M, M + 3)), { from, hold: HELD })));
    expect(told.closed).toHaveBeenCalledWith('oak');
    expect(screen.getByTestId('garden-refused')).toBeTruthy();
    expect(standing('oak')).toBe(was);
    expect(told.drop).not.toHaveBeenCalled();
    expect(told.carry).toHaveBeenLastCalledWith(null);
  });

  it('leaves a finger that moves before the hold is over to the page', async () => {
    const { layer, told, at } = open();
    await act(async () => void (await drag(layer, [0, 60], { from: at(M, M) })));
    await act(() => new Promise((go) => setTimeout(go, HELD)));
    expect(told.carry).not.toHaveBeenCalled();
    expect(told.thing).not.toHaveBeenCalled();
    expect(felt).toEqual([]);
  });

  it('takes two fingers for a pinch before the lift, and keeps what is lifted when a second one lands', async () => {
    const { layer, told, at } = open();
    const one = at(M, M);
    const two: At = [one[0] + 40, one[1]];
    const wait = (): Promise<void> => act(() => new Promise<void>((go) => setTimeout(go, HELD)));
    touch(layer, 'touchstart', [one]);
    touch(layer, 'touchstart', [one, two]);
    await wait();
    touch(layer, 'touchend', [], [one, two]);
    expect(told.carry).not.toHaveBeenCalled();
    touch(layer, 'touchstart', [one]);
    await wait();
    touch(layer, 'touchstart', [one, two]);
    touch(layer, 'touchmove', [one, two]);
    const before = moved()[0]!;
    touch(layer, 'touchmove', [one, two].map(([x, y]): At => [x! + 10, y!]));
    expect(moved()[0]).toBeCloseTo(before + 10, 3);
    touch(layer, 'touchend', [], [one, two]);
    expect(told.carry.mock.calls).toEqual([['oak'], [null]]);
  });

  it('sends a lifted thing home when the phone takes the finger away', async () => {
    const { layer, told, at } = open();
    const [x, y] = at(M, M);
    touch(layer, 'touchstart', [[x, y]]);
    await act(() => new Promise((go) => setTimeout(go, HELD)));
    const to = at(M + 1, M);
    touch(layer, 'touchmove', [to]);
    act(() => void document.dispatchEvent(new Event('touchcancel')));
    expect(told.carry).toHaveBeenLastCalledWith(null);
    expect(told.drop).not.toHaveBeenCalled();
    expect(screen.queryByTestId('garden-carried')).toBeNull();
  });

  it('counts a long rest on something it cannot lift as a tap', async () => {
    const onPlace = vi.fn();
    const { layer, told } = open({ onPlace });
    const view = gardenCamera(LEVEL);
    const k = 360 / view.width;
    await act(async () => void (await drag(layer, [0, 0], { from: [(90 - view.left) * k, (318 - view.top) * k], hold: HELD })));
    expect(onPlace.mock.calls).toEqual([['hut']]);
    expect(told.carry).not.toHaveBeenCalled();
  });

  it('lays each square a finger draws over once, from the one it came down on, and tells a tap from it', async () => {
    const onPaint = vi.fn();
    const onPainting = vi.fn();
    const onPaintClosed = vi.fn();
    const { layer, at, by } = open({ onThing: undefined, onDrop: undefined, onPaint, onPainting, onPaintClosed });
    const from = at(M - 1, M);
    await act(async () => void (await drag(layer, by(from, at(M + 1, M)), { from, steps: 12 })));
    expect(onPaint.mock.calls).toEqual([
      [M - 1, M, false],
      [M, M, false],
      [M + 1, M, false],
    ]);
    expect(onPainting.mock.calls).toEqual([[true], [false]]);
    fireEvent.mouseDown(layer, { clientX: from[0], clientY: from[1] });
    fireEvent.mouseUp(layer, { clientX: from[0], clientY: from[1] });
    expect(onPaint.mock.calls.at(-1)).toEqual([M - 1, M, true]);
    // Off the open land and back it stays quiet; begun out there, it says once why nothing is laid.
    await act(async () => void (await drag(layer, by(from, at(M - 3, M)), { from, steps: 12 })));
    expect(onPaintClosed).not.toHaveBeenCalled();
    const out = at(M - 3, M);
    await act(async () => void (await drag(layer, [12, 6], { from: out })));
    expect(onPaintClosed).toHaveBeenCalledTimes(1);
  });

  it('tells which animal a finger touched, and the one still to come or its bubble, over what stands behind them', () => {
    const onVisitor = vi.fn();
    const onThing = vi.fn();
    const cat = { kind: 'cat' as const, u: M, v: M + 1 };
    const waitsFor = { kind: 'frog' as const, likes: [{ like: 'mill' as const, there: false }] };
    render(<GardenScene level={LEVEL} things={[OAK]} width={360} label="garden" onThing={onThing} visitors={[cat]} awaited={waitsFor} onVisitor={onVisitor} visitorLabel={(kind) => kind} />);
    const layer = screen.getByTestId('garden-touch');
    const middle = (v: { kind: GardenVisitorKey; u: number; v: number }): At => {
      const camera = gardenCamera(LEVEL);
      const box = visitorBox(v);
      return [((box.left + box.width / 2 - camera.left) * 360) / camera.width, ((box.top + box.height / 2 - camera.top) * 360) / camera.width];
    };
    const tap = (at: At): void => {
      touch(layer, 'touchstart', [at]);
      touch(layer, 'touchend', [], [at]);
    };
    tap(middle(cat));
    expect(onVisitor.mock.calls).toEqual([['cat']]);
    tap(middle({ kind: 'frog', u: WAITING_PLACE[0], v: WAITING_PLACE[1] }));
    expect(onVisitor.mock.calls.at(-1)).toEqual(['frog']);
    fireEvent.click(screen.getByTestId('garden-wish'));
    expect(onVisitor.mock.calls.at(-1)).toEqual(['frog']);
    expect(onVisitor).toHaveBeenCalledTimes(3);
    expect(onThing).not.toHaveBeenCalled();
    // A screen reader finds both by name, and by feeling where they sit, however small they are painted.
    for (const [name, at] of [['cat', middle(cat)], ['frog', middle({ kind: 'frog', u: WAITING_PLACE[0], v: WAITING_PLACE[1] })]] as const) {
      const { left, top, width, height } = screen.getByRole('button', { name }).style;
      expect(Math.min(parseFloat(width), parseFloat(height))).toBeGreaterThanOrEqual(28);
      expect(parseFloat(left) + parseFloat(width) / 2).toBeCloseTo(at[0], 1);
      expect(parseFloat(top) + parseFloat(height) / 2).toBeCloseTo(at[1], 1);
    }
  });

  it('tells of a tap on the pigeon with a postcard, or close by it, and is without it once it has nothing left to bring', async () => {
    const onPlace = vi.fn();
    const scene = (mail: boolean) => <GardenScene level={LEVEL} things={[OAK]} width={360} label="garden" onPlace={onPlace} placeLabel={(place) => place} mail={mail} />;
    const { rerender } = render(scene(true));
    const layer = screen.getByTestId('garden-touch');
    const camera = gardenCamera(LEVEL);
    const { box } = GARDEN_MAIL_LAID;
    const at = (x: number, y: number): At => [((x - camera.left) * 360) / camera.width, ((y - camera.top) * 360) / camera.width];
    const tap = (where: At): void => {
      touch(layer, 'touchstart', [where]);
      touch(layer, 'touchend', [], [where]);
    };
    tap(at(box.left + box.width / 2, box.top + box.height / 2));
    tap(at(box.left + box.width / 2, box.top - 5));
    expect(onPlace.mock.calls).toEqual([['mail'], ['mail']]);
    expect(screen.getByRole('button', { name: 'mail' })).toBeTruthy();
    act(() => rerender(scene(false)));
    expect(screen.queryByTestId('garden-mail')).toBeNull();
    expect(screen.queryByRole('button', { name: 'mail' })).toBeNull();
    await waitFor(() => expect(screen.queryByTestId('garden-mail-away')).toBeNull());
  });

  it('has nothing to touch where a garden is only shown', () => {
    render(<GardenScene level={LEVEL} things={[OAK]} width={200} label="garden" />);
    expect(screen.queryByTestId('garden-touch')).toBeNull();
    expect(screen.getByRole('img', { name: 'garden' })).toBeTruthy();
  });
});
