import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { useFootStyle } from '../navigation/footStack';
import { useDirection } from '../reports/direction';
import { Banner } from './Banner';
import { Icon } from './Icon';
import { heldDim } from './MotionParts';
import { Pressable } from './Pressable';
import { OverSheets } from './OverSheets';
import { onSnack, type Snack } from './snack';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { spacing, typography } from './tokens';

/** How long a snack stays: longer when it offers a next step, so there is time to reach Undo (theme/Banner.tsx keeps it longer under a screen reader). */
export const SNACK_MS = 3000;
export const SNACK_ACTION_MS = 6000;

/**
 * The one snack showing (theme/snack.ts), as the notices' own card in the column at the foot of the screen
 * (navigation/footStack.ts), above any notice there. A new snack takes the place of the one showing, so quick taps never
 * pile cards up. It leaves by itself unless a finger rests on it, goes sooner when flicked down, and is read out as it
 * comes. Mounted once after the navigator.
 */
export function SnackBar(): React.JSX.Element | null {
  const [snack, setSnack] = useState<{ id: number; snack: Snack } | null>(null);
  const [height, setHeight] = useState(0);
  const place = useFootStyle('snack', snack ? height : 0);
  const next = useRef(0);
  const showing = useRef<{ id: number; snack: Snack } | null>(null);

  useEffect(
    () =>
      onSnack((incoming) => {
        next.current += 1;
        const before = showing.current;
        showing.current = { id: next.current, snack: incoming };
        setSnack(showing.current);
        before?.snack.onGone?.();
        // Android reads the live region as it appears; iOS needs telling.
        if (Platform.OS !== 'android') AccessibilityInfo.announceForAccessibility?.(incoming.text);
      }),
    [],
  );

  const gone = useCallback((id: number) => {
    const now = showing.current;
    if (now?.id !== id) return;
    showing.current = null;
    setSnack(null);
    now.snack.onGone?.();
  }, []);
  if (!snack) return null;
  return (
    <OverSheets>
      <Animated.View pointerEvents="box-none" onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))} style={[styles.wrap, place]}>
        <Banner key={snack.id} stayMs={snack.snack.action ? SNACK_ACTION_MS : SNACK_MS} onGone={() => gone(snack.id)} testID="snack">
          {(leave) => <SnackRow snack={snack.snack} leave={leave} />}
        </Banner>
      </Animated.View>
    </OverSheets>
  );
}

function SnackRow({ snack, leave }: { snack: Snack; leave: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.row, { flexDirection: dir.row }]}>
      {snack.icon ? <Icon name={snack.icon} size={20} grows /> : null}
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
          style={({ pressed }) => [styles.action, pressed && heldDim]}
          testID="snack-action"
        >
          <Text style={[styles.actionText, { color: colors.accentText }]}>{snack.action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center', zIndex: 105 },
  row: { minHeight: 52, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.md },
  text: { flex: 1, fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.medium },
  action: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.xs },
  actionText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
