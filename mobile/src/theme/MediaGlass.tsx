import { Animated, StyleSheet, View } from 'react-native';
import { GlassView } from 'expo-glass-effect';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { ANDROID_LENS, AndroidGlass } from '../../modules/hevalo-glass';
import { usePressScale } from './animate';
import { Icon, type IconName } from './Icon';
import { SYSTEM_GLASS } from './LiquidGlass';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { radii, typography } from './tokens';

/** White on the photo, whatever the theme, since what is under it is a picture rather than the page. */
export const ON_MEDIA = { ink: '#FFFFFF', veil: 'rgba(0,0,0,0.45)', rim: 'rgba(255,255,255,0.28)' } as const;

/**
 * A round control over a photo or the camera (close, flash, flip, play): the system's dark Liquid Glass on iOS 26,
 * which bends the picture under it and answers a touch; Hevalo's own dark glass on Android 13 and later; elsewhere a
 * dark veil with a line of light round its edge. Only for controls floating over a picture, never for the page itself.
 * It gives a little under the finger and springs back.
 */
export function MediaGlassButton({
  icon,
  figure,
  label,
  onPress,
  disabled = false,
  size = MIN_TOUCH_TARGET,
  iconSize = 22,
  testID,
}: {
  icon?: IconName;
  /** A short figure in place of the icon, such as how near a camera looks. */
  figure?: string;
  /** What it does, for screen readers. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
  iconSize?: number;
  testID?: string;
}): React.JSX.Element {
  const press = usePressScale(!disabled);
  const round = { width: size, height: size, borderRadius: radii.pill };
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      reach="open"
      testID={testID}
      style={[round, disabled && styles.off]}
    >
      <Animated.View style={[round, styles.centre, { transform: [{ scale: press.scale }] }]}>
        {SYSTEM_GLASS ? (
          <GlassView glassEffectStyle="regular" colorScheme="dark" isInteractive pointerEvents="none" style={[StyleSheet.absoluteFill, round]} />
        ) : ANDROID_LENS && AndroidGlass ? (
          <AndroidGlass radius={size / 2} dark pointerEvents="none" style={[StyleSheet.absoluteFill, round]} />
        ) : (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, round, styles.veil]} />
        )}
        {icon ? <Icon name={icon} size={iconSize} color={ON_MEDIA.ink} /> : null}
        {figure ? (
          <Text allowFontScaling={false} style={styles.figure}>
            {figure}
          </Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  veil: { backgroundColor: ON_MEDIA.veil, borderWidth: 1, borderColor: ON_MEDIA.rim },
  figure: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  off: { opacity: 0.5 },
});
