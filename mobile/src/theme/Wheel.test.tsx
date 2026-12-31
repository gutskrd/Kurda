// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', async () => ({ ...(await import('react-native-web')), findNodeHandle: () => null }));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../feedback/haptics', () => ({ haptic: vi.fn() }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { BackHandler, Platform, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { haptic } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { drag, screenSize, type At } from '../testing/finger';
import { BehindWheel, Wheel, WheelHost, wheelUp, type WheelItem } from './Wheel';
import { HELD_MS, finger, listMoves, useWheelHold } from './wheelFinger';
import { PAST, RING, petalAngle, wheelRadius, type Spot } from './wheelShape';
import { PRESS_DELAY_MS } from './Pressable';

patchReactNativeWeb({ reduceMotion: true });

/** Where the finger lands: far enough from every edge for the wheel to open right there. */
const HERE: At = [195, 420];
const RADIUS = wheelRadius({ width: 390, height: 844 }, 52);
/** From the middle to the middle of a petal's outer part. */
const to = (i: number, count: number): At => {
  const angle = petalAngle(i, count);
  const out = ((RING.foot + RING.outer) / 2) * RADIUS;
  return [Math.round(out * Math.sin(angle)), Math.round(-out * Math.cos(angle))];
};
const sleep = (ms: number): Promise<void> => act(() => new Promise<void>((go) => setTimeout(go, ms)));

const did = vi.fn();
const near = vi.fn();
const closed = vi.fn();
const plain = (key: string, more: Partial<WheelItem> = {}): WheelItem => ({ key, label: key, says: `${key} it`, icon: 'more', onPress: (from) => did(key, from), ...more });
const FACES = ['joy', 'love', 'wow'].map((key) => plain(key, { checked: key === 'love' }));
const ITEMS = [plain('react', { ring: FACES, onNear: near }), plain('comment'), plain('save'), plain('soon', { waiting: true }), plain('more')];

function Held({ items }: { items: readonly WheelItem[] }): React.JSX.Element {
  const [at, setAt] = useState<Spot | null>(null);
  const hold = useWheelHold(setAt);
  return (
    <>
      <BehindWheel covered={false} testID="behind">
        <GestureDetector gesture={hold}>
          <View testID="post">
            <Text>A post</Text>
          </View>
        </GestureDetector>
        {at ? <Wheel at={at} items={items} label="This post" onClose={() => (closed(), setAt(null))} /> : null}
      </BehindWheel>
      <WheelHost />
    </>
  );
}

/** Holds the post, slides by `by` and lifts, or stays when `lift` is false. */
async function hold(by: At, lift = true): Promise<() => void> {
  const post = screen.getByTestId('post');
  const up = await drag(post, by, { from: HERE, hold: HELD_MS + 30, lift: false });
  // A browser sends a click after it, which the gesture keeps from the post.
  const lifted = (): void => (up(), void fireEvent.click(post));
  if (lift) act(lifted);
  return lifted;
}
/** A finger once more on the wheel itself. */
const tapAt = async (x: number, y: number): Promise<void> => {
  const wheel = screen.getByTestId('wheel');
  fireEvent.mouseDown(wheel, { clientX: x, clientY: y });
  await sleep(5);
  fireEvent.mouseUp(wheel, { clientX: x, clientY: y });
};
const petals = (): string[] => within(screen.getByTestId('wheel')).getAllByRole('button').map((one) => one.getAttribute('aria-label') ?? '');
const press = (key: string): void => void fireEvent.click(screen.getByTestId(`wheel-${key}`));

let normal: () => void;
beforeEach(async () => {
  vi.clearAllMocks();
  normal = screenSize(390, 844);
  renderWithProviders(<Held items={ITEMS} />);
  await screen.findByText('A post');
});
afterEach(() => {
  cleanup();
  normal();
});

describe('the round menu', () => {
  it('opens under a finger that holds still, as a menu of named buttons in the ring’s order', async () => {
    await hold([0, 0]);
    const wheel = screen.getByRole('menu', { name: 'This post' });
    expect(wheel.getAttribute('aria-modal')).toBe('true');
    expect(petals()).toEqual(['react it', 'comment it', 'save it', 'soon it', 'more it', 'Close']);
    // What lies under it is not read out meanwhile.
    expect(screen.getByTestId('behind').getAttribute('aria-hidden')).toBe('true');
  });

  it('stays away from a finger that rests a while and then scrolls, that creeps, or that catches a moving list', async () => {
    const post = screen.getByTestId('post');
    // Reading with a thumb on the page, then on to the next one.
    await drag(post, [0, -140], { from: HERE, hold: HELD_MS - 120 });
    expect(wheelUp()).toBe(false);
    // The slowest of scrolls, which has hardly begun when a hold would be over.
    await drag(post, [0, -9], { from: HERE, hold: HELD_MS / 2, steps: 10, pace: HELD_MS / 20 });
    expect(wheelUp()).toBe(false);
    // Down on a list that was still moving, and left there.
    listMoves();
    const up = await drag(post, [0, 0], { from: HERE, hold: HELD_MS + 60, steps: 1, lift: false });
    expect(wheelUp()).toBe(false);
    up();
  });

  it('opens for a finger that is not quite still, as nobody’s is', async () => {
    const up = await drag(screen.getByTestId('post'), [2, 3], { from: HERE, steps: 12, pace: HELD_MS / 10, lift: false });
    await waitFor(() => expect(wheelUp()).toBe(true));
    up();
  });

  it('does not open for a finger that moves first', async () => {
    await drag(screen.getByTestId('post'), [0, 60], { from: HERE });
    await sleep(HELD_MS + 30);
    expect(screen.queryByTestId('wheel')).toBeNull();
  });

  it('chooses the petal the finger slid onto when it lifts, and tells where that was', async () => {
    const lift = await hold(to(2, 5), false);
    expect(screen.getByTestId('wheel-name').textContent).toBe('save it');
    expect(did).not.toHaveBeenCalled();
    act(lift);
    expect(did).toHaveBeenCalledTimes(1);
    const [key, from] = did.mock.calls[0] as [string, Spot];
    expect(key).toBe('save');
    expect(Math.hypot(from.x - HERE[0] - to(2, 5)[0], from.y - HERE[1] - to(2, 5)[1])).toBeLessThan(3);
    expect(closed).toHaveBeenCalledTimes(1);
    // A tap the lifting finger is still told of is not one on the post.
    expect(wheelUp()).toBe(true);
    await waitFor(() => expect(screen.queryByTestId('wheel')).toBeNull());
  });

  it('does what waits past the rim at once, as a finger goes straight on over the first petal', async () => {
    cleanup();
    const past = vi.fn();
    const items = [plain('react', { ring: FACES, past: { picture: () => <Text>hearts</Text>, onPress: past } }), ...ITEMS.slice(1)];
    renderWithProviders(<Held items={items} />);
    await screen.findByText('A post');
    // As far as the petal itself it waits, and is no button of its own: a screen reader's way is the petal.
    let lift = await hold(to(0, 5), false);
    expect(screen.getByText('hearts').closest('[role]')).toBe(screen.getByRole('menu'));
    expect(past).not.toHaveBeenCalled();
    act(lift);
    expect(past).not.toHaveBeenCalled();
    await sleep(420);
    press('middle');
    press('middle');
    await waitFor(() => expect(screen.queryByTestId('wheel')).toBeNull());
    // Past any other petal there is nothing.
    lift = await hold([RADIUS + 12, 60], false);
    expect(past).not.toHaveBeenCalled();
    act(lift);
    await waitFor(() => expect(screen.queryByTestId('wheel')).toBeNull());
    did.mockClear();
    lift = await hold([4, -RADIUS - 12], false);
    await waitFor(() => expect(past).toHaveBeenCalledTimes(1));
    expect(past.mock.calls[0]![0]).toEqual({ x: HERE[0], y: HERE[1] - RADIUS - PAST.out });
    await waitFor(() => expect(screen.queryByTestId('wheel')).toBeNull());
    // The finger, still down, chooses nothing as it lifts, and its tap is not one on the post.
    act(lift);
    expect(did).not.toHaveBeenCalled();
    expect(wheelUp()).toBe(true);
  });

  it('does it just the same for a finger that stopped on the petal until its ring opened', async () => {
    cleanup();
    const past = { picture: () => null, onPress: vi.fn() };
    renderWithProviders(<Held items={[plain('react', { ring: FACES.map((face, i) => (i === 0 ? { ...face, past: { onPress: past.onPress } } : face)), past }), ...ITEMS.slice(1)]} />);
    await screen.findByText('A post');
    const lift = await hold(to(0, 5), false);
    await screen.findByTestId('wheel-joy', undefined, { timeout: 1500 });
    // There the name of the first one stands in the picture's place.
    expect(screen.queryByTestId('wheel-past')).toBeNull();
    expect(screen.getByTestId('wheel-name')).toBeTruthy();
    act(() => finger.y.set(HERE[1] - RADIUS - 12));
    await waitFor(() => expect(past.onPress).toHaveBeenCalledTimes(1));
    act(lift);
    expect(did).not.toHaveBeenCalled();
  });

  it('takes a tap on what waits past the rim too, but not one beside it', async () => {
    cleanup();
    const past = vi.fn();
    renderWithProviders(<Held items={[plain('react', { past: { picture: () => null, onPress: past } }), ...ITEMS.slice(1)]} />);
    await screen.findByText('A post');
    await hold([0, 0]);
    await tapAt(HERE[0] + 6, HERE[1] - RADIUS - 20);
    await waitFor(() => expect(past).toHaveBeenCalledTimes(1));
    expect(did).not.toHaveBeenCalled();
  });

  it('gives one light tap as the finger comes to a petal, and one as it chooses', async () => {
    const lift = await hold(to(0, 5), false);
    const entered = vi.mocked(haptic).mock.calls.filter(([kind]) => kind === 'select').length;
    expect(entered).toBe(1);
    act(lift);
    expect(vi.mocked(haptic).mock.calls.filter(([kind]) => kind === 'tap')).toHaveLength(1);
  });

  it('chooses nothing until the finger has really moved, and stays open to be tapped', async () => {
    await hold([6, -8]);
    expect(did).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    press('comment');
    expect(did).toHaveBeenCalledWith('comment', expect.anything());
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('opens a petal’s own ring in the same place under a finger that rests on it', async () => {
    const lift = await hold(to(0, 5), false);
    expect(near).toHaveBeenCalled();
    await sleep(340);
    expect(screen.getByRole('menu', { name: 'react it' })).toBeTruthy();
    const faces = screen.getAllByRole('radio');
    expect(faces.map((one) => [one.getAttribute('aria-label'), one.getAttribute('aria-checked')])).toEqual([
      ['joy it', 'false'],
      ['love it', 'true'],
      ['wow it', 'false'],
    ]);
    // The finger has not moved since, so lifting it here chooses no face.
    act(lift);
    expect(did).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    press('love');
    expect(did).toHaveBeenCalledWith('love', expect.anything());
  });

  it('goes from the second ring back to the first by the middle, and from there out', async () => {
    await hold([0, 0]);
    press('react');
    expect(await screen.findByTestId('wheel-joy')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByTestId('wheel-comment')).toBeTruthy();
    expect(closed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(closed).toHaveBeenCalledTimes(1);
    expect(did).not.toHaveBeenCalled();
  });

  it('takes a tap that both the wheel and its button hear as one', async () => {
    await hold([0, 0]);
    press('react');
    expect(await screen.findByTestId('wheel-joy')).toBeTruthy();
    await tapAt(HERE[0], HERE[1]);
    expect(await screen.findByTestId('wheel-comment')).toBeTruthy();
    press('middle');
    expect(closed).not.toHaveBeenCalled();
    expect(screen.getByTestId('wheel-comment')).toBeTruthy();
  });

  it('goes back a single ring where a slow phone tells the button of the tap much later', async () => {
    await hold([0, 0]);
    press('react');
    expect(await screen.findByTestId('wheel-joy')).toBeTruthy();
    const middle = screen.getByTestId('wheel-middle');
    fireEvent.mouseDown(middle, { button: 0, buttons: 1, clientX: HERE[0], clientY: HERE[1] });
    // Longer than the browser build waits before it shows a press, which a phone shows here at once.
    await sleep(PRESS_DELAY_MS + 30);
    fireEvent.mouseUp(middle, { button: 0, clientX: HERE[0], clientY: HERE[1] });
    expect(await screen.findByTestId('wheel-comment')).toBeTruthy();
    await sleep(500);
    press('middle');
    expect(closed).not.toHaveBeenCalled();
    // The next one is another tap.
    press('middle');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('is put away by a tap beside it', async () => {
    await hold([0, 0]);
    await tapAt(HERE[0], HERE[1] + 1.6 * RADIUS);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(did).not.toHaveBeenCalled();
  });

  it('does not choose what is still on its way', async () => {
    await hold(to(3, 5));
    expect(did).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });
});

describe('the round menu on Android', () => {
  it('goes back a ring, and then out, with the phone’s own Back', async () => {
    const was = Platform.OS;
    let back: () => unknown = () => false;
    vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, heard) => {
      back = heard as () => unknown;
      return { remove: () => undefined };
    });
    Platform.OS = 'android';
    try {
      await hold([0, 0]);
      press('react');
      await screen.findByTestId('wheel-joy');
      act(() => void expect(back()).toBe(true));
      expect(await screen.findByTestId('wheel-comment')).toBeTruthy();
      act(() => void back());
      expect(closed).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByTestId('wheel')).toBeNull());
    } finally {
      Platform.OS = was;
    }
  });
});
