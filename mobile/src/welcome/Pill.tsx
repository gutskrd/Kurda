import { type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useDirection } from '../reports/direction';
import { springTo } from '../theme/animate';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { fontScaleCap } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';

/** The welcome's main words on white, in a deep green that reads at a glance against it. */
export const PILL_INK = '#17763c';

/**
 * A button of the welcome: a full-width pill, white for the way on and clear glass for the others, giving a little
 * under the finger and springing back. The way on is felt as a light tap; `felt` turns that off where the screen buzzes
 * for the moment itself.
 */
export function Pill({
  label,
  onPress,
  tone = 'white',
  busy = false,
  disabled = false,
  felt = tone === 'white',
  mark,
  height = PILL_HEIGHT,
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  tone?: 'white' | 'glass' | 'dark';
  busy?: boolean;
  disabled?: boolean;
  felt?: boolean;
  /** Another company's mark before the words, in its own colours. */
  mark?: ReactNode;
  /** Lower than the way on, for a row of alike choices such as the ways to sign in. */
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}): React.JSX.Element {
  const dir = useDirection();
  const reduce = useReducedMotion();
  const press = useAnimated(1);
  const still = disabled || busy;
  // A white way on that cannot be taken yet turns to clear glass with dimmed words, so it never reads as half lit.
  const quiet = disabled && tone === 'white';
  const ink = quiet ? QUIET_INK : tone === 'white' ? PILL_INK : '#FFFFFF';
  return (
    <Pressable
      onPress={() => {
        if (still) return;
        if (felt) haptic('tap');
        onPress();
      }}
      onPressIn={() => {
        if (reduce || still) return;
        Animated.timing(press, { toValue: 0.965, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      }}
      onPressOut={() => {
        if (!reduce) springTo(press, 1, 'bouncy').start();
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled: still, busy }}
      accessibilityLabel={label}
      style={style}
      testID={testID}
    >
      <Animated.View
        style={[styles.pill, quiet ? TONES.glass : TONES[tone], { height, borderRadius: height / 2, opacity: disabled && !quiet ? 0.45 : 1, transform: [{ scale: press }] }]}
      >
        {busy ? (
          <ActivityIndicator color={ink} />
        ) : (
          <View style={[styles.row, { flexDirection: dir.row }]}>
            {mark}
            <Text style={[styles.label, { color: ink }]} maxFontSizeMultiplier={fontScaleCap.heading} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {label}
            </Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

/** A waiting way on's words, white dimmed on the sky's dark ground. */
const QUIET_INK = 'rgba(255,255,255,0.55)';

/** Every pill is as tall as iOS's full-width main buttons. */
export const PILL_HEIGHT = 50;

const TONES: Record<'white' | 'glass' | 'dark', ViewStyle> = {
  white: { backgroundColor: '#FFFFFF', boxShadow: '0 6px 24px rgba(0,0,0,0.25)' },
  glass: { backgroundColor: 'rgba(255,255,255,0.12)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' },
  // Google's own dark surface and edge, as its brand allows on a dark page.
  dark: { backgroundColor: '#131314', boxShadow: 'inset 0 0 0 1px #8E918F' },
};

const styles = StyleSheet.create({
  pill: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { flexShrink: 1, fontSize: 16, fontWeight: '600', letterSpacing: -0.1 },
});
