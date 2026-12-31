import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { FaceRound } from '../roj/FaceRound';
import { springTo, timing } from '../theme/animate';
import { useAnimated } from '../theme/useAnimated';
import type { Mine } from './usePostEngagement';

/** A reaction that has just been given, and how many before it on this post, which sets each one off. */
export interface Bloomed {
  n: number;
  mine: Mine;
}

const SIZE = 92;

/**
 * A reaction given to the post it stands over: it grows past its size, settles and fades in about two thirds of a
 * second. Under Reduce Motion it only fades.
 */
export function Bloom({ of, children }: { of: Bloomed | null; children: React.ReactNode }): React.JSX.Element {
  const reduce = useReducedMotion();
  const scale = useAnimated(0);
  const opacity = useAnimated(0);
  const n = of?.n ?? 0;
  const seen = useRef(n);
  useEffect(() => {
    if (n === seen.current) return;
    seen.current = n;
    scale.setValue(reduce ? 1 : 0.3);
    opacity.setValue(1);
    const grow = reduce ? Animated.delay(0) : springTo(scale, 1, 'bouncy');
    Animated.sequence([grow, Animated.delay(320), timing(opacity, 0, 220)]).start();
  }, [n, reduce, scale, opacity]);
  return (
    <View>
      {children}
      <View pointerEvents="none" style={styles.layer} {...decorative()}>
        <Animated.View style={{ opacity, transform: [{ scale }] }}>{of ? <FaceRound mark={of.mine.mark} face={of.mine.face} size={SIZE} ground="none" /> : null}</Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' } });
