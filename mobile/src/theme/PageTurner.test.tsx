// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Text, View } from 'react-native';
import { makeMutable } from 'react-native-reanimated';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TurningSheetProps } from './turningTypes';

vi.mock('react-native', () => import('react-native-web'));

const offset = makeMutable(0);
vi.mock('react-native-reanimated', async () => ({ ...(await import('../testing/reanimated')), useScrollOffset: () => offset }));

const pictureOf = vi.fn((view: unknown) => Promise.resolve(`picture of ${(view as HTMLElement).textContent}`));
const sheet = vi.fn((_: TurningSheetProps) => null);
vi.mock('./TurningSheet', () => ({ PAGES_TURN: true, pictureOf: (view: unknown) => pictureOf(view), TurningSheet: (props: TurningSheetProps) => sheet(props) }));

const haptic = vi.hoisted(() => vi.fn());
vi.mock('../feedback/haptics', () => ({ haptic }));
const reduced = vi.hoisted(() => ({ on: false }));
const rightToLeft = vi.hoisted(() => ({ on: false }));
vi.mock('../reports/direction', () => ({ useDirection: () => ({ row: rightToLeft.on ? 'row-reverse' : 'row' }) }));
vi.mock('../a11y/useReducedMotion', () => ({ useReducedMotion: () => reduced.on }));
vi.mock('../a11y/useMotionAlive', () => ({ useScreenAwake: () => true }));

const { PageTurner } = await import('./PageTurner');
const LOOK = { back: '#ffffff', sheen: '#ffffff', shade: 0.3 };
const PAGES = ['one', 'two', 'three', 'four'];

function row(over: Partial<React.ComponentProps<typeof PageTurner<string>>> = {}): React.JSX.Element {
  return (
    <PageTurner
      items={PAGES}
      keyOf={(item) => item}
      page={(item) => (
        <View>
          <Text>{item}</Text>
        </View>
      )}
      width={300}
      height={600}
      look={LOOK}
      index={0}
      onPage={() => undefined}
      initialNumToRender={4}
      testID="row"
      {...over}
    />
  );
}

/** Time in which nothing on the screen moves. */
const quiet = (ms = 400): Promise<void> => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const taken = (): string[] => pictureOf.mock.calls.map(([view]) => (view as HTMLElement).textContent ?? '');
const drawn = (): TurningSheetProps => sheet.mock.lastCall![0];

beforeEach(() => {
  vi.useFakeTimers();
  offset.set(0);
  reduced.on = false;
  rightToLeft.on = false;
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PageTurner', () => {
  it('takes pictures of the page shown and the next once all is quiet, and draws the one being turned', async () => {
    render(row());
    await quiet(100);
    expect(taken()).toEqual([]);
    await quiet();
    expect(taken()).toEqual(['one', 'two']);
    const { pictures, air } = drawn();
    expect(pictures.get()).toEqual(['picture of one', 'picture of two', null]);
    expect(air.get().page).toBe(-1);
    offset.set(90);
    expect(air.get()).toEqual({ page: 0, t: 0.3 });
  });

  it('turns from left to right where the pages go from right to left', async () => {
    rightToLeft.on = true;
    render(row());
    await quiet();
    expect(drawn().mirrored).toBe(true);
  });

  it('slides a page it has no picture of', async () => {
    render(row());
    await quiet();
    offset.set(2.5 * 300);
    expect(drawn().air.get().page).toBe(-1);
  });

  it('keeps a finger waiting for nothing: a touch puts the pictures off', async () => {
    render(row());
    await quiet(100);
    fireEvent.touchStart(screen.getByTestId('row'), { touches: [{ pageX: 10, pageY: 10 }], changedTouches: [{ pageX: 10, pageY: 10 }] });
    await quiet();
    expect(taken()).toEqual([]);
    fireEvent.touchEnd(screen.getByTestId('row'), { touches: [], changedTouches: [{ pageX: 10, pageY: 10 }] });
    await quiet();
    expect(taken()).toEqual(['one', 'two']);
  });

  it('waits for a page to be all there, and takes it again when what is on it changes', async () => {
    const { rerender } = render(row({ ready: (i) => i !== 0 }));
    await quiet();
    expect(taken()).toEqual(['two']);
    rerender(row({ ready: () => true }));
    await quiet();
    expect(taken()).toEqual(['two', 'one']);
    rerender(row({ ready: () => true, changed: 'a name taken out' }));
    await quiet();
    expect(taken()).toEqual(['two', 'one', 'one', 'two']);
  });

  it('lets go of pages far behind, and never lifts the last', async () => {
    const { rerender } = render(row());
    await quiet();
    offset.set(3 * 300);
    rerender(row({ index: 3 }));
    await quiet();
    expect(taken()).toEqual(['one', 'two', 'three']);
    expect(drawn().pictures.get()).toEqual([null, null, 'picture of three']);
  });

  it('takes no pictures off screen, with Reduce Motion, or of a very long page', async () => {
    render(row({ live: false }));
    render(row({ height: 1500 }));
    reduced.on = true;
    render(row());
    await quiet(1000);
    expect(taken()).toEqual([]);
    expect(sheet).not.toHaveBeenCalled();
  });

  it('leaves the side of the screen to the swipe back, and only there', () => {
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 393 });
    act(() => void window.dispatchEvent(new Event('resize')));
    const { rerender } = render(row({ width: 393 }));
    const edge = screen.getByTestId('row-edge');
    expect(screen.getByTestId('row').contains(edge)).toBe(false);
    rerender(row({ width: 361 }));
    expect(screen.queryByTestId('row-edge')).toBeNull();
  });

  it('tells the page shown once it is more than half there, with one tap felt', async () => {
    const onPage = vi.fn();
    render(row({ onPage }));
    const list = screen.getByTestId('row');
    const to = async (x: number): Promise<void> => {
      Object.defineProperty(list, 'scrollLeft', { configurable: true, value: x });
      fireEvent.scroll(list);
      await quiet(50);
    };
    await to(100);
    expect(onPage).not.toHaveBeenCalled();
    await to(200);
    await to(300);
    expect(onPage.mock.calls).toEqual([[1]]);
    expect(haptic.mock.calls).toEqual([['select']]);
  });
});
