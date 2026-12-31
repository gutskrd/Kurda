import { useEffect, useMemo } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { TIPS_BULB_ON, tipsBulbSvg } from '@kurda/shared';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useTheme } from '../../theme/ThemeProvider';
import { useAnimated } from '../../theme/useAnimated';

/** The bulb's drawn size in the lesson's bar, beside hearts of `BAR_HEART`: a bulb is narrower, so it is drawn taller. */
export const BAR_BULB = 34;

/**
 * The lesson's tips as a glass bulb lit warm from within (shared art/tips-bulb.ts), standing beside the hearts as one
 * of them, and again by "Why?" after a miss. Its light comes on once as it appears, catching and dipping as a filament does; under Reduce Motion it
 * is simply lit. Decorative: the button around it carries the name.
 */
export function TipsBulb({ size = BAR_BULB }: { size?: number }): React.JSX.Element {
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const dark = scheme === 'dark';
  const xml = useMemo(
    () => ({
      glow: tipsBulbSvg({ part: 'glow', size, dark }),
      bulb: tipsBulbSvg({ part: 'bulb', size, dark }),
      light: tipsBulbSvg({ part: 'light', size, dark }),
    }),
    [size, dark],
  );
  const on = useAnimated(reduce ? 1 : 0);

  useEffect(() => {
    // Asked for less motion, an answer that may come a moment after the bulb appears, it is simply lit.
    if (reduce) {
      on.stopAnimation();
      on.setValue(1);
      return;
    }
    const run = Animated.timing(on, { toValue: 1, duration: TIPS_BULB_ON.ms, delay: TIPS_BULB_ON.delayMs, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
    // Once, as it appears.
  }, [reduce, on]);

  const lit = useMemo(() => on.interpolate({ inputRange: [...TIPS_BULB_ON.at], outputRange: [...TIPS_BULB_ON.light] }), [on]);
  return (
    <View style={{ width: size, height: size }} pointerEvents="none" aria-hidden testID="tips-bulb">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: lit }]}>
        <SvgXml xml={xml.glow} width={size} height={size} />
      </Animated.View>
      <View style={StyleSheet.absoluteFill}>
        <SvgXml xml={xml.bulb} width={size} height={size} />
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: lit }]}>
        <SvgXml xml={xml.light} width={size} height={size} />
      </Animated.View>
    </View>
  );
}
