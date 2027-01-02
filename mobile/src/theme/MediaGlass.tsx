import { Animated, StyleSheet, View } from 'react-native';
import { GlassView } from 'expo-glass-effect';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { ANDROID_LENS, AndroidGlass } from '../../modules/hevalo-glass';
import { usePressScale } from './animate';
import { clearGlass } from './ClearGlass';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from './Icon';
import { SYSTEM_GLASS } from './LiquidGlass';
import { heldDim } from './MotionParts';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { fontScaleCap, radii, spacing, typography } from './tokens';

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
        <DarkGlass height={size} />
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

/** What such a control is filled with; its ends are round. */
function DarkGlass({ height }: { height: number }): React.JSX.Element {
  if (SYSTEM_GLASS) {
    // Clear glass over a white picture would lose the white sign on it, so it is stained with the veil.
    const stain = clearGlass() ? ON_MEDIA.veil : undefined;
    return <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor={stain} isInteractive pointerEvents="none" style={[StyleSheet.absoluteFill, styles.round]} />;
  }
  if (ANDROID_LENS && AndroidGlass) return <AndroidGlass radius={height / 2} dark pointerEvents="none" style={[StyleSheet.absoluteFill, styles.round]} />;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.round, styles.veil]} />;
}

/** A field over a picture before it is written in, as wide as its row leaves it: a tap opens the real one. */
export function MediaGlassField({ words, height, onPress, testID }: { words: string; height: number; onPress: () => void; testID?: string }): React.JSX.Element {
  const dir = useDirection();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={words} reach="open" testID={testID} style={({ pressed }) => [styles.field, { height }, pressed && heldDim]}>
      <DarkGlass height={height} />
      <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} style={[styles.fieldText, dir.text]}>
        {words}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { borderRadius: radii.pill },
  field: { justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radii.pill, overflow: 'hidden' },
  fieldText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text },
  centre: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  veil: { backgroundColor: ON_MEDIA.veil, borderWidth: 1, borderColor: ON_MEDIA.rim },
  figure: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  off: { opacity: 0.5 },
});
