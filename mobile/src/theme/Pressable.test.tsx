// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

// react-native-web drops hitSlop, so the native Pressable is wrapped to record the reach a phone would use.
type Given = { testID?: string; hitSlop?: unknown; onPressIn?: (e: never) => void; onLongPress?: ((e: never) => void) | null; onPress?: ((e: never) => void) | null };
const native = vi.hoisted(() => ({ given: new Map<string, unknown>(), props: new Map<string, unknown>() }));
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  const { createElement } = await import('react');
  function Pressable(props: Given): React.JSX.Element {
    if (props.testID) native.given.set(props.testID, props.hitSlop);
    if (props.testID) native.props.set(props.testID, props);
    return createElement(web.Pressable as never, props);
  }
  return { ...web, Pressable };
});
vi.mock('./Pressable', () => import('../testing/reach'));

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { haptic, onHaptic, resetHaptics } from '../feedback/haptics';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach, reachLimitOf, reachOf } from '../testing/reach';
import { usePressScale } from './animate';
import { PRESS_SCALE } from './motion';
import { PRESS_DELAY_MS, PressAtOnce, Pressable, QUICK_RELEASE_MS, ReachGroup, ReachReset, TAP_FLASH_MS, pressWait, resolveReach } from './Pressable';

// How far past its drawing a control answers, how neighbours share the gap, and how a too-quick press is still seen.

patchReactNativeWeb();
afterEach(() => {
  cleanup();
  forgetReach();
  native.given.clear();
  native.props.clear();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const press = () => undefined;
const even = (n: number) => ({ top: n, bottom: n, left: n, right: n });
const styles = StyleSheet.create({ icon: { width: 30, height: 30 }, chip: { minWidth: 36, minHeight: 36 }, row: { width: '100%', minHeight: 56 } });

describe('a control’s reach', () => {
  it('pads a small control out to the reach from the size its style declares', () => {
    expect(resolveReach({ onPress: press, style: { width: 36, height: 36 } }, null)).toEqual(even(6));
    expect(resolveReach({ onPress: press, style: [styles.chip, { opacity: 1 }] }, null)).toEqual(even(6));
  });

  it('reads the size from a style that is a function of the press, at rest', () => {
    const seen: boolean[] = [];
    const style = ({ pressed }: { pressed: boolean }) => {
      seen.push(pressed);
      return [styles.icon, pressed && { opacity: 0.5 }];
    };
    expect(resolveReach({ onPress: press, style }, null)).toEqual(even(9));
    expect(seen).toEqual([false]);
  });

  it('takes a size the style does not state from reachSize, one side at a time', () => {
    expect(resolveReach({ onPress: press, reachSize: { height: 44 } }, null)).toEqual({ top: 2, bottom: 2, left: 0, right: 0 });
    expect(resolveReach({ onPress: press, reachSize: { height: 50 } }, null)).toBeUndefined();
    expect(resolveReach({ onPress: press, style: styles.icon, reachSize: { width: 44 } }, null)).toEqual({ top: 9, bottom: 9, left: 2, right: 2 });
  });

  it('gives no reach where the size is not known, or where it is already big enough', () => {
    expect(resolveReach({ onPress: press }, null)).toBeUndefined();
    expect(resolveReach({ onPress: press, style: { flex: 1 } }, null)).toBeUndefined();
    // A percentage width is not a size to count from.
    expect(resolveReach({ onPress: press, style: styles.row }, null)).toBeUndefined();
  });

  it('reaches past every edge of a control that stands alone', () => {
    expect(resolveReach({ onPress: press, reach: 'open', style: { width: 44, height: 44 } }, null)).toEqual(even(8));
    expect(resolveReach({ onPress: press, reach: 'open', style: styles.icon }, null)).toEqual(even(9));
    expect(resolveReach({ onPress: press, reach: 'open' }, null)).toEqual(even(8));
  });

  it('keeps a hitSlop the caller wrote as it is, past any group’s cap', () => {
    const limit = { left: 2, right: 2 };
    expect(resolveReach({ onPress: press, hitSlop: { top: 4, bottom: 4 }, style: styles.icon }, limit)).toEqual({ top: 4, bottom: 4 });
    expect(resolveReach({ onPress: press, hitSlop: 12, style: styles.icon }, limit)).toBe(12);
    expect(resolveReach({ onPress: press, hitSlop: null, style: styles.icon }, limit)).toBeUndefined();
  });

  it('gives none when asked for none', () => {
    expect(resolveReach({ onPress: press, reach: 'none', style: styles.icon }, null)).toBeUndefined();
  });

  it('leaves alone a press that answers at once, and a control that is only held', () => {
    expect(resolveReach({ onPress: press, pressDelay: 0, style: styles.icon }, null)).toBeUndefined();
    expect(resolveReach({ style: styles.icon }, null)).toBeUndefined();
    // Requested by name, a reach still holds.
    expect(resolveReach({ reach: 'open', style: styles.icon }, null)).toEqual(even(9));
  });

  it('is the same whether or not the control is disabled', () => {
    render(
      <>
        <Pressable testID="on" onPress={press} style={styles.icon} />
        <Pressable testID="off" onPress={press} style={styles.icon} disabled />
      </>,
    );
    expect(native.given.get('on')).toEqual(even(9));
    expect(native.given.get('off')).toEqual(even(9));
  });

  it('is handed to the native view, and stays the same object while its numbers do', () => {
    const { rerender } = render(<Pressable testID="icon" onPress={press} style={{ width: 30, height: 30 }} />);
    const first = native.given.get('icon');
    expect(first).toEqual(even(9));
    rerender(<Pressable testID="icon" onPress={() => undefined} style={{ width: 30, height: 30, opacity: 0.9 }} />);
    expect(native.given.get('icon')).toBe(first);
    rerender(<Pressable testID="icon" onPress={press} style={{ width: 36, height: 30 }} />);
    expect(native.given.get('icon')).toEqual({ top: 9, bottom: 9, left: 6, right: 6 });
  });
});

describe('neighbours’ reaches', () => {
  it('meet in the middle of the gap between them', () => {
    render(
      <ReachGroup gap={4}>
        <Pressable testID="a" onPress={press} style={styles.icon} />
        <Pressable testID="b" onPress={press} style={styles.icon} />
      </ReachGroup>,
    );
    expect(reachOf('a')).toEqual({ top: 9, bottom: 9, left: 2, right: 2 });
    expect(native.given.get('b')).toEqual({ top: 9, bottom: 9, left: 2, right: 2 });
  });

  it('cap rows by half the space between them, and leave a side no gap was given for alone', () => {
    render(
      <ReachGroup rowGap={8}>
        <Pressable testID="chip" onPress={press} style={styles.icon} />
      </ReachGroup>,
    );
    expect(reachLimitOf('chip')).toEqual({ top: 4, bottom: 4, left: undefined, right: undefined });
    expect(reachOf('chip')).toEqual({ top: 4, bottom: 4, left: 9, right: 9 });
  });

  it('take the tighter cap on each side when one group sits inside another', () => {
    render(
      <ReachGroup gap={10} rowGap={2}>
        <ReachGroup gap={4}>
          <Pressable testID="inner" onPress={press} style={styles.icon} />
        </ReachGroup>
      </ReachGroup>,
    );
    expect(reachOf('inner')).toEqual({ top: 1, bottom: 1, left: 2, right: 2 });
  });

  it('do not reach into a sheet opened over them', () => {
    render(
      <ReachGroup gap={0} rowGap={0}>
        <ReachReset>
          <Pressable testID="in-sheet" onPress={press} style={styles.icon} />
        </ReachReset>
      </ReachGroup>,
    );
    expect(reachLimitOf('in-sheet')).toBeNull();
    expect(native.given.get('in-sheet')).toEqual(even(9));
  });

  it('are found by label as well as by testID', () => {
    render(<Pressable accessibilityLabel="Close" onPress={press} reach="open" style={styles.icon} />);
    expect(reachOf('Close')).toEqual(even(9));
    expect(() => reachOf('Nothing here')).toThrow(/no pressable named/);
  });

  it('come from a stand-in that leaves out nothing the real module has', async () => {
    const real = await vi.importActual<Record<string, unknown>>('./Pressable');
    const standIn = await import('../testing/reach');
    for (const name of Object.keys(real)) expect(standIn, name).toHaveProperty(name);
  });
});

describe('a press too quick to see', () => {
  /** A finger down and up on the control, `ms` apart. */
  async function tap(target: HTMLElement, ms: number): Promise<void> {
    fireEvent.mouseDown(target, { button: 0, buttons: 1 });
    if (ms > 0) await act(async () => vi.advanceTimersByTimeAsync(ms));
    fireEvent.mouseUp(target, { button: 0 });
  }

  function Lit(): React.JSX.Element {
    return (
      <Pressable testID="lit" onPress={press} style={({ pressed }) => [styles.icon, { opacity: pressed ? 0.5 : 1 }]}>
        {({ pressed }) => <View testID={pressed ? 'held' : 'resting'} />}
      </Pressable>
    );
  }
  const opacity = () => getComputedStyle(screen.getByTestId('lit')).opacity;

  it('stays lit for the flash after it is let go, then goes out', async () => {
    vi.useFakeTimers();
    render(<Lit />);
    await tap(screen.getByTestId('lit'), 0);
    expect(opacity()).toBe('0.5');
    expect(screen.getByTestId('held')).toBeTruthy();
    await act(async () => vi.advanceTimersByTimeAsync(TAP_FLASH_MS - 10));
    expect(opacity()).toBe('0.5');
    await act(async () => vi.advanceTimersByTimeAsync(20));
    expect(opacity()).toBe('1');
    expect(screen.getByTestId('resting')).toBeTruthy();
  });

  it('does not flash a press that was held long enough to be seen', async () => {
    vi.useFakeTimers();
    render(<Lit />);
    // The press shows after its delay; released well after it showed.
    await tap(screen.getByTestId('lit'), PRESS_DELAY_MS + QUICK_RELEASE_MS + 30);
    expect(opacity()).toBe('1');
  });

  it('forgets the flash when the control goes away first', async () => {
    vi.useFakeTimers();
    const { unmount } = render(<Lit />);
    await tap(screen.getByTestId('lit'), 0);
    // The flash's own timer is the one a tap adds beyond the touch system's.
    const lit = vi.getTimerCount();
    unmount();
    expect(vi.getTimerCount()).toBe(lit - 1);
  });
});

describe('how long a touch stays unseen', () => {
  it('waits only inside something that scrolls, and never where the control or its bar says not to', () => {
    expect(pressWait(undefined, null, null)).toBe(0);
    expect(pressWait(undefined, null, { horizontal: false })).toBe(PRESS_DELAY_MS);
    expect(pressWait(undefined, null, { horizontal: true })).toBe(PRESS_DELAY_MS);
    expect(pressWait(undefined, 0, { horizontal: false })).toBe(0);
    expect(pressWait(200, 0, null)).toBe(200);
  });
});

describe('a bar with nothing under it that scrolls', () => {
  function Held(): React.JSX.Element {
    return (
      <Pressable testID="bar" onPress={press} style={styles.chip}>
        {({ pressed }) => <View testID={pressed ? 'held' : 'resting'} />}
      </Pressable>
    );
  }

  it('shows a press the moment it lands, where a list waits out a scroll first', async () => {
    vi.useFakeTimers();
    render(<Held />);
    fireEvent.mouseDown(screen.getByTestId('bar'), { button: 0, buttons: 1 });
    await act(async () => vi.advanceTimersByTimeAsync(10));
    expect(screen.getByTestId('resting')).toBeTruthy();
    fireEvent.mouseUp(screen.getByTestId('bar'), { button: 0 });
    cleanup();

    render(
      <PressAtOnce>
        <Held />
      </PressAtOnce>,
    );
    fireEvent.mouseDown(screen.getByTestId('bar'), { button: 0, buttons: 1 });
    await act(async () => vi.advanceTimersByTimeAsync(10));
    expect(screen.getByTestId('held')).toBeTruthy();
  });

  it('keeps its controls’ reach', () => {
    render(
      <PressAtOnce>
        <Pressable testID="at-once" onPress={press} style={styles.icon} />
      </PressAtOnce>,
    );
    const outside = resolveReach({ onPress: press, style: styles.icon }, null);
    expect(outside).toBeDefined();
    expect(native.given.get('at-once')).toEqual(outside);
  });
});

describe('a button that gives under the finger', () => {
  /** The hook rendered, and every animation it starts from now, in order. */
  function probe(): { hook: () => ReturnType<typeof usePressScale>; made: () => [string, unknown][]; sequence: ReturnType<typeof vi.spyOn> } {
    let hook: ReturnType<typeof usePressScale> | null = null;
    function Probe(): React.JSX.Element {
      hook = usePressScale();
      return <Animated.View />;
    }
    render(<Probe />);
    const timing = vi.spyOn(Animated, 'timing');
    const spring = vi.spyOn(Animated, 'spring');
    const sequence = vi.spyOn(Animated, 'sequence');
    const made = (): [string, unknown][] =>
      [
        ...timing.mock.calls.map((c, i) => ['timing', c[1].toValue, timing.mock.invocationCallOrder[i]!] as const),
        ...spring.mock.calls.map((c, i) => ['spring', c[1].toValue, spring.mock.invocationCallOrder[i]!] as const),
      ]
        .sort((a, b) => a[2] - b[2])
        .map(([kind, to]) => [kind, to]);
    return { hook: () => hook!, made, sequence };
  }

  it('gives all the way on a press let go at once, before it springs back', () => {
    const { hook, made, sequence } = probe();
    act(() => {
      hook().onPressIn();
      hook().onPressOut();
    });
    // The dip as the finger lands, then on release the full dip again, and only then the spring.
    expect(made()).toEqual([
      ['timing', PRESS_SCALE],
      ['timing', PRESS_SCALE],
      ['spring', 1],
    ]);
    expect(sequence).toHaveBeenCalledTimes(1);
  });

  it('springs straight back from a press that was held', () => {
    vi.useFakeTimers();
    const { hook, made, sequence } = probe();
    act(() => hook().onPressIn());
    vi.advanceTimersByTime(QUICK_RELEASE_MS + 100);
    act(() => hook().onPressOut());
    expect(made()).toEqual([
      ['timing', PRESS_SCALE],
      ['spring', 1],
    ]);
    expect(sequence).not.toHaveBeenCalled();
  });
});

describe('a press felt', () => {
  /** Every haptic felt while `run` presses things. */
  function feel(run: () => void): string[] {
    resetHaptics();
    const felt: string[] = [];
    const stop = onHaptic((e) => felt.push(e));
    run();
    stop();
    return felt;
  }

  it('thuds softly once after a handler that gave no haptic of its own', () => {
    const onPress = vi.fn();
    render(<Pressable testID="plain" onPress={onPress} style={styles.icon} />);
    expect(feel(() => fireEvent.click(screen.getByTestId('plain')))).toEqual(['press']);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('leaves the feel to a handler that gave its own, so nothing buzzes twice', () => {
    render(<Pressable testID="chosen" onPress={() => haptic('select')} style={styles.icon} />);
    expect(feel(() => fireEvent.click(screen.getByTestId('chosen')))).toEqual(['select']);
  });

  it('stays still where a control asks to, and still feels what its handler asks for', () => {
    render(
      <>
        <Pressable testID="quiet" onPress={() => undefined} haptic={false} style={styles.icon} />
        <Pressable testID="quiet-select" onPress={() => haptic('select')} haptic={false} style={styles.icon} />
      </>,
    );
    expect(feel(() => fireEvent.click(screen.getByTestId('quiet')))).toEqual([]);
    expect(feel(() => fireEvent.click(screen.getByTestId('quiet-select')))).toEqual(['select']);
  });

  it('is not felt for a control that is switched off or only held', () => {
    render(
      <>
        <Pressable testID="off" onPress={() => undefined} disabled style={styles.icon} />
        <Pressable testID="held" style={styles.icon} />
      </>,
    );
    expect(feel(() => fireEvent.click(screen.getByTestId('off')))).toEqual([]);
    expect(feel(() => fireEvent.click(screen.getByTestId('held')))).toEqual([]);
  });
});

describe('a hold', () => {
  /** A finger as the phone follows it: a hold leaves the tap out only while the control still has an `onLongPress`. */
  const now = (): Given => native.props.get('face') as Given;
  const finger = (held: boolean): void => {
    act(() => now().onPressIn?.({} as never));
    if (held) act(() => now().onLongPress?.({} as never));
    if (held && now().onLongPress) return;
    act(() => now().onPress?.({} as never));
  };

  it('is not also a tap when it took its own hold away', () => {
    const said: string[] = [];
    function Face(): React.JSX.Element {
      const [changing, setChanging] = useState(false);
      return <Pressable testID="face" onPress={() => said.push(changing ? 'delete' : 'send')} onLongPress={changing ? undefined : () => setChanging(true)} style={styles.icon} />;
    }
    render(<Face />);
    finger(false);
    finger(true);
    expect(said).toEqual(['send']);
    finger(false);
    expect(said).toEqual(['send', 'delete']);
  });

  it('leaves the next tap alone where the phone left the tap out itself', () => {
    const said: string[] = [];
    render(<Pressable testID="face" onPress={() => said.push('tap')} onLongPress={() => said.push('hold')} style={styles.icon} />);
    finger(true);
    finger(false);
    expect(said).toEqual(['hold', 'tap']);
  });
});

describe('the reach drawn for checking', () => {
  it('is drawn behind the control, out to its reach, as its last child', () => {
    vi.stubEnv('EXPO_PUBLIC_SHOW_REACH', '1');
    render(
      <Pressable testID="shown" onPress={press} style={styles.icon}>
        <View testID="face" />
      </Pressable>,
    );
    const control = screen.getByTestId('shown');
    expect(control.firstElementChild).toBe(screen.getByTestId('face'));
    const shim = control.lastElementChild as HTMLElement;
    expect(shim.dataset.reach).toBe('1');
    expect(getComputedStyle(shim).top).toBe('-9px');
    expect(getComputedStyle(shim).left).toBe('-9px');
  });

  it('is not there unless asked for', () => {
    render(
      <Pressable testID="plain" onPress={press} style={styles.icon}>
        <View testID="face" />
      </Pressable>,
    );
    expect(screen.getByTestId('plain').querySelector('[data-reach]')).toBeNull();
  });
});
