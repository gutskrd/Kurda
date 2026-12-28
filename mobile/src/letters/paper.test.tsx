// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../widget/reload', () => ({ reloadLetterWidget: vi.fn() }));
const check = vi.hoisted(() => ({ known: true, allows: true, asked: 0 }));
vi.mock('../legal/pictureCheck', () => ({ pictureCheckAllowed: () => check.known, allowsPictureCheck: async () => { check.asked += 1; return check.allows; } }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  DECOR_POINTS_MAX,
  DEFAULT_PAPER,
  DRAW_TOOLS,
  NOTES_MAX,
  NOTE_TURN_MAX,
  PAPER_H,
  PAPER_W,
  TYPED_TEXT,
  letterThreadPath,
  paperColors,
  strokeEnd,
  strokeLayers,
  strokePasses,
  strokeStart,
  type LetterDecor,
  type LetterItem,
  type LetterThread,
  type PaperNote,
  type PaperStroke,
} from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { reloadLetterWidget } from '../widget/reload';
import { LetterComposer, type ComposedLetter } from './LetterComposer';
import { LetterSheet } from './LetterParts';
import { LetterThreadScreen } from './LetterThreadScreen';
import type { PaperHost } from './usePaperScroll';
import {
  EMPTY_DRAWING,
  RUB_REACH,
  Rub,
  addStroke,
  clearDrawing,
  drawTo,
  eraseStrokes,
  finishedStroke,
  hasMoved,
  moveNote,
  SHORTEST_SHEET,
  pagesFor,
  sheetLength,
  pointsLeft,
  redo,
  startLine,
  turnNote,
  undo,
} from './paperKit';
import { rememberCourseDialect, resetCourseDialect } from '../learn/courseDialect';
import { memoryStore } from '../keyboard/deviceStore';
import { DarkScheme } from '../theme/ThemeProvider';
import { resetLightsOut } from '../writing/lightsOut';

patchReactNativeWeb({ reduceMotion: true });

const THREAD = '6f9b1c2e-1d2a-4b3c-8d4e-5f6a7b8c9d0e';
const baran = { id: 'u-baran', name: 'Baran', bird: 3 };
const line = (points: number[], over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 5, points, ...over });
const note = (over: Partial<PaperNote> = {}): PaperNote => ({ text: 'Silav!', x: 500, y: 600, size: 'm', color: 'crimson', turn: 0, ...over });

beforeEach(() => {
  vi.mocked(reloadLetterWidget).mockClear();
});
afterEach(() => {
  cleanup();
  resetCourseDialect();
  resetLightsOut();
  globalThis.localStorage?.clear();
});

describe('the paper’s arithmetic', () => {
  it('undoes and redoes lines one at a time, and a clear comes back with one undo', () => {
    const a = line([10, 10, 50, 50]);
    const b = line([60, 60, 90, 90]);
    let d = addStroke(addStroke(EMPTY_DRAWING, a), b);
    expect(d.strokes).toEqual([a, b]);
    d = undo(d);
    expect(d.strokes).toEqual([a]);
    d = redo(d);
    expect(d.strokes).toEqual([a, b]);
    d = clearDrawing(d);
    expect(d.strokes).toEqual([]);
    d = undo(d);
    expect(d.strokes).toEqual([a, b]);
    // Drawing after an undo starts a new branch, so the undone stroke cannot be redone.
    d = addStroke(undo(d), line([1, 1, 2, 2]));
    expect(d.undone).toEqual([]);
    expect(redo(d)).toBe(d);
    // Nothing to clear adds no undo step.
    expect(clearDrawing(EMPTY_DRAWING)).toBe(EMPTY_DRAWING);
  });

  it('rubs out the lines one pass of the eraser touched as one step, and an undo puts each back in its place', () => {
    const a = line([10, 10, 50, 50]);
    const b = line([100, 100, 200, 100]);
    const c = line([300, 300, 400, 400]);
    let d = [a, b, c].reduce(addStroke, EMPTY_DRAWING);
    // Places named twice or not in the drawing are taken once or not at all.
    d = eraseStrokes(d, [2, 0, 0, 9]);
    expect(d.strokes).toEqual([b]);
    d = undo(d);
    expect(d.strokes).toEqual([a, b, c]);
    d = redo(d);
    expect(d.strokes).toEqual([b]);
    // Rubbing nothing adds no step, and a rub after an undo starts a new branch.
    expect(eraseStrokes(d, [])).toBe(d);
    d = eraseStrokes(undo(d), [1]);
    expect(d.strokes).toEqual([a, c]);
    expect(d.undone).toEqual([]);
    // A clear after a rub undoes to the rubbed drawing, and a second undo brings the rubbed line back.
    d = undo(undo(clearDrawing(d)));
    expect(d.strokes).toEqual([a, b, c]);
  });

  it('finds the lines an eraser passes over, by their painted width and its reach, testing only its newest step', () => {
    const across = line([100, 100, 300, 100], { width: 10 });
    const far = line([100, 400, 300, 400]);
    const wide = line([500, 200, 700, 200], { tool: 'brush', width: 40 });
    // Forty units above the line is out of the small eraser's reach, and in the large one's.
    const rub = new Rub([across, far, wide], RUB_REACH.s, 200, 60);
    expect(rub.touched.size).toBe(0);
    expect(new Rub([across], RUB_REACH.l, 200, 60).touched.has(0)).toBe(true);
    // Crossing the line between two of its points touches it.
    expect(rub.to(200, 140)).toBe(true);
    expect([...rub.touched]).toEqual([0]);
    // Over it again tells nothing new.
    expect(rub.to(200, 60)).toBe(false);
    // A wide brush line is touched at its painted edge, not only its middle.
    expect(rub.to(600, 232)).toBe(true);
    expect([...rub.touched].sort()).toEqual([0, 2]);
    expect(rub.touched.has(1)).toBe(false);
  });

  it('takes a finger’s points only as far apart as a line needs, on the sheet, and no more than the letter can carry', () => {
    const pen = startLine({ tool: 'pen', color: 'navy', width: 5 }, 100.4, 200.6, PAPER_H, 3);
    expect(pen.points).toEqual([100, 201]);
    expect(drawTo(pen, 101, 201)).toBe(false);
    expect(hasMoved(pen)).toBe(false);
    expect(drawTo(pen, 120, 201)).toBe(true);
    expect(hasMoved(pen)).toBe(true);
    expect(drawTo(pen, -40, 99999)).toBe(true);
    expect(pen.points.slice(-2)).toEqual([0, PAPER_H]);
    // The third point used the letter's last room.
    expect(drawTo(pen, 300, 300)).toBe(false);
    // A touch that never moved is a dot.
    expect(finishedStroke(startLine({ tool: 'brush', color: 'sun', width: 28 }, 50, 50, PAPER_H, 100)).points).toEqual([50, 50, 50, 50]);
  });

  it('shows a line under the finger just as the same points are drawn once it is done, for every tool', () => {
    for (const tool of DRAW_TOOLS) {
      const live = startLine({ tool, color: 'navy', width: 12 }, 100, 100, PAPER_H, 100);
      for (const [x, y] of [[130, 104], [170, 150], [150, 210], [90, 230], [40, 180]] as const) {
        drawTo(live, x, y);
        const shown = strokePasses(live).map(({ dx, dy }, i) => strokeStart(live.points, dx, dy) + live.curves[i] + strokeEnd(live.points, dx, dy));
        expect(shown).toEqual(strokeLayers(live).map((layer) => layer.d));
      }
    }
  });

  it('counts what a letter can still carry, by its points and by its size', () => {
    const decor: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [] };
    expect(pointsLeft(decor)).toBeGreaterThan(5000);
    expect(pointsLeft(decor)).toBeLessThanOrEqual(DECOR_POINTS_MAX);
    // Three thousand points: the size limit binds before the point limit.
    const heavy = { ...decor, strokes: [line(Array.from({ length: 2 * 3000 }, (_, i) => 100 + (i % 800)))] };
    expect(pointsLeft(heavy)).toBeGreaterThan(0);
    expect(pointsLeft(heavy)).toBeLessThan(DECOR_POINTS_MAX - 3000);
    const many = { ...decor, strokes: Array.from({ length: 300 }, () => line([1, 1, 2, 2])) };
    expect(pointsLeft(many)).toBe(0);
  });

  it('runs onto a second page for long writing or something placed down there, and no further for a drawing', () => {
    expect(pagesFor(400, [], [])).toBe(1);
    expect(pagesFor(PAPER_H + 1, [], [])).toBe(2);
    expect(pagesFor(200, [line([10, PAPER_H + 40, 20, PAPER_H + 60])], [])).toBe(2);
    expect(pagesFor(200, [], [note({ y: PAPER_H + 100 })])).toBe(2);
    expect(pagesFor(PAPER_H * 2.5, [], [])).toBe(3);
  });

  it('is no longer than its writing needs for a question while half a page holds it, and whole pages after that', () => {
    const length = (writing: number, notes: PaperNote[] = [], short = true) => sheetLength(writing, { strokes: [], notes, short });
    expect(length(300)).toBe(SHORTEST_SHEET);
    expect(length(SHORTEST_SHEET + 40)).toBe(SHORTEST_SHEET + 40);
    expect(length(300, [note({ y: SHORTEST_SHEET + 60 })])).toBe(SHORTEST_SHEET + 60);
    expect(length(PAPER_H / 2)).toBe(PAPER_H / 2);
    expect(length(300, [], false)).toBe(PAPER_H);
    expect(length(PAPER_H / 2 + 1)).toBe(PAPER_H);
    expect(length(300, [note({ y: PAPER_H * 0.7 })])).toBe(PAPER_H);
    expect(length(PAPER_H + 1)).toBe(PAPER_H * 2);
  });

  it('turns a note a step at a time no further than it may go, and keeps it on the sheet', () => {
    let n = note();
    for (let i = 0; i < 10; i++) n = turnNote(n, 1);
    expect(n.turn).toBe(NOTE_TURN_MAX);
    n = turnNote(n, -1);
    expect(n.turn).toBe(NOTE_TURN_MAX - 5);
    expect(moveNote(n, -50, PAPER_H * 3, PAPER_H)).toMatchObject({ x: 0, y: PAPER_H });
    expect(moveNote(n, PAPER_W + 10, 33.4, PAPER_H)).toMatchObject({ x: PAPER_W, y: 33 });
  });
});

/** The composer on its own, as a screen holds it, recording what it sends. */
function compose({ canDraw = true, paper = DEFAULT_PAPER, host }: { canDraw?: boolean; paper?: LetterDecor['paper']; host?: PaperHost } = {}) {
  const sent: ComposedLetter[] = [];
  renderWithProviders(<LetterComposer label="Your letter" busy={false} onSend={(l) => sent.push(l)} canDraw={canDraw} paper={paper} host={host} testID="c" />);
  return sent;
}

/** The page under the sheet, recording what the sheet asks of it. */
const pageHost = () => ({
  lock: vi.fn<PaperHost['lock']>(),
  by: vi.fn<PaperHost['by']>(),
  reveal: vi.fn<PaperHost['reveal']>(),
});

/** Fingers on the glass: each touch by id and position, those that changed now, and all that are down. */
async function touch(target: HTMLElement, type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', changed: number[], down: Record<number, [number, number]>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 3));
  const of = (id: number) => {
    const [x, y] = down[id]!;
    return { identifier: id, clientX: x, clientY: y, pageX: x, pageY: y, target, force: 1 };
  };
  const event = new Event(type, { bubbles: true, cancelable: true });
  const ended = type === 'touchend' || type === 'touchcancel';
  Object.assign(event, {
    changedTouches: changed.map(of),
    touches: Object.keys(down)
      .map(Number)
      .filter((id) => !(ended && changed.includes(id)))
      .map(of),
  });
  fireEvent(target, event);
  if (ended) fireEvent.click(target);
}

/**
 * A finger dragged across the sheet, in screen points. The gesture system skips a move stamped with the same time
 * as the last, and this page stamps to the millisecond, so the finger pauses briefly between points.
 */
async function drag(target: HTMLElement, path: [number, number][]): Promise<void> {
  const [first, ...rest] = path;
  fireEvent.mouseDown(target, { clientX: first![0], clientY: first![1], button: 0, buttons: 1 });
  for (const [x, y] of rest) {
    await new Promise((resolve) => setTimeout(resolve, 3));
    fireEvent.mouseMove(target, { clientX: x, clientY: y, buttons: 1 });
  }
  fireEvent.mouseUp(target, { clientX: path[path.length - 1]![0], clientY: path[path.length - 1]![1], button: 0 });
  // As a browser does after every press; the gesture takes it.
  fireEvent.click(target);
}
const draw = (path: [number, number][]): Promise<void> => drag(screen.getByTestId('c-canvas'), path);

const linesDrawn = (): number => screen.getByTestId('letter-paper-strokes').querySelectorAll('path').length;

async function writeAndSend(body = 'Silav Baran!'): Promise<void> {
  fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
  fireEvent.change(screen.getByTestId('c-input'), { target: { value: body } });
  fireEvent.click(screen.getByTestId('c-send'));
}

describe('the composer', () => {
  it('offers five tools over the sheet, and sends the words with the paper they are on', async () => {
    const sent = compose();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Write', 'Paper', 'Stickers', 'Draw', 'Text']);
    expect(screen.getByRole('tab', { name: 'Write' }).getAttribute('aria-selected')).toBe('true');
    // The sheet is the paper itself, drawn under the writing.
    expect(screen.getByTestId('c-sheet').querySelector('[data-markup]')?.getAttribute('data-markup')).toContain(paperColors(DEFAULT_PAPER).sheet);
    await writeAndSend();
    expect(sent).toEqual([{ body: 'Silav Baran!', decor: { paper: DEFAULT_PAPER, strokes: [], notes: [] } }]);
  });

  it('keeps Draw in its place but locked on a first letter to a stranger, says why in one line, and sends no drawing', async () => {
    const sent = compose({ canDraw: false });
    // Draw is in its place, and says nothing until touched.
    expect(screen.queryByTestId('c-draw-locked')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    expect(screen.getByTestId('c-draw-locked').textContent).toBe('Drawings only travel between pen pals: you can draw once someone writes back.');
    // No canvas to draw on and no pen.
    expect(screen.queryByTestId('c-canvas')).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Brush' })).toBeNull();
    // Notes still travel on a first letter.
    fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
    fireEvent.click(screen.getByTestId('c-add-note'));
    fireEvent.change(screen.getByTestId('c-note-input'), { target: { value: 'Rojbaş' } });
    await writeAndSend();
    expect(sent[0]!.decor.strokes).toEqual([]);
    expect(sent[0]!.decor.notes).toHaveLength(1);
  });

  it('draws a line where a finger goes, in the pen, paint and size chosen', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Brush' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sunflower yellow' }));
    await draw([
      [34, 68],
      [68, 68],
      [102, 102],
      [136, 102],
    ]);
    // The brush has a soft edge: two paths for one line.
    await waitFor(() => expect(linesDrawn()).toBe(2));
    // The sheet says it has a drawing on it.
    expect(screen.getByTestId('c-canvas').getAttribute('aria-label')).toBe('Your letter. Paper: Cream, Lined. There’s a drawing on it.');
    await writeAndSend();
    const [stroke] = sent[0]!.decor.strokes;
    expect(stroke).toMatchObject({ tool: 'brush', color: 'sun', width: 44 });
    // The sheet is 340 points across here, so a screen point is 1000 / 340 page units.
    expect(stroke!.points.slice(0, 2)).toEqual([100, 200]);
    expect(stroke!.points.slice(-2)).toEqual([400, 300]);
  });

  it('holds the page still while the pen is in hand, and lets it go when the pen is put down', () => {
    const host = pageHost();
    compose({ host });
    expect(host.lock).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    expect(host.lock).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    expect(host.lock).toHaveBeenLastCalledWith(false);
  });

  it('asks once whether a drawing may be checked, and sends nothing on a no', async () => {
    Object.assign(check, { known: false, allows: false, asked: 0 });
    const sent = compose();
    await writeAndSend();
    expect([sent.length, check.asked]).toEqual([1, 0]);
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    await draw([[40, 60], [90, 80], [140, 120]]);
    fireEvent.click(screen.getByTestId('c-send'));
    await waitFor(() => expect(check.asked).toBe(1));
    expect(sent).toHaveLength(1);
    check.allows = true;
    fireEvent.click(screen.getByTestId('c-send'));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.decor!.strokes).toHaveLength(1);
    check.known = true;
  });

  it('moves the page for two fingers, and draws nothing with them', async () => {
    const host = pageHost();
    compose({ host });
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    const canvas = screen.getByTestId('c-canvas');
    const down: Record<number, [number, number]> = { 1: [100, 300], 2: [180, 300] };
    await touch(canvas, 'touchstart', [1, 2], down);
    Object.assign(down, { 1: [100, 260], 2: [180, 260] });
    await touch(canvas, 'touchmove', [1, 2], down);
    Object.assign(down, { 1: [100, 200], 2: [180, 200] });
    await touch(canvas, 'touchmove', [1, 2], down);
    await touch(canvas, 'touchend', [1, 2], down);
    // The fingers moved up the glass, so the page scrolls down.
    expect(host.by).toHaveBeenCalledWith(60);
    expect(linesDrawn()).toBe(0);
  });

  it('leaves a hand resting on the glass alone, and draws with the finger that moves', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    const canvas = screen.getByTestId('c-canvas');
    // The side of a hand lands first and stays still.
    const down: Record<number, [number, number]> = { 1: [300, 450] };
    await touch(canvas, 'touchstart', [1], down);
    down[2] = [34, 68];
    await touch(canvas, 'touchstart', [2], down);
    for (const [x, y] of [
      [68, 68],
      [102, 102],
      [136, 102],
    ] as const) {
      down[2] = [x, y];
      await touch(canvas, 'touchmove', [2], down);
    }
    await touch(canvas, 'touchend', [1, 2], down);
    await waitFor(() => expect(linesDrawn()).toBe(1));
    await writeAndSend();
    // The line is the finger's alone, with nothing where the hand rested.
    const points = sent[0]!.decor.strokes[0]!.points;
    expect(points.slice(-2)).toEqual([400, 300]);
    expect(points.some((v, i) => i % 2 === 0 && v > 800)).toBe(false);
  });

  /** The lines under a finger now, as they are seen before the app has them. */
  const underFinger = (): string[] => [...screen.getByTestId('letter-paper-live').querySelectorAll('path')].map((p) => p.getAttribute('d') ?? '').filter(Boolean);

  it('shows the line under the finger as it goes, and puts it in the drawing once the finger lifts', async () => {
    compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    const canvas = screen.getByTestId('c-canvas');
    fireEvent.mouseDown(canvas, { clientX: 34, clientY: 68, button: 0, buttons: 1 });
    expect(underFinger()).toEqual(['M100 200h0.1']);
    fireEvent.mouseMove(canvas, { clientX: 68, clientY: 68, buttons: 1 });
    fireEvent.mouseMove(canvas, { clientX: 102, clientY: 102, buttons: 1 });
    expect(underFinger()).toEqual(['M100 200Q200 200 250 250L300 300']);
    expect(linesDrawn()).toBe(0);
    fireEvent.mouseUp(canvas, { clientX: 102, clientY: 102, button: 0 });
    fireEvent.click(canvas);
    expect(underFinger()).toEqual([]);
    expect(linesDrawn()).toBe(1);
  });

  it('loses nothing of a second line begun before the app has drawn the first', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    const canvas = screen.getByTestId('c-canvas');
    const stroke = (y: number): void => {
      fireEvent.mouseDown(canvas, { clientX: 34, clientY: y, button: 0, buttons: 1 });
      fireEvent.mouseMove(canvas, { clientX: 102, clientY: y, buttons: 1 });
      fireEvent.mouseUp(canvas, { clientX: 102, clientY: y, button: 0 });
    };
    // The app is busy, and draws nothing until all three are done.
    act(() => {
      stroke(34);
      stroke(68);
      stroke(102);
    });
    expect(linesDrawn()).toBe(3);
    expect(underFinger()).toEqual([]);
    await draw([
      [34, 170],
      [102, 170],
    ]);
    await writeAndSend();
    expect(sent[0]!.decor.strokes.map((s) => s.points)).toEqual([
      [100, 100, 300, 100],
      [100, 200, 300, 200],
      [100, 300, 300, 300],
      [100, 500, 300, 500],
    ]);
  });

  it('makes a dot of a touch that never moves, and keeps a line the phone interrupts as far as it got', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    const canvas = screen.getByTestId('c-canvas');
    await draw([[34, 34]]);
    const down: Record<number, [number, number]> = { 1: [34, 68] };
    await touch(canvas, 'touchstart', [1], down);
    down[1] = [102, 68];
    await touch(canvas, 'touchmove', [1], down);
    await touch(canvas, 'touchcancel', [1], down);
    await writeAndSend();
    expect(sent[0]!.decor.strokes.map((s) => s.points)).toEqual([
      [100, 100, 100, 100],
      [100, 200, 300, 200],
    ]);
  });

  it('undoes, redoes and clears the drawing, and asks once before clearing', async () => {
    compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-disabled')).toBe('true');
    await draw([
      [20, 20],
      [80, 80],
    ]);
    await draw([
      [100, 20],
      [160, 80],
    ]);
    await waitFor(() => expect(linesDrawn()).toBe(2));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(linesDrawn()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(linesDrawn()).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('Clear the whole drawing? Your words and notes stay.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('c-clear-keep'));
    expect(linesDrawn()).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(screen.getByTestId('c-clear-yes'));
    expect(linesDrawn()).toBe(0);
    // A clear can be undone like anything else.
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(linesDrawn()).toBe(2);
  });

  it('chooses the paper’s lines, colour and ink, each a small picture of itself, and a pen in the ink follows it', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    expect(screen.getByRole('radio', { name: 'Lined' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Squared' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Paper colour' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Night blue' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Ink' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Gold' }));
    const night = { style: 'grid', tone: 'night', ink: 'gold' } as const;
    expect(screen.getByTestId('c-sheet').querySelector('[data-markup]')?.getAttribute('data-markup')).toContain(paperColors(night).sheet);
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    expect(screen.getByRole('radio', { name: 'Gold' }).getAttribute('aria-checked')).toBe('true');
    await writeAndSend();
    expect(sent[0]!.decor.paper).toEqual(night);
  });

  it('bends the sheet away only while it stands in the typewriter, and never one with a cut edge', () => {
    const shaded = (): number => screen.getByTestId('c-sheet').querySelectorAll('[data-testid="sheet-shade"] path').length;
    compose();
    expect(shaded()).toBe(2);
    cleanup();
    compose({ paper: { ...DEFAULT_PAPER, edge: 'holes' } });
    expect(shaded()).toBe(1);
  });

  it('chooses what the paper is made of and how its edge is cut, sent with the letter and said to a screen reader', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Paper type' }));
    expect(screen.getByTestId('c-feel-smooth').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('c-feel-petals'));
    fireEvent.click(screen.getByRole('tab', { name: 'Edge' }));
    fireEvent.click(screen.getByTestId('c-edge-torn'));
    expect(within(screen.getByTestId('c-sheet')).getByTestId('paper-feel-petals')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
    expect(screen.getByTestId('c-input').getAttribute('aria-label')).toContain('With petals');
    expect(screen.getByTestId('c-input').getAttribute('aria-label')).toContain('Torn');
    // Smooth and straight again: nothing is sent for them.
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Edge' }));
    fireEvent.click(screen.getByTestId('c-edge-straight'));
    await writeAndSend();
    expect(sent[0]!.decor.paper).toEqual({ ...DEFAULT_PAPER, feel: 'petals' });
  });

  it('turns a pale sheet green for the school board, and puts the board away for a pale colour', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Paper type' }));
    fireEvent.click(screen.getByRole('radio', { name: 'School board' }));
    expect(screen.getByTestId('c-sheet').querySelector('[data-markup]')?.getAttribute('data-markup')).toContain(paperColors({ ...DEFAULT_PAPER, tone: 'forest' }).sheet);
    fireEvent.click(screen.getByRole('tab', { name: 'Paper colour' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Night blue' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Paper type' }));
    expect(screen.getByRole('radio', { name: 'School board' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Paper colour' }));
    fireEvent.click(screen.getByRole('radio', { name: 'White' }));
    await writeAndSend();
    expect(sent[0]!.decor.paper).toEqual({ ...DEFAULT_PAPER, tone: 'white' });
  });

  it('puts a note on the paper, takes its words, size, colour and tilt, and moves it with a finger', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
    expect(screen.getByText('Tap the paper to put a note there, then drag it wherever you like.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('c-add-note'));
    fireEvent.change(screen.getByTestId('c-note-input'), { target: { value: 'Ji te hez dikim' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sea blue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tilt right' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tilt right' }));
    await drag(screen.getByLabelText('Note: Ji te hez dikim'), [
      [100, 100],
      [117, 125],
      [134, 151],
    ]);
    fireEvent.click(screen.getByTestId('c-note-done'));
    await writeAndSend();
    const [stuck] = sent[0]!.decor.notes;
    expect(stuck).toMatchObject({ text: 'Ji te hez dikim', size: 'l', color: 'sea', turn: 10 });
    // It went where the finger took it: 34 points across and 51 down is 100 and 150 page units.
    expect(stuck!.x).toBe(600 + 100);
    expect(stuck!.y).toBeGreaterThan(150);
  });

  it('keeps a note under the finger all the way, and to the sheet once it is let go', async () => {
    const host = pageHost();
    const sent = compose({ host });
    fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
    fireEvent.click(screen.getByTestId('c-add-note'));
    fireEvent.change(screen.getByTestId('c-note-input'), { target: { value: 'Silav' } });
    const held = screen.getByLabelText('Note: Silav');
    // The note, round it the gesture's own view, then the box that moves.
    const across = (): number => Number(/translateX\((-?[\d.e-]+)/.exec(held.parentElement!.parentElement!.style.transform)![1]);
    const from = across();
    fireEvent.mouseDown(held, { clientX: 100, clientY: 100, button: 0, buttons: 1 });
    expect(host.lock).toHaveBeenLastCalledWith(true);
    fireEvent.mouseMove(held, { clientX: 120, clientY: 100, buttons: 1 });
    expect(across()).toBeCloseTo(from + 20);
    fireEvent.mouseMove(held, { clientX: 700, clientY: 100, buttons: 1 });
    fireEvent.mouseUp(held, { clientX: 700, clientY: 100, button: 0 });
    expect(host.lock).toHaveBeenLastCalledWith(false);
    expect(across()).toBeCloseTo(340);
    await writeAndSend();
    expect(sent[0]!.decor.notes[0]!.x).toBe(PAPER_W);
  });

  it('says a note can’t carry a phone number, and the letter waits until it is taken out', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
    fireEvent.click(screen.getByTestId('c-add-note'));
    fireEvent.change(screen.getByTestId('c-note-input'), { target: { value: 'Telefon 0750 123 45 67' } });
    expect(screen.getByTestId('c-note-problem').textContent).toBe(
      'Take the phone number, email address or username out of the note: letters stay in Hevalo.',
    );
    await writeAndSend();
    expect(sent).toEqual([]);
    expect(screen.getByTestId('c-problem').textContent).toBe('Take the phone number, email address or username out of the note: letters stay in Hevalo.');
  });

  it('reads the letter and its notes together, so a number cannot be split between them', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
    fireEvent.click(screen.getByTestId('c-add-note'));
    fireEvent.change(screen.getByTestId('c-note-input'), { target: { value: '45 67' } });
    // The note alone is not yet a phone number.
    expect(screen.queryByTestId('c-note-problem')).toBeNull();
    fireEvent.click(screen.getByTestId('c-note-done'));
    await writeAndSend('Hejmara min 0750 123');
    expect(sent).toEqual([]);
    expect(screen.getByTestId('c-problem').textContent).toBe('Take out the phone number, email address or username: letters stay in Hevalo.');
  });

  it('lets a note left without words go, and holds no more notes than a letter carries', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
    fireEvent.click(screen.getByTestId('c-add-note'));
    fireEvent.click(screen.getByTestId('c-note-done'));
    for (let i = 0; i < NOTES_MAX; i++) {
      fireEvent.click(screen.getByTestId('c-add-note'));
      fireEvent.change(screen.getByTestId('c-note-input'), { target: { value: `Not ${i + 1}` } });
      fireEvent.click(screen.getByTestId('c-note-done'));
    }
    expect(screen.getByTestId('c-add-note').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('c-note-hint').textContent).toBe(`A letter can hold ${NOTES_MAX} notes.`);
    await writeAndSend();
    expect(sent[0]!.decor.notes.map((n) => n.text)).toEqual(Array.from({ length: NOTES_MAX }, (_, i) => `Not ${i + 1}`));
  });

  it('writes in the face chosen with the paper, keeps it with the paper, and says so to a screen reader', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Font' }));
    for (const name of ['Clean', 'Typewriter', 'Handwriting', 'Book']) expect(screen.getByRole('radio', { name })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Clean' }).getAttribute('aria-checked')).toBe('true');
    // Each face is a live sample of itself.
    expect(screen.getByTestId('c-fonts-typewriter').textContent).toBe('Aa');
    fireEvent.click(screen.getByRole('radio', { name: 'Typewriter' }));
    expect(screen.getByRole('radio', { name: 'Typewriter' }).getAttribute('aria-checked')).toBe('true');
    // The carriage's head is a type head now, and the sheet names its face.
    fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
    expect(screen.getByTestId('writing-head-typewriter')).toBeTruthy();
    expect(screen.getByTestId('c-input').getAttribute('aria-label')).toBe('Your letter. Paper: Cream, Lined. Font: Typewriter.');
    await writeAndSend();
    expect(sent[0]!.decor.paper).toEqual({ ...DEFAULT_PAPER, font: 'typewriter', text: TYPED_TEXT.latin });
  });

  it('turns the typewriter’s lamp on and off with a hold on its capsule', async () => {
    compose({ paper: { ...DEFAULT_PAPER, font: 'typewriter' } });
    const hold = async () => {
      fireEvent.mouseDown(screen.getByTestId('writing-capsule'), { button: 0, buttons: 1 });
      await act(async () => new Promise((done) => setTimeout(done, 700)));
      fireEvent.mouseUp(screen.getByTestId('writing-capsule'), { button: 0 });
    };
    expect(screen.queryByTestId('writing-lamp')).toBeNull();
    const carriage = screen.getByTestId('writing-carriage') as unknown as { __reactLayoutHandler?: (e: unknown) => void };
    act(() => carriage.__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 480 } } }));
    expect(getComputedStyle(screen.getByTestId('writing-room')).opacity).toBe('0');
    await hold();
    expect(screen.getByTestId('writing-lamp')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Lights out' }).getAttribute('aria-checked')).toBe('true');
    // The room's dark falls on the words too; the lamp's warmth lies on the paper under them, or the ink would go pale.
    const [glow, words, room] = ['writing-glow', 'c-twin', 'writing-room'].map((id) => screen.getByTestId(id));
    expect(getComputedStyle(room!).opacity).toBe('1');
    expect(glow!.compareDocumentPosition(words!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(words!.compareDocumentPosition(room!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await hold();
    expect(screen.queryByTestId('writing-glow')).toBeNull();
    expect(screen.queryByTestId('writing-lamp')).toBeNull();
  });

  it('keeps no face on a letter written in the app’s own', async () => {
    const sent = compose({ paper: { ...DEFAULT_PAPER, font: 'book' } });
    expect(screen.getByTestId('writing-head-book')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Font' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Clean' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
    expect(screen.getByTestId('writing-head-clean')).toBeTruthy();
    await writeAndSend();
    expect(sent[0]!.decor.paper).toEqual(DEFAULT_PAPER);
    expect(sent[0]!.decor.paper).not.toHaveProperty('font');
  });

  it('counts the letters as a typewriter does, and has the carriage wait at the start of an empty page', () => {
    renderWithProviders(
      <DarkScheme>
        <LetterComposer label="Your letter" busy={false} onSend={() => undefined} canDraw testID="c" />
      </DarkScheme>,
    );
    expect(screen.getByTestId('c-count').textContent).toBe('\u20660 \u200E/\u200E 1\u202f500\u2069');
    expect(screen.getByTestId('writing-carriage')).toBeTruthy();
    // The lights stay on until they are put out, on a dark screen too.
    expect(screen.queryByTestId('writing-lamp')).toBeNull();
    fireEvent.change(screen.getByTestId('c-input'), { target: { value: ' Silav! ' } });
    expect(screen.getByTestId('c-count').textContent).toBe('\u20666 \u200E/\u200E 1\u202f500\u2069');
    // The carriage stays with the writing tool.
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    expect(screen.queryByTestId('writing-carriage')).toBeNull();
  });

  it('puts the lights out with the switch, leaving the carriage’s lamp to light the page, and puts them on again', () => {
    compose({ paper: { ...DEFAULT_PAPER, tone: 'night' } });
    // Night paper alone keeps the lights on.
    expect(screen.queryByTestId('writing-lamp')).toBeNull();
    const lights = screen.getByRole('switch', { name: 'Lights out' });
    expect(lights.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(lights);
    expect(screen.getByRole('switch', { name: 'Lights out' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('writing-lamp')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Lights out' }));
    expect(screen.queryByTestId('writing-lamp')).toBeNull();
  });

  it('offers a first line in the Kurdish being learnt on an empty page, and types the one chosen onto it', async () => {
    const sent = compose();
    const input = screen.getByTestId('c-input') as HTMLTextAreaElement;
    expect(input.getAttribute('placeholder')).toBe('Begin here.');
    fireEvent.click(screen.getByRole('button', { name: 'Need a first line?' }));
    // The placeholder steps aside for the lines, each with its meaning.
    expect(input.getAttribute('placeholder')).toBeNull();
    expect(screen.getByRole('button', { name: 'Silav! Tu çawa yî?, Hello! How are you?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Roj baş! Tu çawa yî?, Good day! How are you?' }));
    // Under Reduce Motion it is on the paper at once.
    await waitFor(() => expect(input.value).toBe('Roj baş! Tu çawa yî?'));
    expect(screen.queryByRole('button', { name: 'Need a first line?' })).toBeNull();
    fireEvent.click(screen.getByTestId('c-send'));
    expect(sent[0]!.body).toBe('Roj baş! Tu çawa yî?');
  });

  it('offers Soranî first lines to a learner of Soranî, and shows each face in its script', () => {
    rememberCourseDialect('ckb', memoryStore());
    compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Font' }));
    expect(screen.getByTestId('c-fonts-hand').textContent).toBe('ئا');
    fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
    fireEvent.click(screen.getByRole('button', { name: 'Need a first line?' }));
    expect(screen.getByRole('button', { name: 'سڵاو! چۆنیت؟, Hello! How are you?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Silav!/ })).toBeNull();
  });

  it('draws with a pencil’s grain and a crayon’s wax, each in passes of its own', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Pencil' }));
    await draw([
      [20, 20],
      [80, 40],
    ]);
    // A soft graphite line and the grain over it.
    await waitFor(() => expect(linesDrawn()).toBe(2));
    fireEvent.click(screen.getByRole('radio', { name: 'Crayon' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }));
    await draw([
      [20, 120],
      [80, 140],
    ]);
    // A faint middle and two waxy passes either side of it.
    await waitFor(() => expect(linesDrawn()).toBe(5));
    await writeAndSend();
    expect(sent[0]!.decor.strokes.map((s) => [s.tool, s.width])).toEqual([
      ['pencil', 4],
      ['crayon', 12],
    ]);
  });

  it('rubs out the lines a finger passes over with the eraser, as one step that undo brings back', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    await draw([
      [20, 20],
      [80, 20],
    ]);
    await draw([
      [20, 200],
      [80, 200],
    ]);
    await waitFor(() => expect(linesDrawn()).toBe(2));
    fireEvent.click(screen.getByRole('radio', { name: 'Eraser' }));
    // The eraser has no colour; it says how it works instead.
    expect(screen.queryByTestId('c-paints')).toBeNull();
    expect(screen.getByTestId('c-draw-note').textContent).toBe('Drag across a line to rub it out. Undo brings it back.');
    await draw([
      [50, 5],
      [50, 40],
    ]);
    await waitFor(() => expect(linesDrawn()).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(linesDrawn()).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(linesDrawn()).toBe(1);
    await writeAndSend();
    // The line left is the lower one.
    expect(sent[0]!.decor.strokes).toHaveLength(1);
    expect(sent[0]!.decor.strokes[0]!.points[1]).toBeGreaterThan(500);
  });

  it('rubs out only what the moving finger passes over when a hand rests on another line', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    await draw([
      [20, 20],
      [80, 20],
    ]);
    await draw([
      [20, 200],
      [80, 200],
    ]);
    fireEvent.click(screen.getByRole('radio', { name: 'Eraser' }));
    const canvas = screen.getByTestId('c-canvas');
    const down: Record<number, [number, number]> = { 1: [50, 200] };
    await touch(canvas, 'touchstart', [1], down);
    down[2] = [50, 60];
    await touch(canvas, 'touchstart', [2], down);
    for (const y of [40, 10]) {
      down[2] = [50, y];
      await touch(canvas, 'touchmove', [2], down);
    }
    await touch(canvas, 'touchend', [1, 2], down);
    await waitFor(() => expect(linesDrawn()).toBe(1));
    await writeAndSend();
    expect(sent[0]!.decor.strokes[0]!.points[1]).toBeGreaterThan(500);
  });
});

const letter = (over: Partial<LetterItem> = {}): LetterItem => ({
  id: 'l2',
  mine: false,
  body: 'Silav Rojda! Ez Baran im, ji Hewlêrê.',
  removed: false,
  sentAt: '2026-11-13T10:00:00.000Z',
  readAt: null,
  decor: null,
  ...over,
});

describe('a letter as it is read', () => {
  it('is on its own paper, with its drawing and its notes, and says so to a screen reader', () => {
    const decor: LetterDecor = { paper: { style: 'dotted', tone: 'sky', ink: 'teal' }, strokes: [line([100, 300, 200, 320, 300, 300])], notes: [note({ text: 'Bihar xweş e' })] };
    renderWithProviders(<LetterSheet letter={letter({ decor })} from="Baran" />);
    const sheet = screen.getByTestId('letter-l2');
    const markup = sheet.querySelector('[data-markup]')?.getAttribute('data-markup') ?? '';
    expect(markup).toContain(paperColors(decor.paper).sheet);
    // The drawing is on the paper, under the writing, laid down as the composer draws it.
    expect(sheet.querySelector('[data-testid="letter-paper-strokes"] path')?.getAttribute('d')).toContain('M100 300');
    expect(screen.getByText('Silav Rojda! Ez Baran im, ji Hewlêrê.')).toBeTruthy();
    expect(screen.getByText('Bihar xweş e')).toBeTruthy();
    expect(screen.getByLabelText(/^Letter from Baran, .+\. Paper: Sky blue, Dotted\. There’s a drawing on it\. There’s a note on it\.$/)).toBeTruthy();
  });

  it('is on the plain paper when it has none of its own', () => {
    renderWithProviders(<LetterSheet letter={letter()} from="Baran" />);
    expect(screen.getByTestId('letter-l2').querySelector('[data-markup]')?.getAttribute('data-markup')).toContain(paperColors(DEFAULT_PAPER).sheet);
    expect(screen.getByLabelText(/Paper: Cream, Lined\.$/)).toBeTruthy();
  });

  it('keeps the words of a typed letter as they were written, over their ink, to be read aloud and copied', () => {
    renderWithProviders(<LetterSheet letter={letter({ decor: { paper: { ...DEFAULT_PAPER, font: 'typewriter', text: TYPED_TEXT.latin }, strokes: [], notes: [] } })} from="Baran" />);
    expect(getComputedStyle(screen.getByText('Silav Rojda! Ez Baran im, ji Hewlêrê.')).color).toBe('rgba(0, 0, 0, 0)');
  });

  it('is a plain card once it has been taken down, with nothing of its paper, drawing or notes', () => {
    renderWithProviders(<LetterSheet letter={letter({ removed: true, body: '', decor: null })} from="Baran" onReport={() => undefined} />);
    expect(screen.getByText('Hevalo took this letter down.')).toBeTruthy();
    expect(screen.getByTestId('letter-l2').querySelector('[data-markup]')).toBeNull();
    expect(screen.queryByTestId('letter-report-l2')).toBeNull();
  });
});

describe('a letter on your widget', () => {
  const thread = (): LetterThread => ({
    threadId: THREAD,
    person: baran,
    letters: [letter({ id: 'l1', mine: true, body: 'Silav!' }), letter()],
    yourTurn: true,
    closed: false,
  });

  it('is put on your widget from under it, and taken off again, the widget asked each time to show it', async () => {
    let pinned: string | null = null;
    const client = fakeClient({
      [`GET ${letterThreadPath(THREAD)}`]: ok(thread()),
      'GET /letters/widget/prefs': () => Promise.resolve(ok({ pinnedLetterId: pinned, showWords: false })),
      'PUT /letters/widget/prefs': (body: unknown) => {
        pinned = (body as { pinnedLetterId: string | null }).pinnedLetterId;
        return Promise.resolve(ok({ pinnedLetterId: pinned, showWords: false }));
      },
    } as never);
    testAuth.client = client;
    renderWithProviders(<LetterThreadScreen threadId={THREAD} onExit={() => undefined} />);
    // Only a received letter can go on your widget.
    fireEvent.click(await screen.findByRole('button', { name: 'Show on my widget, Letter from Baran' }));
    expect(screen.queryByTestId('letter-widget-l1')).toBeNull();
    await waitFor(() => expect(client.calls.find((c) => c.method === 'PUT')?.body).toEqual({ pinnedLetterId: 'l2' }));
    expect(await screen.findByRole('button', { name: 'Take off my widget, Letter from Baran' })).toBeTruthy();
    expect(reloadLetterWidget).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(/On your widget\.$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Take off my widget, Letter from Baran' }));
    const puts = () => client.calls.filter((c) => c.method === 'PUT').map((c) => c.body);
    await waitFor(() => expect(puts()).toEqual([{ pinnedLetterId: 'l2' }, { pinnedLetterId: null }]));
    expect(await screen.findByRole('button', { name: 'Show on my widget, Letter from Baran' })).toBeTruthy();
    expect(reloadLetterWidget).toHaveBeenCalledTimes(2);
  });

  it('pins at once, ends rapid taps on the last one, and puts a refused pin back', async () => {
    const answers: ((r: unknown) => void)[] = [];
    const client = fakeClient({
      [`GET ${letterThreadPath(THREAD)}`]: ok(thread()),
      'GET /letters/widget/prefs': ok({ pinnedLetterId: null, showWords: false }),
      'PUT /letters/widget/prefs': () => new Promise((resolve) => answers.push(resolve)),
    } as never);
    testAuth.client = client;
    renderWithProviders(<LetterThreadScreen threadId={THREAD} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show on my widget, Letter from Baran' }));
    fireEvent.click(screen.getByRole('button', { name: 'Take off my widget, Letter from Baran' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show on my widget, Letter from Baran' }));
    expect(screen.getByRole('button', { name: 'Take off my widget, Letter from Baran' })).toBeTruthy();
    const puts = () => client.calls.filter((c) => c.method === 'PUT').map((c) => c.body);
    expect(puts()).toEqual([{ pinnedLetterId: 'l2' }]);
    await act(async () => answers[0]!({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    // The last tap wanted what was refused: back to the newest letter, and why is said.
    expect(screen.getByRole('button', { name: 'Show on my widget, Letter from Baran' })).toBeTruthy();
    expect(screen.getByTestId('letters-widget-error').textContent).toBe('Can’t reach Hevalo right now. Check your connection and try again.');
    expect(reloadLetterWidget).not.toHaveBeenCalled();
  });

  it('says so when the letter was taken down meanwhile, and reads the letters again', async () => {
    let removed = false;
    const client = fakeClient({
      [`GET ${letterThreadPath(THREAD)}`]: () => {
        const now = thread();
        return Promise.resolve(ok(removed ? { ...now, letters: [now.letters[0]!, letter({ removed: true, body: '' })] } : now));
      },
      'GET /letters/widget/prefs': ok({ pinnedLetterId: null, showWords: true }),
      'PUT /letters/widget/prefs': () => {
        removed = true;
        return Promise.resolve(fail({ code: 'LETTER_REMOVED', status: 409 }));
      },
    } as never);
    testAuth.client = client;
    renderWithProviders(<LetterThreadScreen threadId={THREAD} onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('letter-widget-l2'));
    expect((await screen.findByTestId('letters-widget-error')).textContent).toBe('Hevalo took this letter down.');
    // Re-read, it is a removed letter with nothing left to pin.
    await waitFor(() => expect(screen.queryByTestId('letter-widget-l2')).toBeNull());
    expect(reloadLetterWidget).not.toHaveBeenCalled();
  });

  it('offers nothing to pin until the server has said what is pinned', async () => {
    testAuth.client = fakeClient({ [`GET ${letterThreadPath(THREAD)}`]: ok(thread()) });
    renderWithProviders(<LetterThreadScreen threadId={THREAD} onExit={() => undefined} />);
    expect(await screen.findByTestId('letter-report-l2')).toBeTruthy();
    expect(screen.queryByTestId('letter-widget-l2')).toBeNull();
  });

  it('answers on paper of your own, and a pen pal’s answer may carry a drawing', async () => {
    const client = fakeClient({
      [`GET ${letterThreadPath(THREAD)}`]: ok(thread()),
      [`POST /letters/threads/${THREAD}`]: (body: unknown) => Promise.resolve(ok({ letter: letter({ id: 'l3', mine: true, body: 'Spas!', decor: (body as ComposedLetter).decor }) })),
    } as never);
    testAuth.client = client;
    renderWithProviders(<LetterThreadScreen threadId={THREAD} onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Draw' }));
    await drag(screen.getByTestId('letters-reply-canvas'), [
      [20, 20],
      [55, 40],
      [90, 60],
    ]);
    fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
    fireEvent.change(screen.getByTestId('letters-reply-input'), { target: { value: 'Spas!' } });
    fireEvent.click(screen.getByTestId('letters-reply-send'));
    await waitFor(() => expect((client.calls.find((c) => c.method === 'POST')?.body as ComposedLetter | undefined)?.decor.strokes).toHaveLength(1));
    // The sent letter is in the correspondence on its paper, with its drawing.
    expect(await screen.findByTestId('letter-l3')).toBeTruthy();
    await act(async () => undefined);
  });
});
