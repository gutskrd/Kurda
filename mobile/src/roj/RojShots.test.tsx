// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { ROJ_H, type RojCorner } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { drag, type At } from '../testing/finger';
import { COVER, smallFrame } from './corner';
import { RojShots } from './RojShots';
import { SMALL, smallAt } from './stage';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const SCALE = 0.39;
function show(corner: RojCorner = 'top-left', movable = true) {
  const onSwap = vi.fn();
  const onCorner = vi.fn();
  renderWithProviders(<RojShots picture="view.jpg" face="face.jpg" scale={SCALE} corner={corner} onSwap={onSwap} onCorner={movable ? onCorner : undefined} swapLabel="Swap" />);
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
    const grown = smallFrame(1, COVER);
    expect(grown.height - 2 * grown.borderWidth).toBeCloseTo(ROJ_H);
    expect(grown.width - 2 * grown.borderWidth).toBeGreaterThanOrEqual(1000);
    expect(smallFrame(1)).toMatchObject({ width: SMALL.width, height: SMALL.height });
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

  it('stays where it was when it is let go near its own corner, and never moves in the viewer', async () => {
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
    const of = (at: RojCorner) => <RojShots picture="view.jpg" face="face.jpg" scale={SCALE} corner={at} onSwap={vi.fn()} onCorner={vi.fn()} swapLabel="Swap" />;
    const { rerender } = renderWithProviders(of('top-left'));
    rerender(of('bottom-left'));
    near(stands(screen.getByRole('button', { name: 'Swap' })), corner('bottom-left'));
  });
});
