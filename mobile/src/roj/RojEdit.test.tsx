// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { ROJ_INKS, ROJ_PAGE_MAX, ROJ_STICKERS_MAX, type RojCorner, type RojGround, type RojPage } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { spotOf, traded, type Thing } from './make';
import { RojEdit } from './RojEdit';
import { SMALL, smallAt } from './stage';

patchReactNativeWeb({ reduceMotion: true });
/** One point on the screen to two units of the frame, from the screen's own corner. */
const STAGE = { left: 0, top: 0, width: 500, height: 889, scale: 0.5, below: 120 };
const PHOTO = (name: string) => ({ uri: `file:///${name}.jpg`, contentType: 'image/jpeg' as const, width: 1080, height: 1920 });

/** The page round the editor, holding what it changes; `now` is how things stand. */
const now: { things: readonly Thing[]; corner: RojCorner; ground: RojGround | null; page: RojPage | null; swapped: boolean } = { things: [], corner: 'top-left', ground: null, page: null, swapped: false };
function Page({ words, two, onSaid, onWriting }: { words: boolean; two: boolean; onSaid: (text: string) => void; onWriting: (writing: boolean) => void }): React.JSX.Element {
  const [things, setThings] = useState<readonly Thing[]>([]);
  const [corner, setCorner] = useState<RojCorner>('top-left');
  const [ground, setGround] = useState<RojGround | null>(words ? 'meadow' : null);
  const [page, setPage] = useState<RojPage | null>(null);
  const [swapped, setSwapped] = useState(false);
  Object.assign(now, { things, corner, ground, page, swapped });
  return (
    <RojEdit
      stage={STAGE}
      picture={words ? null : PHOTO('view')}
      face={two ? PHOTO('face') : null}
      swapped={swapped}
      page={page}
      onPage={setPage}
      onSwap={() => (page ? setPage(traded(page)) : setSwapped(!swapped))}
      corner={corner}
      onCorner={setCorner}
      onPicture={() => undefined}
      ground={ground}
      card={null}
      owner="Azad"
      onGroundChange={setGround}
      things={things}
      onThings={setThings}
      writeFirst={words}
      onWriting={onWriting}
      onSaid={onSaid}
      onClose={() => undefined}
    />
  );
}
function open({ words = false, two = false } = {}) {
  const said = vi.fn();
  const writing = vi.fn();
  renderWithProviders(<Page words={words} two={two} onSaid={said} onWriting={writing} />);
  return { said, writing };
}
const field = () => screen.getByTestId<HTMLTextAreaElement>('roj-writing-field');
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const done = () => fireEvent.click(screen.getByTestId('roj-writing-done'));
const only = (kind: Thing['kind']) => now.things.filter((thing) => thing.kind === kind);
const thing = (key: number) => screen.getByTestId(`roj-thing-${key}`);

const pause = (ms = 3) => new Promise((go) => setTimeout(go, ms));
type Finger = readonly [number, number];
/** Fingers put down on a thing, moved and lifted, as the screen reports them. */
function touch(target: Element, kind: 'touchstart' | 'touchmove' | 'touchend', fingers: readonly Finger[], lifted: readonly Finger[] = []): void {
  const of = ([x, y]: Finger, id: number) => ({ identifier: id, clientX: x, clientY: y, pageX: x, pageY: y, target, force: 1 });
  const event = new Event(kind, { bubbles: true, cancelable: true });
  Object.assign(event, { touches: fingers.map(of), targetTouches: fingers.map(of), changedTouches: (kind === 'touchend' ? lifted : fingers).map(of) });
  fireEvent(target, event);
}
async function drag(target: Element, from: Finger, to: Finger, before?: () => void): Promise<void> {
  touch(target, 'touchstart', [from]);
  for (const part of [0.3, 0.6, 1]) {
    await pause();
    touch(target, 'touchmove', [[from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]]);
  }
  before?.();
  await pause();
  touch(target, 'touchend', [], [to]);
}
const middle = (key: number): Finger => {
  const at = spotOf(now.things.find((t) => t.key === key)!);
  return [at.x * STAGE.scale, at.y * STAGE.scale];
};
/** Where a thing is seen now, in the frame's units, which is not told to the app until it is let go. */
function seen(key: number): { x: number; y: number; turn: number; scale: number } {
  const moved = thing(key).parentElement!.parentElement!.parentElement!.style.transform;
  const [x, y, turn, scale] = /translateX\((.+?)px\) translateY\((.+?)px\) rotate\((.+?)deg\) scale\((.+?)\)/.exec(moved)!.slice(1).map(Number) as [number, number, number, number];
  return { x: x / STAGE.scale, y: y / STAGE.scale, turn, scale };
}
/** The view round all the things, where a second finger lands beside the one held. */
const beside = (): Element => thing(now.things[0]!.key).parentElement!.parentElement!.parentElement!.parentElement!;
function addSticker(): Thing {
  fireEvent.click(screen.getByTestId('roj-tool-sticker'));
  fireEvent.click(within(screen.getByTestId('roj-sticker-tray')).getAllByRole('button')[0]!);
  return only('sticker').at(-1)!;
}
afterEach(cleanup);

describe('writing on a day', () => {
  it('puts the words on the picture in the colour, face and paper chosen', () => {
    const { writing } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Write something' }));
    expect(writing).toHaveBeenLastCalledWith(true);
    type('  Roj baş  ');
    fireEvent.click(screen.getByTestId('roj-ink-rose'));
    fireEvent.click(screen.getByRole('switch', { name: 'Paper behind the words' }));
    done();
    expect(writing).toHaveBeenLastCalledWith(false);
    expect(only('text')).toMatchObject([{ at: { text: 'Roj baş', ink: 'rose', plate: true } }]);
  });

  it('has every colour in sight, with nothing to scroll to', () => {
    open({ words: true });
    const colours = within(screen.getByRole('radiogroup', { name: 'Colour' })).getAllByRole('radio');
    expect(colours).toHaveLength(ROJ_INKS.length);
    expect(colours.every((c) => c.getAttribute('aria-label'))).toBe(true);
    expect(colours.filter((c) => c.getAttribute('aria-checked') === 'true')).toHaveLength(1);
  });

  it('opens words again at a tap, and takes them off when they are emptied', async () => {
    open();
    fireEvent.click(screen.getByTestId('roj-tool-text'));
    type('Silav');
    done();
    const [{ key }] = only('text') as [Thing];
    touch(thing(key), 'touchstart', [middle(key)]);
    touch(thing(key), 'touchend', [], [middle(key)]);
    expect(field().value).toBe('Silav');
    // The writer shows them, so the picture does not show them twice.
    expect(screen.queryByTestId(`roj-thing-${key}`)).toBeNull();
    type('   ');
    done();
    expect(now.things).toEqual([]);
  });

  it('turns words that a new ground would swallow to the colour that reads on it', () => {
    open({ words: true });
    type('Silav');
    done();
    expect(only('text')).toMatchObject([{ at: { ink: 'white' } }]);
    fireEvent.click(screen.getByTestId('roj-ground-clay'));
    expect(now.ground).toBe('clay');
    expect(only('text')).toMatchObject([{ at: { ink: 'black' } }]);
  });
});

/** The day's word is the first thing among the stickers. */
const takeWord = (): void => {
  fireEvent.click(screen.getByTestId('roj-tool-sticker'));
  fireEvent.click(screen.getByTestId('roj-tool-word'));
};

describe('what lies on a day', () => {
  it('lays the day’s word on at a tap and takes it off at the next', () => {
    open();
    takeWord();
    expect(only('word')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('roj-tool-sticker'));
    const word = screen.getByRole('switch', { name: /^Word of the day: / });
    expect(word.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(word);
    expect(now.things).toEqual([]);
  });

  it('says when no more stickers fit, rather than opening the tray', () => {
    const { said } = open();
    takeWord();
    for (let i = 0; i < ROJ_STICKERS_MAX; i += 1) {
      fireEvent.click(screen.getByTestId('roj-tool-sticker'));
      fireEvent.click(within(screen.getByTestId('roj-sticker-tray')).getAllByRole('button')[0]!);
    }
    expect(only('sticker')).toHaveLength(ROJ_STICKERS_MAX);
    fireEvent.click(screen.getByTestId('roj-tool-sticker'));
    expect(said).toHaveBeenCalledWith('No more fits.');
  });

  it('moves with the finger, and the tools stand aside while it is held', async () => {
    open();
    takeWord();
    const [word] = only('word') as [Thing];
    const from = middle(word.key);
    const before = spotOf(word);
    await drag(thing(word.key), from, [from[0] - 60, from[1] - 100], () => {
      expect(screen.queryByTestId('roj-edit-close')).toBeNull();
      expect(screen.getByTestId('roj-bin')).toBeTruthy();
    });
    const after = spotOf(now.things[0]!);
    expect(after.x).toBeCloseTo(before.x - 120, 0);
    expect(after.y).toBeCloseTo(before.y - 200, 0);
    expect(screen.getByTestId('roj-edit-close')).toBeTruthy();
    expect(screen.queryByTestId('roj-bin')).toBeNull();
  });

  it('goes when it is let go over the bin', async () => {
    open();
    takeWord();
    const [{ key }] = only('word') as [Thing];
    await drag(thing(key), middle(key), [STAGE.width / 2, STAGE.height - 40], () => expect(screen.getByText('Let go to remove')).toBeTruthy());
    expect(now.things).toEqual([]);
  });

  it('grows and turns between two fingers', async () => {
    open();
    fireEvent.click(screen.getByTestId('roj-tool-sticker'));
    fireEvent.click(within(screen.getByTestId('roj-sticker-tray')).getAllByRole('button')[0]!);
    const [sticker] = only('sticker') as [Thing];
    const el = thing(sticker.key);
    const [x, y] = middle(sticker.key);
    touch(el, 'touchstart', [[x - 40, y], [x + 40, y]]);
    await pause();
    touch(el, 'touchmove', [[x - 40, y], [x + 40, y]]);
    await pause();
    touch(el, 'touchmove', [[x, y - 60], [x, y + 60]]);
    await pause();
    touch(el, 'touchend', [], [[x, y - 60], [x, y + 60]]);
    const after = spotOf(now.things[0]!);
    expect(after.size).toBeCloseTo(spotOf(sticker).size * 1.5, 0);
    expect(after.turn).toBe(90);
  });

  it('is seen under the finger all the way, and the app hears of it once it is let go', async () => {
    open();
    const { key } = addSticker();
    const [x, y] = middle(key);
    const before = spotOf(now.things[0]!);
    touch(thing(key), 'touchstart', [[x + 9, y - 4]]);
    await pause();
    touch(thing(key), 'touchmove', [[x + 49, y + 16]]);
    expect(seen(key)).toMatchObject({ x: before.x + 80, y: before.y + 40 });
    expect(spotOf(now.things[0]!)).toEqual(before);
    touch(thing(key), 'touchend', [], [[x + 49, y + 16]]);
    expect(spotOf(now.things[0]!)).toEqual({ ...before, x: before.x + 80, y: before.y + 40 });
    expect(seen(key)).toMatchObject({ x: before.x + 80, y: before.y + 40, scale: 1 });
  });

  it('stays where it is put, however fast the finger left it', async () => {
    open();
    const { key } = addSticker();
    const before = spotOf(now.things[0]!);
    const [x, y] = middle(key);
    touch(thing(key), 'touchstart', [[x, y]]);
    for (const by of [20, 45, 80]) {
      await pause();
      touch(thing(key), 'touchmove', [[x, y - by]]);
    }
    touch(thing(key), 'touchend', [], [[x, y - 80]]);
    expect(spotOf(now.things[0]!)).toEqual({ ...before, y: before.y - 160 });
  });

  it('gives past the edge of the picture, and comes back inside when it is let go', async () => {
    open();
    const { key } = addSticker();
    const [x, y] = middle(key);
    touch(thing(key), 'touchstart', [[x, y]]);
    await pause();
    touch(thing(key), 'touchmove', [[-60, y]]);
    // The finger is 160 units past where its middle may be, and it has come after it, but not as far.
    expect(seen(key).x).toBeLessThan(0);
    expect(seen(key).x).toBeGreaterThan(-120);
    touch(thing(key), 'touchend', [], [[-60, y]]);
    expect(seen(key).x).toBe(40);
    expect(spotOf(now.things[0]!).x).toBe(40);
  });

  it('is enlarged by a second finger beside it, and the point between the two stays between them', async () => {
    open();
    const { key } = addSticker();
    const from = spotOf(now.things[0]!);
    const [x, y] = middle(key);
    const el = thing(key);
    touch(el, 'touchstart', [[x, y]]);
    await pause();
    touch(el, 'touchmove', [[x + 20, y]]);
    // Beside a small sticker, where only the board is.
    expect(getComputedStyle(beside()).pointerEvents).toBe('auto');
    touch(beside(), 'touchstart', [[x + 20, y], [x + 120, y]]);
    expect(seen(key).x).toBeCloseTo(from.x + 40);
    await pause();
    // Twice as far apart and thirty points lower: what was between them, fifty points from its middle, is still there.
    touch(el, 'touchmove', [[x - 30, y + 30], [x + 170, y + 30]]);
    expect(seen(key).scale).toBeCloseTo(2);
    expect(seen(key).x).toBeCloseTo(from.x + 2 * (70 - 100));
    expect(seen(key).y).toBeCloseTo(from.y + 60);
    // One lifts, and the other goes on with it from there.
    touch(beside(), 'touchend', [[x - 30, y + 30]], [[x + 170, y + 30]]);
    await pause();
    touch(el, 'touchmove', [[x - 20, y + 30]]);
    touch(el, 'touchend', [], [[x - 20, y + 30]]);
    const after = spotOf(now.things[0]!);
    expect(after.size).toBeCloseTo(from.size * 2);
    expect(after.x).toBeCloseTo(from.x - 60 + 20);
    expect(seen(key).scale).toBeCloseTo(2);
  });

  it('ticks once as it is turned straight, and is no tap when it is held', async () => {
    const felt: string[] = [];
    resetHaptics();
    const stop = onHaptic((event) => felt.push(event));
    open();
    fireEvent.click(screen.getByTestId('roj-tool-text'));
    type('Silav');
    done();
    const [{ key }] = only('text') as [Thing];
    const [x, y] = middle(key);
    const round = (degrees: number): Finger[] => [1, -1].map((side) => [x + side * 50 * Math.cos((degrees * Math.PI) / 180), y + side * 50 * Math.sin((degrees * Math.PI) / 180)] as const);
    touch(thing(key), 'touchstart', round(0));
    felt.length = 0;
    for (const degrees of [30, 60, 87, 92, 94]) {
      await pause(20);
      touch(thing(key), 'touchmove', round(degrees));
    }
    expect(seen(key).turn).toBe(90);
    touch(thing(key), 'touchend', [], round(94));
    expect(felt.filter((event) => event === 'select')).toHaveLength(1);
    expect(spotOf(now.things[0]!).turn).toBe(90);
    stop();

    touch(thing(key), 'touchstart', [[x, y]]);
    await act(() => pause(400) as Promise<void>);
    touch(thing(key), 'touchend', [], [[x, y]]);
    expect(screen.queryByTestId('roj-writing-field')).toBeNull();
    expect(screen.queryByTestId('roj-bin')).toBeNull();
  });

  // The word card is the lesson on the picture, so the small picture never hides it.
  it('and the small picture of two make way for each other', async () => {
    open({ two: true });
    takeWord();
    const [{ key }] = only('word') as [Thing];
    const small = smallAt('top-left');
    await drag(thing(key), middle(key), [(small.x + SMALL.width / 2) * STAGE.scale, (small.y + SMALL.height / 2) * STAGE.scale]);
    expect(now.corner).not.toBe('top-left');
  });
});

describe('a photo with words as its other side', () => {
  const pageField = () => screen.getByTestId<HTMLTextAreaElement>('roj-page-field');
  const write = (text: string): void => {
    fireEvent.change(pageField(), { target: { value: text } });
    fireEvent.click(screen.getByTestId('roj-page-done'));
  };
  const tool = () => screen.getByRole('button', { name: 'A page of words' });
  const small = () => screen.getByTestId('roj-swap');

  it('is written on its own ground, and lands small in the corner with one light tap', () => {
    const { writing } = open();
    expect(screen.queryByTestId('roj-swap')).toBeNull();
    const felt: string[] = [];
    resetHaptics();
    const stop = onHaptic((event) => felt.push(event));
    fireEvent.click(tool());
    expect(writing).toHaveBeenLastCalledWith(true);
    expect(pageField().maxLength).toBe(ROJ_PAGE_MAX);
    expect(document.activeElement).toBe(pageField());
    fireEvent.click(screen.getByTestId('roj-ground-tea'));
    fireEvent.click(screen.getByTestId('roj-page-fonts-book'));
    felt.length = 0;
    write('  Roj baş,\n\n\n\nhevalno!  ');
    expect(writing).toHaveBeenLastCalledWith(false);
    expect(now.page).toEqual({ text: 'Roj baş,\n\nhevalno!', ground: 'tea', font: 'book' });
    expect(small().getAttribute('aria-label')).toBe('Swap the photo and the words');
    expect(felt).toEqual(['tap']);
    stop();
  });

  it('trades at a tap: then the page is a button that opens it again, its ground is at the foot, and the photo’s tools are away', () => {
    open();
    fireEvent.click(screen.getByTestId('roj-tool-sticker'));
    fireEvent.click(within(screen.getByTestId('roj-sticker-tray')).getAllByRole('button')[0]!);
    fireEvent.click(tool());
    write('Roj baş');
    expect(screen.queryByTestId('roj-page')).toBeNull();
    expect(screen.queryByTestId('roj-ground-tea')).toBeNull();
    fireEvent.click(small());
    expect(now.page).toMatchObject({ first: true });
    expect(screen.queryByTestId('roj-tool-text')).toBeNull();
    expect(getComputedStyle(screen.getByTestId('roj-over')).pointerEvents).toBe('none');
    fireEvent.click(screen.getByTestId('roj-ground-clay'));
    expect(now.page).toMatchObject({ ground: 'clay', first: true });
    fireEvent.click(screen.getByRole('button', { name: 'Words: Roj baş' }));
    expect(pageField().value).toBe('Roj baş');
    write('Silav');
    expect(now.page).toMatchObject({ text: 'Silav', ground: 'clay', first: true });
    fireEvent.click(small());
    expect(now.page).not.toHaveProperty('first');
    expect(screen.getByTestId('roj-tool-text')).toBeTruthy();
    expect(only('sticker')).toHaveLength(1);
  });

  it('is opened again by the same tool, and is gone once it is emptied', () => {
    open();
    fireEvent.click(tool());
    write('Roj baş');
    fireEvent.click(tool());
    expect(pageField().value).toBe('Roj baş');
    write('  ');
    expect(now.page).toBeNull();
    expect(screen.queryByTestId('roj-swap')).toBeNull();
    // Opened and left empty, it was never there.
    fireEvent.click(tool());
    fireEvent.click(screen.getByTestId('roj-page-away'));
    expect(now.page).toBeNull();
  });

  it('takes the place of the smaller of two pictures, which comes back when it goes', () => {
    open({ two: true });
    const pictures = () => [...document.querySelectorAll('img')].map((img) => img.src).filter((src) => src.startsWith('file:'));
    expect(pictures().some((src) => src.includes('face'))).toBe(true);
    fireEvent.click(tool());
    write('Roj baş');
    expect(pictures().every((src) => src.includes('view'))).toBe(true);
    fireEvent.click(tool());
    write('');
    expect(small().getAttribute('aria-label')).toBe('Swap the two photos');
    expect(pictures().some((src) => src.includes('face'))).toBe(true);
    // With the face large, that is the photo that stays.
    fireEvent.click(small());
    fireEvent.click(tool());
    write('Roj baş');
    expect(pictures().every((src) => src.includes('face'))).toBe(true);
  });

  it('lands clear of the day’s word', () => {
    open();
    takeWord();
    const [{ key }] = only('word') as [Thing];
    const before = spotOf(now.things[0]!);
    fireEvent.click(tool());
    write('Roj baş');
    const word = spotOf(now.things.find((t) => t.key === key)!);
    const at = smallAt(now.corner);
    expect(word).toEqual(before);
    expect(word.y > at.y + SMALL.height || word.x > at.x + SMALL.width).toBe(true);
  });

  it('is only for a photo: words alone and their ground have no such tool', () => {
    open({ words: true });
    type('Silav');
    done();
    expect(screen.queryByTestId('roj-tool-page')).toBeNull();
  });
});
