import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, Switch, View, type StyleProp, type SwitchProps, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { MIN_REACH } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useDirection } from '../reports/direction';
import { springTo, timing } from './animate';
import { duration, pressedDim } from './motion';
import { Pressable } from './Pressable';
import { useTheme } from './ThemeProvider';
import { spacing, typography } from './tokens';

/**
 * The switch, in the app's colours (see `switchOn` in palette.ts). iOS keeps its own, whose knob already springs and
 * stretches under the finger and ticks as it flips. On Android it is drawn here to do the same (`SpringSwitch`), with a
 * light haptic as it flips; the website build keeps the platform control.
 */
export function Toggle({ onValueChange, ...rest }: SwitchProps): React.JSX.Element {
  const { colors } = useTheme();
  const { flip } = useDirection();
  const onThumb = onKnob(colors.switchOnThumb, colors.scheme);
  if (Platform.OS === 'android') {
    return (
      <SpringSwitch
        value={Boolean(rest.value)}
        disabled={rest.disabled ?? undefined}
        onValueChange={onValueChange ?? undefined}
        accessibilityLabel={rest.accessibilityLabel}
        testID={rest.testID}
        style={rest.style as StyleProp<ViewStyle>}
      />
    );
  }
  return (
    <Switch
      thumbColor={rest.value ? onThumb : colors.switchOffThumb}
      trackColor={{ true: colors.switchOn, false: colors.switchOff }}
      // iOS paints an off switch's track from this, not from trackColor.
      ios_backgroundColor={colors.switchOff}
      // react-native-web takes an on switch's knob colour from its own prop (teal when omitted).
      {...({ activeThumbColor: onThumb } as object)}
      {...rest}
      // The platform switch never mirrors by itself (the app keeps platform right to left off), so in a right-to-left
      // language it is turned over to switch on toward the reading side.
      style={flip ? [flip, rest.style] : rest.style}
      onValueChange={(next) => {
        // iOS's switch already ticks as it flips; a second haptic would double the moment.
        if (Platform.OS !== 'ios') haptic('select');
        onValueChange?.(next);
      }}
    />
  );
}

/** The drawn switch's size: a track a little under a fingertip, and the knob inside it. */
const TRACK_W = 50;
const TRACK_H = 30;
const KNOB = 24;
const KNOB_PAD = (TRACK_H - KNOB) / 2;
const TRAVEL = TRACK_W - KNOB - KNOB_PAD * 2;
/** How much wider the knob grows under a finger, as a drop pressed flat. */
const STRETCH = 1.25;

/**
 * A switch whose knob slides over on a spring that runs a touch past its place and settles, and stretches while a
 * finger is on it, the way it leans toward where it will go. Its track fills with the accent as it goes. Under Reduce
 * Motion the knob simply moves, without the bounce or the stretch.
 */
export function SpringSwitch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  testID,
  style,
}: {
  value: boolean;
  onValueChange?: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const at = useRef(new Animated.Value(value ? 1 : 0)).current;
  const held = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    at.stopAnimation();
    if (reduce) timing(at, value ? 1 : 0, duration.quick).start();
    else springTo(at, value ? 1 : 0, 'release').start();
  }, [value, reduce, at]);
  const hold = (down: boolean): void => {
    if (reduce || disabled) return;
    springTo(held, down ? 1 : 0, 'chrome').start();
  };
  const travel = dir.rtl ? -TRAVEL : TRAVEL;
  return (
    <Pressable
      onPress={() => {
        haptic('select');
        onValueChange?.(!value);
      }}
      onPressIn={() => hold(true)}
      onPressOut={() => hold(false)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      testID={testID}
      style={[styles.track, { backgroundColor: colors.switchOff, flexDirection: dir.row }, disabled && styles.disabled, style]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.trackFill, { backgroundColor: colors.switchOn, opacity: at.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.knob,
          {
            backgroundColor: value ? onKnob(colors.switchOnThumb, colors.scheme) : colors.switchOffThumb,
            // Stretched toward where it is going: from its start edge when off, from its far edge when on.
            transformOrigin: value !== dir.rtl ? 'right center' : 'left center',
            transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) }, { scaleX: held.interpolate({ inputRange: [0, 1], outputRange: [1, STRETCH] }) }],
          },
        ]}
      />
    </Pressable>
  );
}

/**
 * An on switch's knob colour. On iOS the knob sits inside the track, so in dark mode it is dark on the pale track.
 * Android and the web draw it larger than the track, over the page, where a dark knob would vanish on a dark page, so
 * there it is white.
 */
function onKnob(knob: string, scheme: 'light' | 'dark'): string {
  return Platform.OS === 'ios' || scheme === 'light' ? knob : '#FFFFFF';
}

interface ToggleRowProps {
  /** What it turns on: the switch's screen-reader name, and the row's text unless `children` draws its own. */
  label: string;
  /** What turning it on means, shown under the label and read after it. */
  hint?: string;
  value: boolean;
  onValueChange: (on: boolean) => void;
  disabled?: boolean;
  /** The row's own content in place of label and hint, with the switch after it; or a function given the switch to place itself. */
  children?: ReactNode | ((toggle: ReactNode) => ReactNode);
  /** The row's style; a function of `pressed` also controls how the row looks while held. */
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  testID?: string;
}

/**
 * A switch with its words where the whole row toggles it, since the words are the bigger target and a bare switch
 * (31 points) is below a fingertip; the row is at least `MIN_REACH` tall. The row is the one control: it speaks as a
 * switch with its state, and the inner switch is hidden from screen readers and takes no touches, so a tap flips the
 * value once (on the web a click would otherwise reach both). The haptic plays here on every platform, since a value
 * set from outside the system switch does not tick by itself.
 */
export function ToggleRow({ label, hint, value, onValueChange, disabled = false, children, style, testID }: ToggleRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const toggle = (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden focusable={false} style={styles.inert}>
      <Toggle value={value} disabled={disabled} />
    </View>
  );
  const placesToggle = typeof children === 'function';
  const content = placesToggle ? (
    children(toggle)
  ) : (
    <>
      {children ?? (
        <View style={styles.words}>
          <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{label}</Text>
          {hint ? <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{hint}</Text> : null}
        </View>
      )}
      {toggle}
    </>
  );
  return (
    <Pressable
      onPress={() => {
        haptic('select');
        onValueChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled }}
      // The same state under the name the web build reads.
      aria-checked={value}
      testID={testID}
      style={({ pressed }) => [
        // A row that places the switch itself brings its own layout and only needs the height.
        placesToggle ? styles.tall : [styles.row, { flexDirection: dir.row }],
        typeof style === 'function' ? style({ pressed }) : [style, pressed && styles.held],
        disabled && styles.disabled,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.md, minHeight: MIN_REACH },
  tall: { minHeight: MIN_REACH },
  words: { flex: 1, gap: 2 },
  label: { fontSize: typography.sizes.text },
  hint: { fontSize: typography.sizes.text, lineHeight: 21 },
  inert: { pointerEvents: 'none' },
  held: { opacity: pressedDim },
  disabled: { opacity: 0.45 },
  track: { width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, padding: KNOB_PAD, justifyContent: 'center' },
  trackFill: { borderRadius: TRACK_H / 2 },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
