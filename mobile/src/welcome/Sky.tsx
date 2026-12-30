import { Animated, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { usePageSize } from '../theme/pageWidth';
import { useWorld } from './world';

/** The evening before the swipe: a low red sky darkening to night at the foot. */
const DUSK = ['#c2563c', '#a63a2c', '#6e2620', '#2d1514', '#0f0a0b'] as const;
const DUSK_AT = [0, 0.22, 0.48, 0.74, 1] as const;
/** After it: blue high up, through gold and red, to the same night below, as the sun has climbed. */
const DAY = ['#7fb0e6', '#b9b6c8', '#eaa071', '#d8673f', '#a83a28', '#5c201b', '#1d0f0f', '#0d0909'] as const;
const DAY_AT = [0, 0.07, 0.16, 0.3, 0.46, 0.66, 0.86, 1] as const;

/** The sun's glow: wider than the screen, half its own height showing above the foot at first. */
const SUN = { w: 520, h: 300 } as const;

/**
 * The sky behind the whole welcome, drawn once: the dusk, the day that comes up over it as the sun climbs out of the
 * foot of the screen and grows pale in the sky, as the world's `day`, `sun` and `glow` say.
 */
export function Sky(): React.JSX.Element {
  const world = useWorld();
  const { width, height } = usePageSize();
  const low = height - SUN.h * 0.18;
  const climb = world.sun.interpolate({ inputRange: [0, 1], outputRange: [0, -(low + SUN.h * 0.2)] });
  const grow = world.sun.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={DUSK} locations={DUSK_AT} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: world.day }]}>
        <LinearGradient colors={DAY} locations={DAY_AT} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          left: (width - SUN.w) / 2,
          top: low,
          width: SUN.w,
          height: SUN.h,
          opacity: world.glow,
          transform: [{ translateY: climb }, { scale: Animated.multiply(grow, world.breath) }],
        }}
      >
        <Svg width={SUN.w} height={SUN.h}>
          <Defs>
            <RadialGradient id="sunGlow" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor="#ffecaa" stopOpacity={0.95} />
              <Stop offset="0.18" stopColor="#ffc45c" stopOpacity={0.85} />
              <Stop offset="0.38" stopColor="#f48c34" stopOpacity={0.55} />
              <Stop offset="0.6" stopColor="#d65428" stopOpacity={0.2} />
              <Stop offset="0.72" stopColor="#d65428" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={SUN.w / 2} cy={SUN.h / 2} rx={SUN.w / 2} ry={SUN.h / 2} fill="url(#sunGlow)" />
        </Svg>
      </Animated.View>
    </View>
  );
}
