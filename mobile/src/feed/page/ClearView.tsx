import { useEffect, useId, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector, type LegacyPinchGesture as PinchGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { rubberBand } from '@kurda/shared';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useScreenAwake } from '../../a11y/useMotionAlive';
import { haptic } from '../../feedback/haptics';
import { useHardwareBack } from '../../navigation/hardwareBack';
import { DRAG_SLOP, duration } from '../../theme/motion';
import { OverSheets } from '../../theme/OverSheets';
import { usePageSize } from '../../theme/pageWidth';
import { glide, settle } from '../../theme/settle';
import { radii } from '../../theme/tokens';
import { useSteady } from '../../theme/useSteady';

/**
 * A post with nothing over it: its pictures, or its words on their paper, on the whole screen. Two fingers going apart
 * on the post open it under them, and the round menu has it too. One tap brings everything back, and so do two fingers
 * coming together and a swipe up or down.
 *
 * `ClearView` is written where it belongs and draws nothing there: the one `ClearHost` at the root shows it, over the
 * tab bar too, and the post under it goes on as it was, its voice still playing.
 */

/** The room a post is shown in, and the page of it that is shown. */
export interface ClearRoom {
  width: number;
  height: number;
  /** What the phone itself keeps clear at the top and the foot. */
  top: number;
  bottom: number;
}

interface ClearProps {
  /** Where the post stands in the window: the room over it and under it, and how far what it shows is from its place here. */
  from: { top: number; bottom: number; shift: number };
  /** How far open it is, 0 to 1, moved by the fingers and the springs alone. */
  open: SharedValue<number>;
  /** It is open and stays so, rather than still under the fingers that open it. */
  stays: boolean;
  /** The phone's clock is light over it. */
  light: boolean;
  draw: (room: ClearRoom) => ReactNode;
  onClose: () => void;
}

let shown: { id: string; props: ClearProps } | null = null;
const watchers = new Set<() => void>();
function show(next: typeof shown): void {
  shown = next;
  for (const tell of [...watchers]) tell();
}
const watch = (tell: () => void): (() => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};
const asked = (): typeof shown => shown;

function ClearView(props: ClearProps): null {
  const id = useId();
  useLayoutEffect(() => show({ id, props }));
  useLayoutEffect(
    () => () => {
      if (shown?.id === id) show(null);
    },
    [id],
  );
  return null;
}

export function ClearHost(): React.JSX.Element | null {
  const now = useSyncExternalStore(watch, asked, asked);
  return now ? (
    <OverSheets>
      <Cleared key={now.id} {...now.props} />
    </OverSheets>
  ) : null;
}

/** Fingers this much further apart have opened it all the way. */
const SPREAD = 0.6;
/** Let go of past this, it opens or closes the rest of the way by itself. */
const ENOUGH = 0.3;
/** In sight this early on the way, so what is under it is not seen through it for long. */
const SEEN_BY = 0.2;
/** The most it is enlarged while two fingers hold it. */
const NEAR = 4;

/**
 * The two fingers that open it, for the post's own gestures, and the view itself for the post to draw. `draw` is null for
 * a post with nothing to show but its buttons.
 */
export function useClearView({ draw, light, frame, shift, busy, onOpen, onGone }: {
  draw: ((room: ClearRoom) => ReactNode) | null;
  light: boolean;
  /** Where the post stands in the window. */
  frame: (tell: (top: number, height: number) => void) => void;
  /** How far down the post its picture stands from where it will be on the whole screen, so it glides there under the fingers. */
  shift?: (screen: { width: number; height: number }) => number | null;
  /** Two fingers are on the post, or have left it, so what it lies in holds still. */
  busy?: (now: boolean) => void;
  /** It is about to be drawn, or no longer is. */
  onOpen?: () => void;
  onGone?: () => void;
}): { spread: PinchGesture; view: ReactNode; clear: () => void } {
  const window = usePageSize();
  const still = useReducedMotion();
  const awake = useScreenAwake();
  const open = useSharedValue(0);
  const [at, setAt] = useState<ClearProps['from'] | null>(null);
  const [stays, setStays] = useState(false);
  const off = useSteady(() => {
    if (!at) return;
    setAt(null);
    setStays(false);
    onGone?.();
  });
  const begin = useSteady(() =>
    frame((top, height) => {
      onOpen?.();
      setAt({ top: Math.max(0, top), bottom: Math.max(0, window.height - top - height), shift: shift?.(window) ?? -top });
    }),
  );
  const stay = useSteady(() => {
    haptic('tap');
    setStays(true);
  });
  const hold = useSteady((now: boolean) => busy?.(now));
  const clear = useSteady(() => {
    begin();
    setStays(true);
    open.set(still ? 1 : glide(1, duration.slow));
  });
  const close = useSteady(() => {
    // Another of its pictures may be shown by now, which goes back to a place of its own.
    setAt((was) => was && { ...was, shift: shift?.(window) ?? -was.top });
    // The post under it can be touched from now on, not only once it has shrunk away.
    setStays(false);
    if (still) {
      open.set(0);
      off();
    } else {
      open.set(
        glide(0, duration.base, (done) => {
          'worklet';
          if (done) scheduleOnRN(off);
        }),
      );
    }
  });
  // A page opened over the post, or another app, finds it as it was.
  useEffect(() => {
    if (awake) return;
    open.set(0);
    off();
  }, [awake, open, off]);

  useHardwareBack(at && stays ? close : null);

  const can = draw !== null;
  const spread = useMemo(
    () =>
      Gesture.Pinch()
        .enabled(can)
        .onTouchesDown((e) => {
          if (e.numberOfTouches === 2) scheduleOnRN(hold, true);
        })
        .onStart(() => {
          open.set(0);
          scheduleOnRN(begin);
        })
        .onUpdate((e) => {
          open.set(Math.max(0, Math.min(1, (e.scale - 1) / SPREAD)));
        })
        .onEnd((_, done) => {
          if (done && open.get() > ENOUGH) {
            open.set(settle(1, 0, 'chrome'));
            scheduleOnRN(stay);
          } else {
            open.set(glide(0, duration.quick, (over) => over && scheduleOnRN(off)));
          }
        })
        .onFinalize(() => scheduleOnRN(hold, false)),
    [can, open, begin, stay, off, hold],
  );
  return { spread, clear, view: at && draw ? <ClearView from={at} open={open} stays={stays} light={light} draw={draw} onClose={close} /> : null };
}

function Cleared({ from, open, stays, light, draw, onClose }: ClearProps): React.JSX.Element {
  const window = usePageSize();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ width: window.width, height: window.height });

  // While two fingers hold it, it is as large as they make it; let go of, it is whole again.
  const near = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const held = useSharedValue({ x: 0, y: 0 });
  const { width, height } = size;
  const gesture = useMemo(() => {
    const pinch = Gesture.Pinch()
      .onStart((e) => held.set({ x: e.focalX - width / 2, y: e.focalY - height / 2 }))
      .onUpdate((e) => {
        const more = Math.max(1, e.scale);
        const scale = Math.min(NEAR, more) + rubberBand(Math.max(0, more - NEAR), 1);
        near.set(scale);
        x.set(e.focalX - width / 2 - held.get().x * scale);
        y.set(e.focalY - height / 2 - held.get().y * scale);
        open.set(Math.max(0, Math.min(1, 1 - (1 - Math.min(1, e.scale)) / SPREAD)));
      })
      .onEnd(() => {
        near.set(settle(1, 0, 'chrome'));
        x.set(settle(0, 0, 'chrome'));
        y.set(settle(0, 0, 'chrome'));
        if (open.get() < 1 - ENOUGH) scheduleOnRN(onClose);
        else open.set(settle(1, 0, 'chrome'));
      });
    const away = Gesture.Pan()
      .maxPointers(1)
      .activeOffsetY([-DRAG_SLOP, DRAG_SLOP])
      .failOffsetX([-DRAG_SLOP, DRAG_SLOP])
      .onStart(() => scheduleOnRN(onClose));
    const tap = Gesture.Tap().onEnd((_, done) => {
      if (done) scheduleOnRN(onClose);
    });
    return Gesture.Race(pinch, away, tap);
  }, [width, height, near, x, y, held, open, onClose]);

  // It grows out of the post's own place, which the post's words and pictures do not move for.
  const frame = useAnimatedStyle(() => {
    const left = 1 - Math.min(1, open.get());
    return { top: from.top * left, bottom: from.bottom * left, borderRadius: from.top > 0 ? radii.xl * left : 0, opacity: Math.min(1, open.get() / SEEN_BY) };
  });
  const inner = useAnimatedStyle(() => ({ transform: [{ translateY: from.shift * (1 - Math.min(1, open.get())) }] }));
  const drawn = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: near.get() }] }));
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={stays ? 'auto' : 'none'}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setSize((was) => (was.width === w && was.height === h ? was : { width: w, height: h }));
      }}
      testID="clear-view"
    >
      {stays ? <StatusBar style={light ? 'light' : 'dark'} animated /> : null}
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.frame, frame]}>
          <Animated.View style={[{ width, height }, inner]}>
            <Animated.View style={[{ width, height }, drawn]}>{draw({ width, height, top: insets.top, bottom: insets.bottom })}</Animated.View>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
});
