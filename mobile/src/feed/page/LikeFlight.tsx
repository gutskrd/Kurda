import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { decorative } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { Icon } from '../../theme/Icon';
import { useTheme } from '../../theme/ThemeProvider';
import { useSteady } from '../../theme/useSteady';

/**
 * The heart of a double tap: it swells where the finger was, rests for a moment, then flies to the heart at the side
 * of the page and becomes it. Under Reduce Motion it stands where the finger was and is gone.
 */

const HEART = 104;
/** The whole flight, and the shares of it in which the heart has grown, has rested and has landed. */
const FLIGHT_MS = 620;
const GROWN = 0.24;
const SETTLED = 0.34;
const LEAVES = 0.5;
/** How large it lands: as the glyph it becomes. */
const LANDS = 30 / HEART;

export interface LikeFlightRef {
  fly: (from: { x: number; y: number }, to: { x: number; y: number }) => void;
}

export function LikeFlight({ ref, onLanded }: { ref: Ref<LikeFlightRef>; onLanded: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const at = useSharedValue(1);
  const from = useSharedValue({ x: 0, y: 0 });
  const to = useSharedValue({ x: 0, y: 0 });
  /** Leans to one side and then the other, so two hearts in a row are not the same. */
  const lean = useSharedValue(1);
  const [flying, setFlying] = useState(false);
  const flights = useRef(0);
  const landed = useSteady((flight: number) => {
    if (flight !== flights.current) return;
    setFlying(false);
    onLanded();
  });
  useImperativeHandle(ref, () => ({
    fly: (start, end) => {
      flights.current += 1;
      const flight = flights.current;
      from.set(start);
      to.set(reduce ? start : end);
      lean.set(flight % 2 === 0 ? 1 : -1);
      setFlying(true);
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
    const size = interpolate(p, [0, GROWN, SETTLED, LEAVES, 1], [0.3, 1.12, 1, 1, LANDS], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p, [0, 0.08, 0.96, 1], [0.35, 1, 1, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: from.get().x + (to.get().x - from.get().x) * across - HEART / 2 },
        { translateY: from.get().y + (to.get().y - from.get().y) * down - HEART / 2 },
        { rotate: `${interpolate(p, [0, GROWN, LEAVES], [16, 10, 0], Extrapolation.CLAMP) * lean.get()}deg` },
        { scale: size },
      ],
    };
  });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" {...decorative()}>
      {flying ? (
        <Moving.View style={[styles.heart, moves]} testID="like-flight">
          <Icon name="heart-fill" size={HEART} color={colors.like} />
        </Moving.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ heart: { position: 'absolute', left: 0, top: 0, width: HEART, height: HEART } });
