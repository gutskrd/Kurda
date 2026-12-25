// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Animated } from 'react-native';
import {
  DEFAULT_PAPER,
  PAPER_H,
  PAPER_W,
  PICTURE_W,
  STICKERS,
  STICKERS_MAX,
  STICKER_TRAYS,
  STICKER_SIZE,
  STICKER_SIZES,
  STICKER_TURN_MAX,
  decorErrorCode,
  stickerSays,
  type LetterDecor,
  type LetterItem,
  type PaperSticker,
} from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { en } from '../i18n/catalogues/en';
import { LetterComposer, type ComposedLetter } from './LetterComposer';
import { LetterSheet } from './LetterParts';
import { letterErrorText } from './errors';
import { PostOnPaper, decorated } from '../feed/PostPaper';
import { stickerName } from './StickerArt';
import type { TranslationKey } from '../i18n/translations';
import type { PaperHost } from './usePaperScroll';
import {
  canStep,
  decorWithStickers,
  fitSticker,
  freeInSight,
  middleInSight,
  numberedStickers,
  paperStickers,
  pictureArea,
  pictureFrame,
  placeSticker,
  renumberStickers,
  stepSticker,
  stickersOn,
  withStickers,
} from './stickerKit';

patchReactNativeWeb({ reduceMotion: true });

afterEach(() => {
  cleanup();
  patchReactNativeWeb({ reduceMotion: true });
});

const SHEET = { width: PAPER_W, height: PAPER_H };
/** The English catalogue as the app reads it, with its blanks filled. */
const english = (key: TranslationKey, vars?: Record<string, string | number>): string => en[key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name]));
const sticker = (over: Partial<PaperSticker> = {}): PaperSticker => ({ kind: 'hevalo', x: 500, y: 700, size: STICKER_SIZE, turn: 0, ...over });

describe('the stickers’ arithmetic', () => {
  it('slaps the first sticker where it is asked, the next ones further round, each in sight and leaning its own way', () => {
    const first = placeSticker('tea', { x: 500, y: 700 }, SHEET, 0);
    expect(first).toEqual({ kind: 'tea', x: 500, y: 700, size: STICKER_SIZE, turn: -6 });
    const placed = Array.from({ length: STICKERS_MAX }, (_, i) => placeSticker('tea', { x: 500, y: 700 }, SHEET, i));
    // No two land closer than half a sticker, so none hides another, and none far from where they were asked for.
    for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(STICKER_SIZE / 2);
    for (const s of placed) expect(Math.hypot(s.x - 500, s.y - 700)).toBeLessThan(STICKER_SIZE * 2.5);
    expect(new Set(placed.map((s) => s.turn)).size).toBeGreaterThan(6);
  });

  it('puts a new sticker under the words and beside the ones already there, while there is room', () => {
    const room = { top: 600, bottom: 1100 };
    const stuck: PaperSticker[] = [];
    for (const kind of ['tulips', 'tea', 'wordSmile'] as const) stuck.push(placeSticker(kind, { x: 500, y: 500 }, SHEET, stuck.length, { ...room, stuck: [...stuck] }));
    expect(stuck[0]).toMatchObject({ x: 500, y: 850 });
    for (const s of stuck) {
      expect(s.y - s.size / 2).toBeGreaterThanOrEqual(room.top);
      expect(s.y + s.size / 2).toBeLessThanOrEqual(room.bottom);
    }
    for (const [i, a] of stuck.entries()) for (const b of stuck.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.size + b.size) * 0.4);
    // Nearly room enough: under the words all the same, a little out of sight.
    expect(placeSticker('tulips', { x: 500, y: 500 }, SHEET, 0, { top: 599.3, bottom: 860.7, stuck: [] })).toMatchObject({ x: 500, y: 750 });
    // No room under the words: near the middle in sight, as before.
    expect(placeSticker('tulips', { x: 500, y: 500 }, SHEET, 0, { top: 1000, bottom: 1100, stuck: [] })).toEqual(placeSticker('tulips', { x: 500, y: 500 }, SHEET, 0));
  });

  it('finds the free part of a sheet between its words and the bar at the foot of the screen', () => {
    expect(freeInSight(300, 1000, 896, 0.5, SHEET, 400)).toEqual({ top: 420, bottom: 1000 });
    // Scrolled past the words, it starts where the screen does.
    expect(freeInSight(-400, 1000, 896, 0.5, SHEET, 400)).toEqual({ top: 800, bottom: PAPER_H });
  });

  it('keeps a new sticker whole on what it lands on, and in the middle of something smaller than itself', () => {
    const half = STICKER_SIZE / 2;
    expect(placeSticker('star', { x: 0, y: 5000 }, SHEET, 0)).toMatchObject({ x: half, y: PAPER_H - half });
    expect(placeSticker('star', { x: 9, y: 9 }, { width: 120, height: 80 }, 3)).toMatchObject({ x: 60, y: 40 });
  });

  it('holds a sticker to its sheet and its limits, in whole units and tenths of a degree', () => {
    expect(fitSticker({ kind: 'rose', x: -40, y: 99999, size: 9999, turn: 80, on: 2 }, SHEET)).toEqual({
      kind: 'rose',
      x: 0,
      y: PAPER_H,
      size: STICKER_SIZES[1],
      turn: STICKER_TURN_MAX,
    });
    expect(fitSticker(sticker({ x: 10.4, y: 20.6, size: 2, turn: -12.345 }), SHEET)).toEqual(sticker({ x: 10, y: 21, size: STICKER_SIZES[0], turn: -12.3 }));
  });

  it('moves, sizes and turns a sticker a step at a time for a screen reader, and offers no step that would do nothing', () => {
    const s = sticker();
    expect(stepSticker(s, 'up', SHEET)).toMatchObject({ x: 500, y: 640 });
    expect(stepSticker(s, 'right', SHEET)).toMatchObject({ x: 560, y: 700 });
    expect(stepSticker(s, 'bigger', SHEET).size).toBe(Math.round(STICKER_SIZE * 1.25));
    expect(stepSticker(s, 'smaller', SHEET).size).toBe(Math.round(STICKER_SIZE / 1.25));
    expect(stepSticker(s, 'turnLeft', SHEET).turn).toBe(-15);
    const edge = sticker({ x: 0, y: PAPER_H, size: STICKER_SIZES[1], turn: STICKER_TURN_MAX });
    expect(['left', 'down', 'bigger', 'turnRight'].map((step) => canStep(edge, step as never, SHEET))).toEqual([false, false, false, false]);
    expect(['right', 'up', 'smaller', 'turnLeft'].map((step) => canStep(edge, step as never, SHEET))).toEqual([true, true, true, true]);
  });

  it('maps a picture’s own units onto its box, whole or filling it, as the picture itself is fitted', () => {
    // A landscape picture, twice as wide as tall, in a square box 300 points across.
    expect(pictureArea(2)).toEqual({ width: PICTURE_W, height: PICTURE_W / 2 });
    expect(pictureFrame({ width: 300, height: 300 }, 2, 'contain')).toEqual({ scale: 0.3, left: 0, top: 75 });
    expect(pictureFrame({ width: 300, height: 300 }, 2, 'cover')).toEqual({ scale: 0.6, left: -150, top: 0 });
    // A shape not known yet is taken as square, and a picture no taller than four times its width.
    expect(pictureArea(null)).toEqual({ width: PICTURE_W, height: PICTURE_W });
    expect(pictureArea(0.1).height).toBe(PICTURE_W * 4);
  });

  it('finds the middle of the part of the sheet in sight, and of its first screenful when none of it is', () => {
    // The sheet starts 200 points above the screen and runs 1000 points down: 800 points of screen show 200…1000 of it.
    expect(middleInSight(-200, 1000, 800, 0.5, SHEET)).toEqual({ x: PAPER_W / 2, y: 1200 });
    // Below the screen, the middle of the screenful it starts with.
    expect(middleInSight(900, 1000, 800, 0.5, SHEET)).toEqual({ x: PAPER_W / 2, y: 800 });
    // A screen not measured shows the sheet from its top down.
    expect(middleInSight(0, 600, 0, 0.5, SHEET)).toEqual({ x: PAPER_W / 2, y: 600 });
  });

  it('numbers each picture’s stickers by its place, and follows the pictures as they are left out or moved', () => {
    const onA = sticker({ kind: 'heart' });
    const onC = sticker({ kind: 'moon' });
    const onPaper = sticker({ kind: 'cloud' });
    const numbered = numberedStickers([{ stickers: [onA] }, {}, { stickers: [onC] }]);
    expect(numbered).toEqual([
      { ...onA, on: 0 },
      { ...onC, on: 2 },
    ]);
    expect(stickersOn(numbered, 2)).toEqual([onC]);
    // The middle picture left out and the last put first: its sticker goes with it, and the paper keeps its own.
    expect(renumberStickers([...numbered, onPaper], [2, 0])).toEqual([{ ...onA, on: 1 }, { ...onC, on: 0 }, onPaper]);
    expect(renumberStickers(numbered, [1])).toEqual([]);
    expect(paperStickers([...numbered, onPaper])).toEqual([onPaper]);
    expect(withStickers([{ url: 'a' }, { url: 'b' }, { url: 'c' }], { stickers: numbered })).toEqual([
      { url: 'a', stickers: [onA] },
      { url: 'b' },
      { url: 'c', stickers: [onC] },
    ]);
    // A decor without stickers leaves them out, as one from before stickers reads.
    expect(decorWithStickers({ paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [onPaper] }, [])).toEqual({ paper: DEFAULT_PAPER, strokes: [], notes: [] });
  });

  it('names every sticker in the reader’s language rather than by its English fallback', () => {
    for (const kind of STICKERS) expect(stickerName((key) => key, kind)).toBe(stickerSays(kind)?.says ?? `letters.sticker.name.${kind}`);
    expect(stickerName(english, 'hevalo')).toBe('Hevalo the deer');
    // One with words on it is called by them, whatever language the reader has.
    expect(stickerName(english, 'wordSmile')).toBe('Bikene, ken li te tê');
  });
});

/** The composer on its own, as a screen holds it, recording what it sends. */
function compose({ host }: { host?: PaperHost } = {}) {
  const sent: ComposedLetter[] = [];
  renderWithProviders(<LetterComposer label="Your letter" busy={false} onSend={(l) => sent.push(l)} canDraw paper={DEFAULT_PAPER} host={host} testID="c" />);
  return sent;
}

async function writeAndSend(body = 'Silav Baran!'): Promise<void> {
  fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
  fireEvent.change(screen.getByTestId('c-input'), { target: { value: body } });
  fireEvent.click(screen.getByTestId('c-send'));
}

const pageHost = () => ({ lock: vi.fn<PaperHost['lock']>(), by: vi.fn<PaperHost['by']>(), reveal: vi.fn<PaperHost['reveal']>() });

/** The sheet is 340 points wide in these tests: a point is this many page units. */
const SCALE = 340 / PAPER_W;
/** Where a tap on the tray lands the first sticker: the middle of the sheet, all of whose first page is in sight. */
const MIDDLE = { x: PAPER_W / 2, y: PAPER_H / 2 };

const stickerCount = (): number => screen.queryAllByTestId(/^c-sticker-\d+$/).length;

/** Picks a sticker from its tray and waits for it to land. */
async function slap(name: string, tray = 'Hevalo'): Promise<void> {
  const before = stickerCount();
  // The trays open where they were left, and each test starts from its own.
  fireEvent.click(within(screen.getByTestId('c-stickers-tab')).getByRole('tab', { name: tray }));
  fireEvent.click(screen.getByRole('button', { name }));
  await waitFor(() => expect(stickerCount()).toBe(before + 1));
}

interface Fiber {
  memoizedProps?: Record<string, unknown>;
  return?: Fiber;
}
/** The props an element was given as a phone reads them, which the web build does not put on the page: the nearest that have `name`. */
function phoneProps(el: HTMLElement, name: string): Record<string, unknown> {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))!;
  let fiber = (el as unknown as Record<string, Fiber | undefined>)[key];
  while (fiber && fiber.memoizedProps?.[name] === undefined) fiber = fiber.return;
  return fiber?.memoizedProps ?? {};
}
/** The actions a screen reader is offered on an element. */
const readerActions = (el: HTMLElement) => phoneProps(el, 'onAccessibilityAction').accessibilityActions as { name: string; label: string }[];
/** A screen reader's action on an element, as the phone sends one. */
function readerAction(el: HTMLElement, actionName: string): void {
  act(() => (phoneProps(el, 'onAccessibilityAction').onAccessibilityAction as (e: unknown) => void)({ nativeEvent: { actionName } }));
}
/** Whether an element and all in it are hidden from both phones’ screen readers. */
function unread(el: HTMLElement): boolean {
  const props = phoneProps(el, 'importantForAccessibility');
  return props.importantForAccessibility === 'no-hide-descendants' && props.accessibilityElementsHidden === true;
}

/** A finger dragged in screen points, pausing briefly between points as a real one does. */
async function drag(target: HTMLElement, path: [number, number][]): Promise<void> {
  const [first, ...rest] = path;
  fireEvent.mouseDown(target, { clientX: first![0], clientY: first![1], button: 0, buttons: 1 });
  for (const [x, y] of rest) {
    await new Promise((resolve) => setTimeout(resolve, 3));
    fireEvent.mouseMove(target, { clientX: x, clientY: y, buttons: 1 });
  }
  fireEvent.mouseUp(target, { clientX: path[path.length - 1]![0], clientY: path[path.length - 1]![1], button: 0 });
}

/** Fingers on the glass: each touch by id and position, those that changed now, and all that are down. */
async function touch(target: HTMLElement, type: 'touchstart' | 'touchmove' | 'touchend', changed: number[], down: Record<number, [number, number]>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 3));
  const of = (id: number) => {
    const [x, y] = down[id]!;
    return { identifier: id, clientX: x, clientY: y, pageX: x, pageY: y, target, force: 1 };
  };
  const event = new Event(type, { bubbles: true, cancelable: true });
  const ended = type === 'touchend';
  Object.assign(event, {
    changedTouches: changed.map(of),
    touches: Object.keys(down)
      .map(Number)
      .filter((id) => !(ended && changed.includes(id)))
      .map(of),
  });
  fireEvent(target, event);
}

describe('the stickers tool', () => {
  it('opens the trays in a sheet, every sticker in big named tiles', () => {
    compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    const trays = within(screen.getByTestId('c-stickers-tab'));
    expect(trays.getAllByRole('tab').map((r) => r.getAttribute('aria-label'))).toEqual(['Favourites', 'Hevalo', 'Words', 'Flowers', 'Animals', 'Kurdish', 'Paper and tape', 'Fun']);
    const tiles = () => screen.getByTestId('c-stickers-tiles').querySelectorAll('[role="button"]');
    for (const [name, tray] of [['Hevalo', 'hevalo'], ['Kurdish', 'kurdish'], ['Fun', 'mood'], ['Animals', 'animals']] as const) {
      fireEvent.click(trays.getByRole('tab', { name }));
      expect(tiles()).toHaveLength(STICKER_TRAYS[tray].length);
    }
    fireEvent.click(trays.getByRole('tab', { name: 'Kurdish' }));
    expect(screen.getByRole('button', { name: 'Glass of tea' })).toBeTruthy();
    fireEvent.click(trays.getByRole('tab', { name: 'Fun' }));
    expect(screen.getByRole('button', { name: 'Smiling cloud' })).toBeTruthy();
  });

  it('slaps a sticker on the middle of the paper in sight with a tap felt, picks it up, and sends it with the letter', async () => {
    const felt: HapticEvent[] = [];
    resetHaptics();
    const stop = onHaptic((e) => felt.push(e));
    try {
      const sent = compose();
      fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
      await slap('Hevalo the deer');
      expect(felt).toContain('tap');
      // The one just stuck on is picked up, with its button to take it off and its corner to size and turn it.
      expect(screen.getByTestId('c-sticker-0-remove')).toBeTruthy();
      expect(screen.getByTestId('c-sticker-0-handle')).toBeTruthy();
      expect(screen.getByRole('img', { name: 'Hevalo the deer' })).toBeTruthy();
      expect(screen.getByTestId('c-sticker-hint').textContent).toBe('Drag it with one finger. Use two to make it bigger or turn it.');
      // The next lands a little apart, and is the one picked up now.
      fireEvent.click(screen.getByTestId('c-add-sticker'));
      await slap('Heart', 'Fun');
      expect(screen.queryByTestId('c-sticker-0-remove')).toBeNull();
      expect(screen.getByTestId('c-sticker-1-remove')).toBeTruthy();
      // A tap away from them puts it down.
      fireEvent.click(screen.getByTestId('c-sticker-away'));
      expect(screen.queryByTestId('c-sticker-1-remove')).toBeNull();

      await writeAndSend();
      const first = placeSticker('hevalo', MIDDLE, SHEET, 0);
      expect(sent[0]!.decor.stickers).toEqual([first, placeSticker('heart', MIDDLE, SHEET, 1, { top: 0, bottom: PAPER_H, stuck: [first] })]);
      expect(sent[0]!.decor.stickers![0]).toEqual({ kind: 'hevalo', x: MIDDLE.x, y: MIDDLE.y, size: STICKER_SIZE, turn: -6 });
    } finally {
      stop();
    }
  });

  it('lands a sticker at its size at once under Reduce Motion, and a quarter larger springing down otherwise', async () => {
    // The spring is held where it starts, so the sticker is seen as it lands.
    const spring = vi.spyOn(Animated, 'spring').mockImplementation(() => ({ start: () => undefined, stop: () => undefined, reset: () => undefined }));
    try {
      const transform = (key: number) => (screen.getByTestId(`c-sticker-${key}`).parentElement as HTMLElement).style.transform;
      compose();
      fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
      await act(async () => undefined);
      await slap('Trophy');
      expect(transform(0)).toContain('scale(1)');
      expect(spring).not.toHaveBeenCalled();
      cleanup();

      patchReactNativeWeb({ reduceMotion: false });
      compose();
      fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
      // Reduce Motion is read as the composer opens; a sticker stuck on after that pops.
      await act(async () => undefined);
      await slap('Trophy');
      expect(transform(0)).toContain('scale(1.25)');
      expect(spring).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1 }));
    } finally {
      spring.mockRestore();
    }
  });

  it('moves a sticker with one finger, holding the page still while it is held', async () => {
    const host = pageHost();
    const sent = compose({ host });
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    expect(host.lock).toHaveBeenLastCalledWith(false);
    const held = screen.getByTestId('c-sticker-0');
    fireEvent.mouseDown(held, { clientX: 100, clientY: 100, button: 0, buttons: 1 });
    expect(host.lock).toHaveBeenLastCalledWith(true);
    for (const [x, y] of [
      [117, 125],
      [134, 151],
    ] as const) {
      await new Promise((resolve) => setTimeout(resolve, 3));
      fireEvent.mouseMove(held, { clientX: x, clientY: y, buttons: 1 });
    }
    fireEvent.mouseUp(held, { clientX: 134, clientY: 151, button: 0 });
    expect(host.lock).toHaveBeenLastCalledWith(false);
    await writeAndSend();
    // 34 points across and 51 down is 100 and 150 page units.
    expect(sent[0]!.decor.stickers![0]).toMatchObject({ x: MIDDLE.x + 100, y: MIDDLE.y + 150, size: STICKER_SIZE });
  });

  it('pinches a sticker bigger and twists it round with two fingers', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    const held = screen.getByTestId('c-sticker-0');
    const down: Record<number, [number, number]> = { 1: [100, 200], 2: [150, 200] };
    await touch(held, 'touchstart', [1, 2], down);
    // On the way to half as far apart again, turned twenty degrees.
    const spread = (span: number, degrees: number): [number, number] => [100 + span * Math.cos((degrees * Math.PI) / 180), 200 + span * Math.sin((degrees * Math.PI) / 180)];
    down[2] = spread(62.5, 10);
    await touch(held, 'touchmove', [2], down);
    down[2] = spread(75, 20);
    await touch(held, 'touchmove', [2], down);
    await touch(held, 'touchend', [1, 2], down);
    await writeAndSend();
    expect(sent[0]!.decor.stickers![0]).toMatchObject({ size: Math.round(STICKER_SIZE * 1.5), turn: -6 + 20 });
  });

  it('sizes and turns the picked sticker by its corner with one finger, about its middle', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    // The corner sits half the sticker's width down and along from its middle, turned with it.
    const half = (STICKER_SIZE * SCALE) / 2;
    const lean = (-6 * Math.PI) / 180;
    const [ox, oy] = [half * Math.cos(lean) - half * Math.sin(lean), half * Math.sin(lean) + half * Math.cos(lean)];
    const [cx, cy] = [200 - ox, 200 - oy];
    // Pulled half as far again from the middle, and round by thirty degrees.
    const turn = (30 * Math.PI) / 180;
    const to = (k: number, a: number): [number, number] => [cx + k * (ox * Math.cos(a) - oy * Math.sin(a)), cy + k * (ox * Math.sin(a) + oy * Math.cos(a))];
    await drag(screen.getByTestId('c-sticker-0-handle'), [[200, 200], to(1.2, turn / 2), to(1.5, turn)]);
    await writeAndSend();
    expect(sent[0]!.decor.stickers![0]).toMatchObject({ x: MIDDLE.x, y: MIDDLE.y, size: Math.round(STICKER_SIZE * 1.5), turn: -6 + 30 });
  });

  /** Where a view is moved to on the phone's own thread, in points, with its turn and stretch if it has them. */
  const seenAt = (el: HTMLElement): { x: number; y: number; turn: number; scale: number } => {
    const said = (part: string): number => Number(new RegExp(`${part}\\((-?[\\d.e-]+)`).exec(el.style.transform)?.[1] ?? NaN);
    return { x: said('translateX'), y: said('translateY'), turn: said('rotate'), scale: said('scale') };
  };
  const board = (key: number): HTMLElement => screen.getByTestId(`c-sticker-${key}`).parentElement!.parentElement!.parentElement!.parentElement!;
  const move = async (target: Element, x: number, y: number): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, 3));
    fireEvent.mouseMove(target, { clientX: x, clientY: y, buttons: 1 });
  };

  it('is seen under the finger all the way with its controls on its corners, and is put once', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    const held = screen.getByTestId('c-sticker-0');
    const corner = (part: 'remove' | 'handle') => (part === 'remove' ? screen.getByTestId('c-sticker-0-remove').parentElement! : screen.getByTestId('c-sticker-0-handle'));
    const from = seenAt(board(0));
    const [first, last] = [seenAt(corner('remove')), seenAt(corner('handle'))];
    fireEvent.mouseDown(held, { clientX: 100, clientY: 100, button: 0, buttons: 1 });
    await move(held, 117, 125);
    expect(seenAt(board(0)).x).toBeCloseTo(from.x + 17);
    expect(seenAt(board(0)).y).toBeCloseTo(from.y + 25);
    for (const [part, was] of [['remove', first], ['handle', last]] as const) {
      expect(seenAt(corner(part)).x).toBeCloseTo(was.x + 17);
      expect(seenAt(corner(part)).y).toBeCloseTo(was.y + 25);
    }
    // Off the sheet's side it gives, less than the finger goes, and comes back to the edge.
    await move(held, -200, 100);
    expect(seenAt(board(0)).x).toBeLessThan(0);
    expect(seenAt(board(0)).x).toBeGreaterThan(from.x - 300);
    fireEvent.mouseUp(held, { clientX: -200, clientY: 100, button: 0 });
    expect(seenAt(board(0)).x).toBeCloseTo(0);
    await writeAndSend();
    expect(sent[0]!.decor.stickers![0]).toMatchObject({ x: 0, y: MIDDLE.y, size: STICKER_SIZE, turn: -6 });
  });

  it('counts a second finger that lands beside a small sticker, and keeps the point between them between them', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    const held = screen.getByTestId('c-sticker-0');
    const beside = board(0).parentElement!;
    const from = seenAt(board(0));
    const down: Record<number, [number, number]> = { 1: [100, 200] };
    await touch(held, 'touchstart', [1], down);
    down[2] = [200, 200];
    await touch(beside, 'touchstart', [2], down);
    // Half as far apart again and thirty points lower, round a point that was at (150, 200) and is now at (150, 230).
    down[1] = [75, 230];
    down[2] = [225, 230];
    await touch(held, 'touchmove', [1, 2], down);
    const [x, y] = [150 + 1.5 * (from.x - 150), 230 + 1.5 * (from.y - 200)];
    expect(seenAt(board(0)).scale).toBeCloseTo(1.5);
    expect(seenAt(board(0)).x).toBeCloseTo(x);
    expect(seenAt(board(0)).y).toBeCloseTo(y);
    // The first lifts, and the other goes on with it from there.
    await touch(held, 'touchend', [1], down);
    delete down[1];
    down[2] = [235, 230];
    await touch(beside, 'touchmove', [2], down);
    expect(seenAt(board(0)).x).toBeCloseTo(x + 10);
    expect(seenAt(board(0)).y).toBeCloseTo(y);
    await touch(beside, 'touchend', [2], down);
    await writeAndSend();
    expect(sent[0]!.decor.stickers![0]).toMatchObject({ size: STICKER_SIZE * 1.5, turn: -6 });
  });

  it('leaves a sticker where it is when it is only touched, and takes no second one while one is held', async () => {
    const host = pageHost();
    const sent = compose({ host });
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    await slap('Gift');
    const was = [seenAt(board(0)), seenAt(board(1))];
    await drag(screen.getByTestId('c-sticker-0'), [[100, 100]]);
    expect(host.lock).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('c-sticker-0-handle')).toBeTruthy();
    expect(seenAt(board(0))).toEqual(was[0]);
    // The handle only touched changes nothing either.
    await drag(screen.getByTestId('c-sticker-0-handle'), [[100, 100]]);
    expect(host.lock).toHaveBeenLastCalledWith(false);
    const down: Record<number, [number, number]> = { 1: [100, 200] };
    await touch(screen.getByTestId('c-sticker-0'), 'touchstart', [1], down);
    down[2] = [200, 200];
    await touch(screen.getByTestId('c-sticker-1'), 'touchstart', [2], down);
    expect(screen.queryByTestId('c-sticker-1-remove')).toBeNull();
    await touch(screen.getByTestId('c-sticker-0'), 'touchend', [1, 2], down);
    expect(seenAt(board(1))).toEqual(was[1]);
    await writeAndSend();
    expect(sent[0]!.decor.stickers![1]).toMatchObject({ kind: 'gift', size: STICKER_SIZE });
  });

  it('names each sticker to a screen reader, and moves, sizes, turns and removes it by actions', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    const el = () => screen.getByRole('img', { name: 'Hevalo the deer' });
    expect(readerActions(el()).map((a) => a.label)).toEqual([
      'Hevalo the deer',
      'Move up',
      'Move down',
      'Move left',
      'Move right',
      'Bigger',
      'Smaller',
      'Turn left',
      'Turn right',
      'Remove sticker',
    ]);
    readerAction(el(), 'up');
    readerAction(el(), 'right');
    readerAction(el(), 'bigger');
    readerAction(el(), 'turnRight');
    expect(stickerCount()).toBe(1);
    // As big and as turned as it goes, it offers no more of either.
    for (let i = 0; i < 8; i++) {
      readerAction(el(), 'bigger');
      readerAction(el(), 'turnRight');
    }
    const offered = readerActions(el()).map((a) => a.name);
    expect(offered).not.toContain('bigger');
    expect(offered).not.toContain('turnRight');
    expect(offered).toContain('smaller');
    await writeAndSend();
    expect(sent[0]!.decor.stickers).toEqual([{ kind: 'hevalo', x: MIDDLE.x + 60, y: MIDDLE.y - 60, size: STICKER_SIZES[1], turn: STICKER_TURN_MAX }]);
  });

  it('takes a sticker off by its button or a screen reader’s remove', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Hevalo the deer');
    await slap('Gift');
    await slap('Open book');
    fireEvent.click(screen.getByTestId('c-sticker-2-remove'));
    readerAction(screen.getByRole('img', { name: 'Hevalo the deer' }), 'remove');
    expect(stickerCount()).toBe(1);
    await writeAndSend();
    expect(sent[0]!.decor.stickers!.map((s) => s.kind)).toEqual(['gift']);
  });

  it('holds no more stickers than a letter carries, says so, and takes another once one is off', async () => {
    const sent = compose();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    for (let i = 0; i < STICKERS_MAX; i++) await slap(i % 2 ? 'Gift' : 'Trophy');
    const tile = screen.getByRole('button', { name: 'Trophy' });
    expect(tile.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('c-stickers-hint').textContent).toBe(`A letter can hold ${STICKERS_MAX} stickers. Remove one to add another.`);
    fireEvent.click(tile);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stickerCount()).toBe(STICKERS_MAX);
    readerAction(screen.getAllByRole('img', { name: 'Trophy' })[0]!, 'remove');
    expect(screen.getByRole('button', { name: 'Trophy' }).getAttribute('aria-disabled')).not.toBe('true');
    await writeAndSend();
    expect(sent[0]!.decor.stickers).toHaveLength(STICKERS_MAX - 1);
  });

  it('leaves the stickers seen but untouched and unread under another tool, and goes on a first letter too', async () => {
    const sent: ComposedLetter[] = [];
    renderWithProviders(<LetterComposer label="Your letter" busy={false} onSend={(l) => sent.push(l)} canDraw={false} paper={DEFAULT_PAPER} testID="c" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await slap('Pigeon with a letter');
    fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
    expect(screen.queryByTestId('c-sticker-0-remove')).toBeNull();
    expect(unread(screen.getByTestId('c-sticker'))).toBe(true);
    expect(screen.getByTestId('c-sticker-0').querySelector('svg[data-xml="drawn"]')).toBeTruthy();
    await writeAndSend();
    expect(sent[0]!.decor.stickers!.map((s) => s.kind)).toEqual(['pigeon']);
  });

  it('says a letter refused for too many stickers in the stickers’ own number', () => {
    expect(letterErrorText({ code: decorErrorCode('too-many-stickers'), message: 'no', status: 422 } as never, english)).toBe(
      `A letter can hold ${STICKERS_MAX} stickers. Remove one to add another.`,
    );
  });
});

const letter = (decor: LetterDecor): LetterItem => ({
  id: 'l2',
  mine: false,
  body: 'Silav Rojda!',
  removed: false,
  sentAt: '2026-11-13T10:00:00.000Z',
  readAt: null,
  decor,
});

describe('stickers as they are read', () => {
  it('sits on a letter where its writer stuck it, over the notes, and is not read out', () => {
    const decor: LetterDecor = {
      paper: DEFAULT_PAPER,
      strokes: [],
      notes: [{ text: 'Bihar xweş e', x: 400, y: 300, size: 'm', color: 'sea', turn: 0 }],
      stickers: [sticker({ kind: 'rose', x: 500, y: 700, size: 200, turn: 10 }), sticker({ kind: 'moon', y: PAPER_H + 300 })],
    };
    renderWithProviders(<LetterSheet letter={letter(decor)} from="Baran" />);
    const layer = screen.getByTestId('letter-l2-stickers');
    expect(unread(layer)).toBe(true);
    const drawn = layer.querySelectorAll('svg[data-xml="drawn"]');
    expect(drawn).toHaveLength(2);
    // 200 units wide at 0.34 points a unit, centred 500 across and 700 down, and turned as it was stuck.
    const box = drawn[0]!.parentElement as HTMLElement;
    expect(parseFloat(box.style.width)).toBeCloseTo(68);
    expect(parseFloat(box.style.left)).toBeCloseTo(500 * SCALE - 34);
    expect(parseFloat(box.style.top)).toBeCloseTo(700 * SCALE - 34);
    expect(box.style.transform).toContain('rotate(10deg)');
    // The screen reader hears the letter, its paper and its note, and nothing of the stickers.
    expect(screen.getByLabelText(/^Letter from Baran, .+\. Paper: Cream, Lined\. There’s a note on it\.$/)).toBeTruthy();
    const sheet = screen.getByTestId('letter-l2');
    // A sticker down the second page brings the second page with it, and they lie over the notes.
    expect(parseFloat(sheet.style.height)).toBeCloseTo(2 * PAPER_H * SCALE);
    expect(sheet.lastElementChild).toBe(layer);
  });

  it('sits on a post’s paper, and stickers on its pictures alone put no paper under its words', () => {
    const onPaper: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [sticker({ kind: 'tea' })] };
    expect(decorated(onPaper)).toBe(true);
    expect(decorated({ ...onPaper, stickers: [{ ...sticker(), on: 0 }] })).toBe(false);
    renderWithProviders(<PostOnPaper body="Çay?" decor={{ ...onPaper, stickers: [...onPaper.stickers!, { ...sticker({ kind: 'moon' }), on: 0 }] }} card testID="post-paper" />);
    const layer = screen.getByTestId('post-paper-stickers');
    expect(layer.querySelectorAll('svg[data-xml="drawn"]')).toHaveLength(1);
    expect(unread(layer)).toBe(true);
  });
});
