import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { decorative } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { FaceRound } from '../../roj/FaceRound';
import { useSteady } from '../../theme/useSteady';
import type { Mine } from '../usePostEngagement';

/**
 * A reaction given by a double tap or from the round menu: it swells where the finger was, rests for a moment, then flies
 * to its button at the side of the page and becomes it. Under Reduce Motion it stands where the finger was and is gone.
 */

const SIZE = 96;
/** The whole flight, and the shares of it in which the round has grown, has rested and has landed. */
const FLIGHT_MS = 620;
const GROWN = 0.24;
const SETTLED = 0.34;
const LEAVES = 0.5;

export interface ReactionFlightRef {
  /** Sends `mine` off; `landed` runs as it arrives, unless another has set off by then. */
  fly: (mine: Mine, from: { x: number; y: number }, to: { x: number; y: number }, landed: () => void) => void;
}

/** `lands` is how large it is in its button. */
export function ReactionFlight({ ref, lands }: { ref: Ref<ReactionFlightRef>; lands: number }): React.JSX.Element {
  const reduce = useReducedMotion();
  const at = useSharedValue(1);
  const from = useSharedValue({ x: 0, y: 0 });
  const to = useSharedValue({ x: 0, y: 0 });
  /** Leans to one side and then the other, so two in a row are not the same. */
  const lean = useSharedValue(1);
  const [flying, setFlying] = useState<Mine | null>(null);
  const flights = useRef(0);
  const arrives = useRef<() => void>(undefined);
  const landed = useSteady((flight: number) => {
    if (flight !== flights.current) return;
    setFlying(null);
    arrives.current?.();
  });
  useImperativeHandle(ref, () => ({
    fly: (mine, start, end, arrived) => {
      flights.current += 1;
      const flight = flights.current;
      from.set(start);
      to.set(reduce ? start : end);
      lean.set(flight % 2 === 0 ? 1 : -1);
      arrives.current = arrived;
      setFlying(mine);
      at.set(0);
      at.set(
        withTiming(1, { duration: FLIGHT_MS, easing: Easing.linear }, (finished) => {
          if (finished) scheduleOnRN(landed, flight);
        }),
      );
    },
  }));

  const moves = useAnimatedStyle(() => {
    const p = at.get();
    // Out along a curve: sideways it hurries first, upwards or downwards it catches up.
    const go = interpolate(p, [LEAVES, 1], [0, 1], Extrapolation.CLAMP);
    const across = 1 - (1 - go) * (1 - go);
    const down = go * go;
    const size = interpolate(p, [0, GROWN, SETTLED, LEAVES, 1], [0.3, 1.12, 1, 1, lands / SIZE], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p, [0, 0.08, 0.96, 1], [0.35, 1, 1, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: from.get().x + (to.get().x - from.get().x) * across - SIZE / 2 },
        { translateY: from.get().y + (to.get().y - from.get().y) * down - SIZE / 2 },
        { rotate: `${interpolate(p, [0, GROWN, LEAVES], [16, 10, 0], Extrapolation.CLAMP) * lean.get()}deg` },
        { scale: size },
      ],
    };
  });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" {...decorative()}>
      {flying ? (
        <Moving.View style={[styles.round, moves]} testID="reaction-flight">
          <FaceRound mark={flying.mark} face={flying.face} size={SIZE} ground="none" />
        </Moving.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ round: { position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE } });
