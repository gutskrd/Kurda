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
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { ROJ_INKS, ROJ_STICKERS_MAX, type RojCorner, type RojGround } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { spotOf, type Thing } from './make';
import { RojEdit } from './RojEdit';
import { SMALL, smallAt } from './stage';

patchReactNativeWeb({ reduceMotion: true });
/** One point on the screen to two units of the frame, from the screen's own corner. */
const STAGE = { left: 0, top: 0, width: 500, height: 889, scale: 0.5, below: 120 };
const PHOTO = (name: string) => ({ uri: `file:///${name}.jpg`, contentType: 'image/jpeg' as const, width: 1080, height: 1920 });

/** The page round the editor, holding what it changes; `now` is how things stand. */
const now: { things: readonly Thing[]; corner: RojCorner; ground: RojGround | null } = { things: [], corner: 'top-left', ground: null };
function Page({ words, two, onSaid, onWriting }: { words: boolean; two: boolean; onSaid: (text: string) => void; onWriting: (writing: boolean) => void }): React.JSX.Element {
  const [things, setThings] = useState<readonly Thing[]>([]);
  const [corner, setCorner] = useState<RojCorner>('top-left');
  const [ground, setGround] = useState<RojGround | null>(words ? 'meadow' : null);
  Object.assign(now, { things, corner, ground });
  return (
    <RojEdit
      stage={STAGE}
      picture={words ? null : PHOTO('view')}
      face={two ? PHOTO('face') : null}
      swapped={false}
      onSwap={() => undefined}
      corner={corner}
      onCorner={setCorner}
      onPicture={() => undefined}
      ground={ground}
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

describe('what lies on a day', () => {
  it('lays the day’s word on at a tap and takes it off at the next', () => {
    open();
    const word = screen.getByTestId('roj-tool-word');
    fireEvent.click(word);
    expect(only('word')).toHaveLength(1);
    expect(word.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(word);
    expect(now.things).toEqual([]);
  });

  it('says when no more stickers fit, rather than opening the tray', () => {
    const { said } = open();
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
    fireEvent.click(screen.getByTestId('roj-tool-word'));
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
    fireEvent.click(screen.getByTestId('roj-tool-word'));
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

  // The word card is the lesson on the picture, so the small picture never hides it.
  it('and the small picture of two make way for each other', async () => {
    open({ two: true });
    fireEvent.click(screen.getByTestId('roj-tool-word'));
    const [{ key }] = only('word') as [Thing];
    const small = smallAt('top-left');
    await drag(thing(key), middle(key), [(small.x + SMALL.width / 2) * STAGE.scale, (small.y + SMALL.height / 2) * STAGE.scale]);
    expect(now.corner).not.toBe('top-left');
  });
});
