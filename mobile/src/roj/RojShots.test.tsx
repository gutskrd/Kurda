// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { NO_LAYERS, ROJ_H, type RojCorner, type RojPage } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { drag, type At } from '../testing/finger';
import { smallBox } from '../sides/frame';
import { WIDER, groundXml } from './RojGround';
import { RojShots, WithPhoto, sidesOf, type Side } from './RojShots';
import { SMALL, rojSides, smallAt } from './stage';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const SCALE = 0.39;
const RUBIRU: readonly Side[] = [{ picture: 'view.jpg' }, { picture: 'face.jpg' }];
const PAGE: RojPage = { text: 'Roj baş, hevalno!', ground: 'dawn', font: 'clean' };
const WITH_PAGE: readonly Side[] = [{ picture: 'view.jpg', anyShape: true }, { page: PAGE }];
function show(corner: RojCorner = 'top-left', movable = true) {
  const onSwap = vi.fn();
  const onCorner = vi.fn();
  renderWithProviders(<RojShots sides={RUBIRU} scale={SCALE} corner={corner} onSwap={onSwap} onCorner={movable ? onCorner : undefined} swapLabel="Swap" />);
  return { onSwap, onCorner, small: screen.getByRole('button', { name: 'Swap' }) };
}
/** Where the small picture stands, in points. */
function stands(small: HTMLElement): At {
  const [, x, y] = /translateX\((.+?)px\) translateY\((.+?)px\)/.exec(small.parentElement!.style.transform)!;
  return [Number(x), Number(y)];
}
const corner = (at: RojCorner): At => [smallAt(at).x * SCALE, smallAt(at).y * SCALE];
const near = (at: At, to: At): void => {
  expect(at[0]).toBeCloseTo(to[0]);
  expect(at[1]).toBeCloseTo(to[1]);
};

describe('a Rûbirû’s two pictures', () => {
  it('trade places with one tap on the small one', () => {
    const { onSwap, onCorner, small } = show();
    fireEvent.click(small);
    expect(onSwap).toHaveBeenCalledTimes(1);
    expect(onCorner).not.toHaveBeenCalled();
  });

  it('covers the whole frame when the small one has grown, its white edge outside', () => {
    const frame = rojSides(1);
    const grown = smallBox(frame, frame.cover);
    expect(grown.height - 2 * grown.borderWidth).toBeCloseTo(ROJ_H);
    expect(grown.width - 2 * grown.borderWidth).toBeGreaterThanOrEqual(1000);
    expect(smallBox(frame)).toMatchObject({ width: SMALL.width, height: SMALL.height });
    // A page is painted on past both sides of the Roj, to that edge.
    expect(WIDER).toBeGreaterThan((grown.width - 2 * grown.borderWidth - 1000) / 2);
  });

  it('leaves the night’s stars out where a page’s words stand, since one beside a letter reads as its dot', () => {
    const stars = (page: boolean): number[] => [...groundXml('night', page).matchAll(/cy="([^"]*)" r="[^"]*" fill="#CFE0DE"/g)].map(([, down]) => Number(down));
    expect(Math.max(...stars(false))).toBeGreaterThan(900);
    expect(stars(true).length).toBeGreaterThan(10);
    expect(Math.max(...stars(true))).toBeLessThan(470);
  });

  it('drops the small one in the corner it was dragged to, with one tick', async () => {
    resetHaptics();
    const felt: string[] = [];
    const stop = onHaptic((event) => felt.push(event));
    const { onSwap, onCorner, small } = show();
    await drag(small, [230, 420]);
    expect(onCorner).toHaveBeenCalledWith('bottom-right');
    expect(onSwap).not.toHaveBeenCalled();
    expect(felt.filter((event) => event === 'select')).toHaveLength(1);
    stop();
  });

  it('stays where it was when it is let go near its own corner, and where nobody may move it', async () => {
    const maker = show();
    const lift = await drag(maker.small, [30, 24], { lift: false });
    // It leaves its place at the step that told a drag from a tap, without a jump.
    const [x, y] = corner('top-left');
    near(stands(maker.small), [x + 25, y + 20]);
    act(lift);
    expect(maker.onCorner).not.toHaveBeenCalled();
    near(stands(maker.small), [x, y]);
    cleanup();
    const viewer = show('top-left', false);
    await drag(viewer.small, [230, 420]);
    expect(viewer.onCorner).not.toHaveBeenCalled();
    near(stands(viewer.small), corner('top-left'));
  });

  it('goes to the corner it is flicked at, not where the finger left it', async () => {
    const { onCorner, small } = show();
    await drag(small, [60, 0]);
    expect(onCorner).not.toHaveBeenCalled();
    await drag(small, [60, 0], { flick: true });
    expect(onCorner).toHaveBeenCalledExactlyOnceWith('top-right');
    near(stands(small), corner('top-right'));
  });

  it('is picked up again from where it is, before the app has heard where it went', async () => {
    const { onCorner, small } = show();
    await drag(small, [230, 420]);
    const lift = await drag(small, [-40, -20], { steps: 4, lift: false });
    const [x, y] = corner('bottom-right');
    near(stands(small), [x - 30, y - 15]);
    act(lift);
    // It was in that corner already, so nothing new is told.
    expect(onCorner).toHaveBeenCalledTimes(1);
  });

  it('goes where the app puts it', () => {
    const of = (at: RojCorner) => <RojShots sides={RUBIRU} scale={SCALE} corner={at} onSwap={vi.fn()} onCorner={vi.fn()} swapLabel="Swap" />;
    const { rerender } = renderWithProviders(of('top-left'));
    rerender(of('bottom-left'));
    near(stands(screen.getByRole('button', { name: 'Swap' })), corner('bottom-left'));
  });

  it('does not go where something else is tapped, and tells while a finger is on it', async () => {
    const onCorner = vi.fn();
    const onHold = vi.fn();
    renderWithProviders(<RojShots sides={RUBIRU} scale={SCALE} corner="top-left" shut={['bottom-right']} onSwap={vi.fn()} onCorner={onCorner} onHold={onHold} swapLabel="Swap" />);
    const lift = await drag(screen.getByRole('button', { name: 'Swap' }), [230, 420], { lift: false });
    expect(onHold.mock.calls).toEqual([[true]]);
    act(lift);
    expect(onHold.mock.lastCall).toEqual([false]);
    expect(onCorner).toHaveBeenCalledTimes(1);
    expect(onCorner).not.toHaveBeenCalledWith('bottom-right');
  });
});

describe('a photo and its page of words', () => {
  /** Whether the large one is the page: it is drawn on top of the other. */
  const asButton = () => screen.queryByRole('button', { name: 'Words' });
  const of = (swapped: boolean, more: Partial<React.ComponentProps<typeof RojShots>> = {}) => (
    <RojShots sides={WITH_PAGE} scale={SCALE} corner="top-left" swapped={swapped} onSwap={vi.fn()} onPage={vi.fn()} swapLabel="Swap" pageLabel="Words" {...more} />
  );

  it('are the two sides of one Roj, the photo first, and a page alone where its photo is gone', () => {
    const layers = { ...NO_LAYERS, page: PAGE };
    expect(sidesOf({ picture: 'a.jpg', face: null, layers })).toEqual([{ picture: 'a.jpg', anyShape: true }, { page: PAGE }]);
    expect(sidesOf({ picture: null, face: null, layers })).toEqual([{ page: PAGE }]);
    expect(sidesOf({ picture: 'a.jpg', face: 'b.jpg', layers: NO_LAYERS })).toEqual([{ picture: 'a.jpg' }, { picture: 'b.jpg' }]);
    expect(sidesOf({ picture: null, face: null, layers: NO_LAYERS })).toEqual([]);
  });

  it('trade places with one tap on the small one', () => {
    const onSwap = vi.fn();
    renderWithProviders(of(false, { onSwap }));
    fireEvent.click(screen.getByRole('button', { name: 'Swap' }));
    expect(onSwap).toHaveBeenCalledTimes(1);
  });

  it('open the page at a tap only while it is the large one', () => {
    const onPage = vi.fn();
    const { rerender } = renderWithProviders(of(false, { onPage }));
    expect(asButton()).toBeNull();
    rerender(of(true, { onPage }));
    fireEvent.click(asButton()!);
    expect(onPage).toHaveBeenCalledTimes(1);
  });

  it('wait for the photo wherever it stands, since words need no loading', async () => {
    const loads: { src: string; onload?: () => void }[] = [];
    vi.stubGlobal('Image', class {
      src = '';
      onload?: () => void;
      constructor() {
        loads.push(this);
      }
    });
    const onLoad = vi.fn();
    renderWithProviders(of(true, { onLoad }));
    act(() => loads.forEach((image) => image.onload?.()));
    await waitFor(() => expect(onLoad).toHaveBeenCalledTimes(1));
    vi.unstubAllGlobals();
  });
});

describe('what lies over the photo', () => {
  it('is out of sight and out of reach while the words are the large side, and comes back with the photo', () => {
    const of = (away: boolean) => (
      <WithPhoto away={away}>
        <button type="button">heart</button>
      </WithPhoto>
    );
    const { rerender } = renderWithProviders(of(false));
    const over = () => screen.getByTestId('roj-over');
    const reached = () => getComputedStyle(screen.getByText('heart')).pointerEvents;
    expect(reached()).toBe('auto');
    expect(over().style.opacity).toBe('1');
    rerender(of(true));
    expect(over().style.opacity).toBe('0');
    expect(reached()).toBe('none');
    rerender(of(false));
    expect(over().style.opacity).toBe('1');
    expect(reached()).toBe('auto');
  });
});
