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
import { PrintPager, PrintRow, printBox } from './PostPrints';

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

describe('a post’s picture as a print', () => {
  const pager = (aspect: number, more: Partial<ComposerPicture> = {}): void => {
    const picture = { id: 'a', localUri: 'file:///a.jpg', stickers: [], aspect, status: 'done', progress: 1, altText: '', ...more } as unknown as ComposerPicture;
    const nothing = (): void => undefined;
    renderWithProviders(<PrintPager pictures={[picture]} shown={0} onShown={nothing} onRemove={nothing} onDescribe={nothing} onRetry={nothing} onMove={nothing} onStickers={nothing} />);
  };
  const shown = (aspect: number): { width: number; height: number } => {
    pager(aspect);
    const { width, height } = screen.getByTestId('composer-print-0-photo').style;
    return { width: Number.parseFloat(width), height: Number.parseFloat(height) };
  };

  it.each([
    ['a garden’s card, whose name stands near its top edge', 4 / 5],
    ['a photo held upright', 3 / 4],
    ['a photo held level', 4 / 3],
  ])('shows all of %s', (_, aspect) => {
    const { width, height } = shown(aspect);
    expect(width / height).toBeCloseTo(aspect, 2);
  });

  it('says why it was not sent on a ground of its own, whatever the picture shows', () => {
    pager(1, { status: 'failed', error: 'The picture couldn’t be uploaded.' });
    const ground = screen.getByText('The picture couldn’t be uploaded.').parentElement!;
    expect(ground).not.toBe(screen.getByTestId('composer-print-0-failed'));
    // Solid: nothing of the picture shows through.
    expect(getComputedStyle(ground).backgroundColor).toMatch(/^rgb\(/);
  });

  it('keeps room for its buttons on a screenshot, and for its lines on a panorama', () => {
    expect(printBox(0.46, 300)).toEqual({ width: 198, height: 345 });
    expect(printBox(5, 300)).toEqual({ width: 300, height: 150 });
    // Until its shape is known.
    expect(printBox(null, 300)).toEqual({ width: 300, height: 300 });
  });
});
