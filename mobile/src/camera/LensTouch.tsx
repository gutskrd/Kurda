import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from '../theme/animate';
import { ON_MEDIA } from '../theme/MediaGlass';
import { radii } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';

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
  const last = useRef<{ x: number; y: number; at: number } | null>(null);
  const from = useRef(near);

  const tapped = useSteady((x: number, y: number) => {
    const now = Date.now();
    const before = last.current;
    if (onTwice && before && now - before.at < TWICE_MS && Math.hypot(before.x - x, before.y - y) < NEARBY) {
      last.current = null;
      setRing(null);
      onTwice();
      return;
    }
    last.current = { x, y, at: now };
    onPoint(x, y);
    setRing({ x, y, n: now });
  });
  const parting = useSteady(() => {
    from.current = near;
  });
  const parted = useSteady((scale: number) => onNear(from.current * scale));
  const touch = useMemo(
    () =>
      Gesture.Race(
        Gesture.Pinch()
          .onStart(() => scheduleOnRN(parting))
          .onUpdate((e) => scheduleOnRN(parted, e.scale)),
        // The first of two taps is answered at once, so making the picture sharp never waits for a second.
        Gesture.Tap()
          .maxDuration(TAP_MS)
          .maxDistance(STILL)
          .onEnd((e, done) => {
            if (done) scheduleOnRN(tapped, e.x, e.y);
          }),
      ),
    [parting, parted, tapped],
  );
  return (
    <GestureDetector gesture={touch}>
      <View style={StyleSheet.absoluteFill} accessible={false} testID={testID}>
        {ring ? <Ring key={ring.n} x={ring.x} y={ring.y} onGone={() => setRing((r) => (r?.n === ring.n ? null : r))} /> : null}
      </View>
    </GestureDetector>
  );
}

/** Where it was made sharp: a ring that closes in on the place and goes. */
function Ring({ x, y, onGone }: { x: number; y: number; onGone: () => void }): React.JSX.Element {
  const reduce = useReducedMotion();
  const near = useAnimated(reduce ? 1 : 0);
  const gone = useAnimated(0);
  const over = useRef(onGone);
  useNewest(over, onGone);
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
