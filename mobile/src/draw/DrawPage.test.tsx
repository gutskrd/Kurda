// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { DEFAULT_PAPER, PAPER_H, PAPER_W, broadLineAt, inShape, type LetterDecor, type PaperStroke } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { pinch, touch, type At } from '../testing/finger';
import { laidOut } from '../testing/layout';
import { DrawPage } from './DrawPage';
import { EMPTY_DRAWING, START_SIZES, drawingFrom, widthAt, type Drawing } from './drawKit';
import { SCALE, drawLine } from './testing/hand';
import { putToolsBack } from './useTools';

patchReactNativeWeb({ reduceMotion: true });

const DECOR: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [{ text: 'Silav!', x: 500, y: 600, size: 'm', color: 'crimson', turn: 0 }] };
const line = (points: number[], over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 6, points, ...over });
/** The sides of a square room, drawn in one line. */
const ROOM = line([300, 300, 700, 300, 700, 700, 300, 700, 300, 300]);

let drawing: Drawing = EMPTY_DRAWING;
const done = vi.fn();
function open(strokes: readonly PaperStroke[] = [], { room = 5000, strokes: left = 300 }: { room?: number; strokes?: number } = {}): void {
  function Host(): React.JSX.Element {
    const [held, setHeld] = useState(() => drawingFrom(strokes));
    drawing = held;
    return <DrawPage decor={DECOR} body="Rojbaş" length={PAPER_H} label="Your post" drawing={held} onDrawing={setHeld} room={room} strokes={left} onDone={done} testID="c-draw" />;
  }
  renderWithProviders(<Host />);
  laidOut(screen.getByTestId('c-draw-stage'), { width: PAPER_W * SCALE, height: PAPER_H * SCALE });
}
const take = (tool: string): void => void fireEvent.click(screen.getByRole('radio', { name: tool }));
const press = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }));
const canvas = (): HTMLElement => screen.getByTestId('c-draw-canvas');
const pause = (ms: number): Promise<void> => new Promise((go) => setTimeout(go, ms));

afterEach(() => {
  cleanup();
  putToolsBack();
  done.mockClear();
  globalThis.localStorage?.clear();
});

describe('the page to draw on', () => {
  it('shows the sheet with its words and notes, and draws in the tool and paint in hand', async () => {
    open();
    expect(screen.getByText('Rojbaş')).toBeTruthy();
    expect(canvas().getAttribute('aria-label')).toBe('Your post');
    await drawLine('c', [[100, 100], [300, 120], [500, 100]]);
    expect(drawing.strokes).toEqual([expect.objectContaining({ tool: 'pen', color: DEFAULT_PAPER.ink })]);
    take('Marker');
    take('Poppy red');
    await drawLine('c', [[100, 300], [500, 300]]);
    const [, marker] = drawing.strokes;
    expect(marker).toMatchObject({ tool: 'marker', color: 'poppy' });
    expect(marker!.points.slice(0, 2)).toEqual([100, 300]);
    expect(marker!.points.slice(-2)).toEqual([500, 300]);
    expect(marker!.press).toBeUndefined();
  });

  it('keeps the tool, its paint and size for the next page that is opened', async () => {
    open();
    take('Crayon');
    take('Leaf green');
    cleanup();
    open();
    expect(screen.getByRole('radio', { name: 'Crayon' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Leaf green' }).getAttribute('aria-checked')).toBe('true');
  });

  it('pours paint up to the lines round it, and under them', async () => {
    open([ROOM]);
    take('Paint bucket');
    take('Sky blue');
    await drawLine('c', [[500, 500]]);
    const [, poured] = drawing.strokes;
    expect(poured).toMatchObject({ tool: 'fill', color: 'sky' });
    expect(inShape(500, 500, poured!.points)).toBe(true);
    expect(inShape(200, 500, poured!.points)).toBe(false);
    // One step, like a line.
    press('Undo');
    expect(drawing.strokes).toEqual([ROOM]);
  });

  it('paints a broad line itself when the bucket is tipped on it', async () => {
    const broad = line([200, 200, 800, 200], { tool: 'marker', width: 50 });
    open([broad]);
    expect(broadLineAt(500, 200, [broad])).toBe(0);
    take('Paint bucket');
    take('Pink');
    await drawLine('c', [[500, 200]]);
    expect(drawing.strokes).toEqual([{ ...broad, color: 'pink' }]);
  });

  it('rubs out where the eraser goes, and Done takes what is wholly gone out of the drawing', async () => {
    const [away, stays] = [line([200, 200, 300, 200]), line([200, 900, 800, 900])];
    open([away, stays]);
    take('Eraser');
    await drawLine('c', [[180, 200], [250, 200], [320, 200]]);
    expect(drawing.strokes.map((s) => s.tool)).toEqual(['pen', 'pen', 'eraser']);
    press('Done');
    expect(drawing.strokes).toEqual([stays]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('puts the eraser down for the last tool when a paint is picked', () => {
    open();
    take('Brush');
    take('Eraser');
    take('Violet');
    expect(screen.getByRole('radio', { name: 'Brush' }).getAttribute('aria-checked')).toBe('true');
  });

  it('goes back and forward, and clears in one step that can be undone', async () => {
    open();
    expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-disabled')).toBe('true');
    await drawLine('c', [[100, 100], [300, 100]]);
    await drawLine('c', [[100, 200], [300, 200]]);
    press('Undo');
    expect(drawing.strokes).toHaveLength(1);
    press('Redo');
    expect(drawing.strokes).toHaveLength(2);
    press('Clear');
    expect(drawing.strokes).toHaveLength(0);
    press('Undo');
    expect(drawing.strokes).toHaveLength(2);
  });

  it('brings the sheet closer with two fingers, draws where the finger is then, and shows it whole again at a touch', async () => {
    open();
    // The touch reaches over the stage at its sides.
    await pinch(canvas(), 60, 240, [208, 200]);
    expect(drawing.strokes).toHaveLength(0);
    const whole = await screen.findByRole('button', { name: 'Show the whole page' });
    await drawLine('c', [[500, 500], [600, 500]]);
    // The middle between the fingers stayed where it was, and round it the sheet is larger.
    const [{ points } = line([])] = drawing.strokes;
    expect(points[0]).toBeCloseTo(500, 0);
    expect(points.at(-2)! - points[0]!).toBeGreaterThan(20);
    expect(points.at(-2)! - points[0]!).toBeLessThan(40);
    fireEvent.click(whole);
    await drawLine('c', [[100, 100], [600, 100]]);
    expect(drawing.strokes[1]!.points.slice(-2)).toEqual([600, 100]);
  });

  it('lets a line come in from the very edge of the screen, beside the sheet', async () => {
    open();
    await drawLine('c', [[-18, 400], [40, 400], [200, 400]]);
    expect(drawing.strokes[0]!.points.slice(0, 2)).toEqual([0, 400]);
    expect(drawing.strokes[0]!.points.slice(-2)).toEqual([200, 400]);
  });

  it('undoes with a tap of two fingers, and does again with three', async () => {
    open([ROOM, line([10, 10, 90, 90])]);
    const two: At[] = [[100, 200], [180, 200]];
    touch(canvas(), 'touchstart', two);
    touch(canvas(), 'touchend', [], two);
    expect(drawing.strokes).toEqual([ROOM]);
    const three: At[] = [...two, [240, 220]];
    touch(canvas(), 'touchstart', three);
    touch(canvas(), 'touchend', [], three);
    expect(drawing.strokes).toHaveLength(2);
  });

  it('makes a line neat when the finger holds still at its end', async () => {
    open();
    const at = (x: number, y: number) => ({ clientX: x * SCALE, clientY: y * SCALE });
    fireEvent.mouseDown(canvas(), at(200, 500));
    for (const [x, y] of [[300, 506], [400, 495], [500, 505], [600, 497], [700, 503]] as const) {
      await pause(3);
      fireEvent.mouseMove(canvas(), at(x, y));
    }
    await act(() => pause(700));
    fireEvent.mouseUp(canvas(), at(700, 503));
    const [{ points } = line([])] = drawing.strokes;
    // Straight, and level as it nearly was.
    expect(points).toHaveLength(4);
    expect(points[1]).toBeCloseTo(points[3]!, 1);
  });

  it('says so when the sheet can take no more, and draws nothing then', async () => {
    open([ROOM], { room: 1 });
    expect(screen.getByTestId('c-draw-note').textContent).toBe('The paper can’t hold any more drawing. Undo a little to draw more.');
    await drawLine('c', [[100, 100], [300, 100]]);
    expect(drawing.strokes).toEqual([ROOM]);
  });

  it('gives one hint each time it is opened until the hand has done it', async () => {
    open();
    await waitFor(() => expect(screen.getByTestId('c-draw-note').textContent).toBe('One finger draws. Two fingers move the page and bring it closer.'));
    await pinch(canvas(), 60, 240, [200, 200]);
    await waitFor(() => expect(screen.queryByTestId('c-draw-note')).toBeNull());
    cleanup();
    open();
    await waitFor(() => expect(screen.getByTestId('c-draw-note').textContent).toBe('Hold still at the end of a line and it turns straight or round.'));
    // Drawing takes it out of the way.
    await drawLine('c', [[100, 100], [300, 100]]);
    expect(screen.queryByTestId('c-draw-note')).toBeNull();
  });
});

it('stays open where a line begun at the edge became the phone’s own swipe back, and leaves at any other', async () => {
  open();
  const back = (): void => void fireEvent.keyUp(document, { key: 'Escape' });
  const swipe = (to: At): void => {
    touch(canvas(), 'touchstart', [[2, 200]]);
    touch(canvas(), 'touchmove', [to]);
    touch(canvas(), 'touchcancel', [], [to]);
  };
  swipe([30, 200]);
  await act(() => pause(20));
  back();
  expect(done).not.toHaveBeenCalled();
  expect(drawing.strokes).toEqual([]);
  // A line the phone cut off well on its way is kept.
  swipe([200, 210]);
  await waitFor(() => expect(drawing.strokes).toHaveLength(1));
  back();
  expect(done).not.toHaveBeenCalled();
  back();
  expect(done).toHaveBeenCalledOnce();
});

it('draws as thick as the wedge says, for each tool by itself', async () => {
  open();
  const size = screen.getByTestId('c-draw-size');
  // The thick end is up.
  fireEvent.mouseDown(size, { clientX: 20, clientY: 6 });
  fireEvent.mouseUp(size, { clientX: 20, clientY: 6 });
  await drawLine('c', [[100, 100], [300, 100]]);
  expect(drawing.strokes[0]!.width).toBe(widthAt('pen', 1));
  take('Crayon');
  await drawLine('c', [[100, 300], [300, 300]]);
  expect(drawing.strokes[1]!.width).toBe(widthAt('crayon', START_SIZES.crayon));
});

it('has a way out beside Done where Done makes something of the drawing', () => {
  const [left, finished] = [vi.fn(), vi.fn()];
  renderWithProviders(<DrawPage decor={DECOR} body="" length={PAPER_W} label="Make a sticker" drawing={EMPTY_DRAWING} onDrawing={() => undefined} room={5000} strokes={300} onDone={finished} onLeave={left} said="Try again" testID="c-draw" />);
  expect(screen.getByTestId('c-draw-note').textContent).toBe('Try again');
  press('Close');
  fireEvent.keyUp(document, { key: 'Escape' });
  expect([left.mock.calls.length, finished.mock.calls.length]).toEqual([2, 0]);
});
