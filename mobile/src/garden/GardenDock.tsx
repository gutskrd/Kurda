/**
 * The dock under the garden's picture: one centred row of round buttons, each with its word beneath, for what the
 * garden does besides a tap on the hill. A count rides on a button as a badge, a button that cannot be pressed yet
 * says why when pressed, and whatever the next step is done with glows gently (`NextGlow`), still under Reduce Motion.
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { PULSE_MS, pressedDim } from '../theme/motion';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { WhyBubble } from '../theme/WhyBubble';
import { fitted, fontScaleCap, radii, spacing, typography } from '../theme/tokens';

/** A button's round face and its glyph, the widest a button's column grows, and the gap between columns. */
const FACE = 52;
const GLYPH = 26;
const COLUMN_MOST = 84;
const GAP = spacing.xs;
/** The word under a button and the count on its badge: the reading size, shrunk to fit a column that cannot grow. */
const LABEL_FIT = 0.76;
const BADGE_FIT = 0.7;
/** How far a long word may shrink further before it is cut. */
const LABEL_SHRINK = 0.7;

/** One button of the dock. */
export interface DockButton {
  key: string;
  icon: IconName;
  /** the short word under it */
  label: string;
  /** what a screen reader calls it, where the word under it is shorter than what it does */
  name?: string;
  badge?: string;
  busy?: boolean;
  disabled?: boolean;
  /** why it cannot be pressed yet: a press shows it, and a screen reader hears it as the hint */
  whyDisabled?: string;
  /** the next step is done with it */
  next?: boolean;
  onPress: () => void;
  testID: string;
}

export function GardenDock({ buttons }: { buttons: readonly DockButton[] }): React.JSX.Element {
  const dir = useDirection();
  return (
    <ReachGroup gap={GAP}>
      <View style={[styles.dock, { flexDirection: dir.row }]} testID="garden-dock">
        {buttons.map(({ key, ...button }) => (
          <Item key={key} {...button} />
        ))}
      </View>
    </ReachGroup>
  );
}

function Item({ icon, label, name, badge, busy = false, disabled = false, whyDisabled, next = false, onPress, testID }: Omit<DockButton, 'key'>): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const [asked, setAsked] = useState(0);
  // A reason keeps it in reach: a press then says why rather than doing nothing.
  const explains = disabled && !busy && Boolean(whyDisabled);
  return (
    <Pressable
      onPress={() => {
        if (busy) return;
        if (explains) {
          setAsked((n) => n + 1);
          return;
        }
        onPress();
      }}
      disabled={(disabled || busy) && !explains}
      accessibilityRole="button"
      accessibilityLabel={name ?? label}
      accessibilityHint={explains ? whyDisabled : undefined}
      accessibilityState={{ busy, disabled: disabled || busy }}
      reachSize={{ width: FACE, height: FACE }}
      style={({ pressed }) => [styles.item, { opacity: disabled && !busy ? 0.5 : pressed ? pressedDim : 1 }]}
      testID={testID}
    >
      <View style={styles.face}>
        {next ? <NextGlow style={styles.halo} /> : null}
        <View style={[styles.round, { backgroundColor: colors.surface }]}>
          {busy ? <ActivityIndicator color={colors.textPrimary} /> : <Icon name={icon} size={GLYPH} color={colors.textPrimary} />}
        </View>
        {badge ? (
          <View style={[styles.badge, dir.row === 'row-reverse' ? styles.badgeLeft : styles.badgeRight, { backgroundColor: colors.gold }]} testID={`${testID}-badge`}>
            <Text style={[styles.badgeText, { color: colors.textOnGold }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        style={[styles.label, { color: colors.textPrimary }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={LABEL_SHRINK}
        maxFontSizeMultiplier={fontScaleCap.fixedBox}
      >
        {label}
      </Text>
      {explains ? <WhyBubble text={whyDisabled ?? ''} shown={asked} /> : null}
    </Pressable>
  );
}

/** A soft glow behind what the next step is done with: the accent breathing in and out, still under Reduce Motion. */
export function NextGlow({ style }: { style: StyleProp<ViewStyle> }): React.JSX.Element {
  const { colors } = useTheme();
  const alive = useMotionAlive();
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!alive) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: PULSE_MS.breath, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: PULSE_MS.breath, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      glow.setValue(0);
    };
  }, [alive, glow]);
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        style,
        {
          backgroundColor: colors.accent,
          opacity: alive ? glow.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.4] }) : 0.28,
          transform: [{ scale: alive ? glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) : 1 }],
        },
      ]}
      testID="garden-next-glow"
    />
  );
}

const styles = StyleSheet.create({
  dock: { justifyContent: 'center', gap: GAP },
  item: { flex: 1, maxWidth: COLUMN_MOST, alignItems: 'center', gap: spacing.xs },
  face: { width: FACE, height: FACE },
  round: { width: FACE, height: FACE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', top: -spacing.sm, bottom: -spacing.sm, left: -spacing.sm, right: -spacing.sm, borderRadius: radii.pill },
  badge: { position: 'absolute', top: -spacing.xs, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  badgeRight: { right: -spacing.sm },
  badgeLeft: { left: -spacing.sm },
  badgeText: { fontSize: fitted(typography.sizes.text, BADGE_FIT), fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  label: { fontSize: fitted(typography.sizes.text, LABEL_FIT), fontWeight: typography.weights.semibold, textAlign: 'center' },
});
