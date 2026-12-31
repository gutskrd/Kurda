import { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { timing } from './animate';
import { Icon, type IconName } from './Icon';
import { duration } from './motion';
import { useAnimated } from './useAnimated';

/**
 * Two icons in one place that trade softly, so a change of state (copied, playing) reads as one icon turning into the
 * other rather than a hard cut: the leaving one fades and shrinks as the other grows in. Under Reduce Motion they simply
 * trade. Both are drawn in the same box, so the button never changes size.
 */
export function IconSwap({ swapped, from, to, size, color }: { swapped: boolean; from: IconName; to: IconName; size: number; color: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const t = useAnimated(swapped ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      t.setValue(swapped ? 1 : 0);
      return;
    }
    const run = timing(t, swapped ? 1 : 0, duration.base);
    run.start();
    return () => run.stop();
  }, [swapped, reduce, t]);
  const face = (shown: Animated.AnimatedInterpolation<number>) => ({
    opacity: shown,
    transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [AWAY, 1] }) }],
  });
  return (
    <View style={{ width: size, height: size }} testID="icon-swap" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, face(t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }))]}>
        <Icon name={from} size={size} color={color} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, face(t.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }))]}>
        <Icon name={to} size={size} color={color} />
      </Animated.View>
    </View>
  );
}

/** How small the leaving icon gets before it is gone. */
const AWAY = 0.6;
