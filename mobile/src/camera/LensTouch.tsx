import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from '../theme/animate';
import { ON_MEDIA } from '../theme/MediaGlass';
import { radii } from '../theme/tokens';

/**
 * A finger on the live picture: a tap makes it sharp and rightly lit there, with a ring to show where; two quick taps
 * turn the camera; two fingers bring what is seen nearer. Everything these do has a button of its own too, or is done
 * by the camera itself, so nobody has to know them. To a screen reader the picture is no control.
 */

const TAP_MS = 350;
const TWICE_MS = 300;
/** A finger that moved less than this stayed where it was put. */
const STILL = 10;
const NEARBY = 48;
const RING = 76;
const RING_STAYS_MS = 650;

type Touches = GestureResponderEvent['nativeEvent']['touches'];
const apart = (touches: Touches): number => Math.hypot(touches[0]!.pageX - touches[1]!.pageX, touches[0]!.pageY - touches[1]!.pageY);

export function LensTouch({
  near,
  onNear,
  onPoint,
  onTwice,
  testID,
}: {
  /** How near the picture is now. */
  near: number;
  onNear: (factor: number) => void;
  /** Where it was tapped, in points of this layer. */
  onPoint: (x: number, y: number) => void;
  /** Turns the camera, where it may be turned now. */
  onTwice?: () => void;
  testID?: string;
}): React.JSX.Element {
  const [ring, setRing] = useState<{ x: number; y: number; n: number } | null>(null);
  const latest = useRef({ near, onNear, onPoint, onTwice });
  useEffect(() => {
    latest.current = { near, onNear, onPoint, onTwice };
  });
  const handlers = useMemo(() => {
    let down = { x: 0, y: 0, at: 0 };
    let last: { x: number; y: number; at: number } | null = null;
    let pinch: { from: number; apart: number } | null = null;
    let pinched = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        down = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, at: Date.now() };
        pinch = null;
        pinched = false;
      },
      onPanResponderMove: (e) => {
        const { touches } = e.nativeEvent;
        if (touches.length < 2) {
          pinch = null;
          return;
        }
        pinched = true;
        pinch ??= { from: latest.current.near, apart: Math.max(1, apart(touches)) };
        latest.current.onNear((pinch.from * apart(touches)) / pinch.apart);
      },
      onPanResponderRelease: (_, g) => {
        const now = Date.now();
        if (pinched || now - down.at > TAP_MS || Math.hypot(g.dx, g.dy) > STILL) return;
        if (latest.current.onTwice && last && now - last.at < TWICE_MS && Math.hypot(last.x - down.x, last.y - down.y) < NEARBY) {
          last = null;
          setRing(null);
          latest.current.onTwice();
          return;
        }
        last = { ...down, at: now };
        latest.current.onPoint(down.x, down.y);
        setRing({ x: down.x, y: down.y, n: now });
      },
    }).panHandlers;
  }, []);
  return (
    <View style={StyleSheet.absoluteFill} accessible={false} testID={testID} {...handlers}>
      {ring ? <Ring key={ring.n} x={ring.x} y={ring.y} onGone={() => setRing((r) => (r?.n === ring.n ? null : r))} /> : null}
    </View>
  );
}

/** Where it was made sharp: a ring that closes in on the place and goes. */
function Ring({ x, y, onGone }: { x: number; y: number; onGone: () => void }): React.JSX.Element {
  const reduce = useReducedMotion();
  const near = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const gone = useRef(new Animated.Value(0)).current;
  const over = useRef(onGone);
  over.current = onGone;
  useEffect(() => {
    const run = Animated.parallel([springTo(near, 1, 'chrome'), timing(gone, 1, 220, { delay: RING_STAYS_MS })]);
    run.start(({ finished }) => (finished ? over.current() : undefined));
    return () => run.stop();
  }, [near, gone]);
  return (
    <Animated.View
      pointerEvents="none"
      testID="lens-ring"
      style={[
        styles.ring,
        {
          left: x - RING / 2,
          top: y - RING / 2,
          opacity: gone.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ scale: near.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }) }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', width: RING, height: RING, borderRadius: radii.pill, borderWidth: 2, borderColor: ON_MEDIA.ink },
});
