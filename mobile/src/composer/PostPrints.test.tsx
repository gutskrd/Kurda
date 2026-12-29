// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { onHaptic } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { drag, screenSize } from '../testing/finger';
import type { ComposerPicture } from './model';
import { PrintRow } from './PostPrints';

const pictures = ['a', 'b', 'c'].map((id) => ({ id, localUri: null, stickers: [], aspect: 1 }) as unknown as ComposerPicture);
/** From one small print to the next. */
const STEP = 64;

let restore = (): void => undefined;
afterEach(() => {
  cleanup();
  restore();
});

function row() {
  restore = screenSize();
  const told = { show: vi.fn(), move: vi.fn(), dragging: vi.fn() };
  renderWithProviders(<PrintRow pictures={pictures} shown={0} onShow={told.show} onMove={told.move} onDragging={told.dragging} />);
  return told;
}
const print = (n: number): HTMLElement => screen.getByTestId(`print-small-${n}`);

describe('the small prints that order a post’s pictures', () => {
  it('lifts a held print, makes room for it, and moves it once when it is let go', async () => {
    const told = row();
    const felt: string[] = [];
    const stop = onHaptic((event) => void felt.push(event));
    const lift = await drag(print(1), [STEP * 2, 4], { hold: 300, pace: 40, lift: false });
    expect(told.dragging).toHaveBeenLastCalledWith(true);
    // Under the finger, and the others a place further back.
    expect(print(1).style.transform).toContain(`translateX(${STEP * 2}px)`);
    expect(print(2).style.transform).toContain('translateX(0px)');
    expect(told.move).not.toHaveBeenCalled();
    lift();
    expect(told.move.mock.calls).toEqual([[0, 2]]);
    expect(told.dragging).toHaveBeenLastCalledWith(false);
    // Picked up, then each new place.
    expect(felt.filter((event) => event !== 'press')).toEqual(['hold', 'select', 'select']);
    stop();
  });

  it('puts a print back where it was when it is held and let go', async () => {
    const told = row();
    await drag(print(2), [6, 0], { hold: 300 });
    expect(told.move).not.toHaveBeenCalled();
    expect(told.dragging).toHaveBeenLastCalledWith(false);
    expect(print(2).style.transform).toContain(`translateX(${STEP}px)`);
  });

  it('leaves a quick swipe to the page, and shows a print that is tapped', async () => {
    const told = row();
    await drag(print(1), [STEP * 2, 0], { flick: true });
    expect(told.dragging).not.toHaveBeenCalled();
    fireEvent.click(print(3).firstElementChild!);
    expect(told.show).toHaveBeenCalledWith(2);
  });
});
