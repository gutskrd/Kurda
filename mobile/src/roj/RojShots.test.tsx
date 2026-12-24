// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { ROJ_H, type RojCorner } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { COVER, smallFrame } from './corner';
import { RojShots } from './RojShots';
import { SMALL } from './stage';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const SCALE = 0.39;
function show(corner: RojCorner = 'top-left', movable = true) {
  const onSwap = vi.fn();
  const onCorner = vi.fn();
  renderWithProviders(<RojShots picture="view.jpg" face="face.jpg" scale={SCALE} corner={corner} onSwap={onSwap} onCorner={movable ? onCorner : undefined} swapLabel="Swap" />);
  return { onSwap, onCorner, small: screen.getByRole('button', { name: 'Swap' }) };
}
/** A finger down on the small picture, moved by `by` in steps a few milliseconds apart, as a hand moves. */
async function drag(on: HTMLElement, by: { x: number; y: number }): Promise<void> {
  const at = (n: number) => ({ clientX: 60 + (by.x * n) / 6, clientY: 160 + (by.y * n) / 6, buttons: 1 });
  fireEvent.mouseDown(on, at(0));
  for (let n = 1; n <= 6; n++) {
    await new Promise((resolve) => setTimeout(resolve, 3));
    fireEvent.mouseMove(on, at(n));
  }
  // Held still before it is let go, so where it is counts and not how fast it came.
  await new Promise((resolve) => setTimeout(resolve, 160));
  fireEvent.mouseMove(on, at(6));
  fireEvent.mouseUp(on, { ...at(6), buttons: 0 });
}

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
    await drag(small, { x: 230, y: 420 });
    expect(onCorner).toHaveBeenCalledWith('bottom-right');
    expect(onSwap).not.toHaveBeenCalled();
    expect(felt.filter((event) => event === 'select')).toHaveLength(1);
    stop();
  });

  it('stays where it was when it is let go near its own corner, and never moves in the viewer', async () => {
    const near = show();
    await drag(near.small, { x: 30, y: 24 });
    expect(near.onCorner).not.toHaveBeenCalled();
    cleanup();
    const viewer = show('top-left', false);
    await drag(viewer.small, { x: 230, y: 420 });
    expect(viewer.onCorner).not.toHaveBeenCalled();
  });
});
