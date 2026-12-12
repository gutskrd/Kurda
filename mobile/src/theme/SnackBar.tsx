import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenReaderAnswer } from '../a11y/useScreenReader';
import { useCurrentRoute } from '../navigation/currentRoute';
import { useFootRoomTaken } from '../navigation/footRoom';
import { useTabBarRoom } from '../navigation/tabBarLayout';
import { TABS } from '../navigation/tabs';
import { useDirection } from '../reports/direction';
import { timing } from './animate';
import { Icon } from './Icon';
import { duration } from './motion';
import { heldDim } from './MotionParts';
import { Pressable } from './Pressable';
import { onSnack, type Snack } from './snack';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { radii, spacing, typography } from './tokens';

/** How long a snack stays: longer when it offers a next step, so there is time to reach Undo, and much longer while a screen reader is on. */
export const SNACK_MS = 3000;
export const SNACK_ACTION_MS = 6000;
const SNACK_READER_MS = 10_000;

/** The air between the tab bar (or the screen's foot) and the snack. */
const GAP = 12;

/**
 * The one snack showing (theme/snack.ts), as a slim card just above the tab bar, or above the screen's foot where there
 * is none. A new snack takes the place of the one showing, so quick taps never pile cards up. It leaves by itself unless
 * a finger rests on it, is read out as it comes, and only fades under Reduce Motion. Mounted once after the navigator.
 */
export function SnackBar(): React.JSX.Element | null {
  const [snack, setSnack] = useState<{ id: number; snack: Snack } | null>(null);
  const next = useRef(0);

  useEffect(
    () =>
      onSnack((incoming) => {
        next.current += 1;
        setSnack({ id: next.current, snack: incoming });
        // Android reads the live region as it appears; iOS needs telling.
        if (Platform.OS !== 'android') AccessibilityInfo.announceForAccessibility?.(incoming.text);
      }),
    [],
  );

  const gone = useCallback((id: number) => setSnack((now) => (now?.id === id ? null : now)), []);
  if (!snack) return null;
  return <SnackCard key={snack.id} snack={snack.snack} onGone={() => gone(snack.id)} />;
}

function SnackCard({ snack, onGone }: { snack: Snack; onGone: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const route = useCurrentRoute();
  const barRoom = useTabBarRoom();
  const footRoom = useFootRoomTaken();
  const reduce = useReducedMotion();
  const reader = useScreenReaderAnswer();
  const [touching, setTouching] = useState(false);
  const shown = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);

  useEffect(() => {
    const run = timing(shown, 1, duration.base);
    run.start();
    return () => run.stop();
  }, [shown]);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    timing(shown, 0, duration.base).start(() => onGone());
  }, [shown, onGone]);

  useEffect(() => {
    if (touching) return;
    const id = setTimeout(leave, reader ? SNACK_READER_MS : snack.action ? SNACK_ACTION_MS : SNACK_MS);
    return () => clearTimeout(id);
  }, [touching, reader, snack.action, leave]);

  const onTab = TABS.some((tab) => tab.name === route.name);
  const bottom = (onTab ? barRoom + footRoom : insets.bottom) + GAP;
  const rise = reduce ? 0 : shown.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  return (
    <Animated.View style={[styles.wrap, { bottom, opacity: shown, transform: [{ translateY: rise }] }]} pointerEvents="box-none" testID="snack">
      <View
        accessibilityLiveRegion="polite"
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
        style={[styles.card, { flexDirection: dir.row, backgroundColor: colors.surfaceRaised, borderColor: colors.separator, shadowColor: colors.softShadow }]}
      >
        {snack.icon ? <Icon name={snack.icon} size={20} /> : null}
        <Text style={[styles.text, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
          {snack.text}
        </Text>
        {snack.action ? (
          <Pressable
            onPress={() => {
              snack.action?.onPress();
              leave();
            }}
            accessibilityRole="button"
            accessibilityLabel={snack.action.label}
            hitSlop={8}
            style={({ pressed }) => [styles.action, pressed && heldDim]}
            testID="snack-action"
          >
            <Text style={[styles.actionText, { color: colors.accentText }]}>{snack.action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center', zIndex: 105 },
  card: {
    alignSelf: 'stretch',
    maxWidth: 420,
    minHeight: 48,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  text: { flex: 1, fontSize: typography.sizes.text - 2, lineHeight: 20, fontWeight: typography.weights.medium },
  action: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.xs },
  actionText: { fontSize: typography.sizes.text - 2, fontWeight: typography.weights.semibold },
});
