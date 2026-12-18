import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { GIFT_MOMENT_MS, giftGlow, giftRaysPath, type GiftMomentLook } from '@kurda/shared';

/**
 * The light behind a gift as it is opened (shared gift-moment.ts): a round glow in the gift's own colour and a ring of
 * light rays turning slowly behind it. The rays are one path, turned by a transform on
 * the native driver, so nothing is drawn again as they move; `lit` brings them up to full as the gift comes out, and
 * `still` (Reduce Motion) keeps everything where it is. Decorative: the words beside it say what happened.
 */
export function GiftLight({
  sku,
  look,
  art,
  lit,
  still,
  glow: colour,
  children,
}: {
  sku: string;
  look: GiftMomentLook;
  /** the picture's size in the middle, in points */
  art: number;
  lit: boolean;
  still: boolean;
  /** the light's colour, where it is not the gift's own (a bundle's) */
  glow?: string;
  children: ReactNode;
}): React.JSX.Element {
  const { width } = useWindowDimensions();
  const glow = colour ?? giftGlow(sku);
  const size = Math.round(art * look.halo);
  const raysSize = Math.min(width, 600);
  const rays = useMemo(() => giftRaysPath(look.rays, look.reach), [look.rays, look.reach]);
  const spin = useRef(new Animated.Value(0)).current;
  const up = useRef(new Animated.Value(lit ? 1 : 0)).current;

  // One slow turn after another, for as long as the moment is up.
  useEffect(() => {
    if (still) return;
    const turning = Animated.loop(Animated.timing(spin, { toValue: 1, duration: look.turnMs, easing: Easing.linear, useNativeDriver: true }));
    turning.start();
    return () => turning.stop();
  }, [still, look.turnMs, spin]);

  useEffect(() => {
    if (still) {
      up.setValue(lit ? 1 : 0);
      return;
    }
    const rise = Animated.timing(up, { toValue: lit ? 1 : 0, duration: GIFT_MOMENT_MS.raysIn, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    rise.start();
    return () => rise.stop();
  }, [lit, still, up]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const opacity = up.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const scale = up.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] });
  // ids of their own, since two lights can be up at once (a gift sent while one is open)
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rayId = `gift-rays-${uid}`;
  const glowId = `gift-glow-${uid}`;

  return (
    <View style={[styles.light, { width: size, height: size }]} testID="gift-light">
      <View style={styles.layer} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={{ width: raysSize, height: raysSize, opacity, transform: [{ rotate }, { scale }] }} testID="gift-rays">
          <Svg width={raysSize} height={raysSize} viewBox="-100 -100 200 200">
            <Defs>
              <RadialGradient id={rayId} cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
                <Stop offset="0.1" stopColor={glow} stopOpacity={look.rayStrength} />
                <Stop offset="1" stopColor={glow} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Path d={rays} fill={`url(#${rayId})`} />
          </Svg>
        </Animated.View>
      </View>
      <View style={styles.layer} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={glow} stopOpacity={look.glow} />
              <Stop offset="0.55" stopColor={glow} stopOpacity={look.glow * 0.45} />
              <Stop offset="1" stopColor={glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${glowId})`} />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
