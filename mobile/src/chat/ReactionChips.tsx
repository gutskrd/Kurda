import { useEffect, useEffectEvent, useRef } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { MessageReaction, MessageReactionCount } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { formatCompact, formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { springTo } from '../theme/animate';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { reactionLabel } from './messageOptions';

/** A chip's drawn height, and the narrowest one (a lone emoji). */
export const CHIP_HEIGHT = 30;
const CHIP_MIN_WIDTH = 40;
const CHIP_GAP = spacing.xs;

/**
 * The reactions under a chat message, as on the website: one chip per emoji with how many put it there, the reader's
 * own drawn as chosen. Tapping a chip puts that reaction on or takes the reader's own off; where the reader cannot
 * react the chips are only shown. A chip that arrives while the thread is open springs in; the ones a thread opens
 * with are simply there.
 */
export function ReactionChips({
  reactions,
  onToggle,
  style,
}: {
  reactions: readonly MessageReactionCount[] | undefined;
  onToggle?: (emoji: MessageReaction) => void;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  // The chips drawn at first, which do not spring in.
  const opening = useRef(new Set((reactions ?? []).map((r) => r.emoji)));
  if (!reactions || reactions.length === 0) return null;
  const mine = reactions.find((r) => r.mine)?.emoji ?? null;
  return (
    <View style={[styles.row, { flexDirection: dir.row }, style]} testID="reaction-chips">
      <ReachGroup gap={CHIP_GAP}>
        {reactions.map((r) => {
          const count = formatNumber(r.count, locale);
          const chip: ViewStyle = { backgroundColor: colors.panel, borderColor: r.mine ? colors.chosenEdge : colors.glassBorder };
          const face = (
            <>
              {/* The chosen ground over a solid one, so the bubble the chip overlaps never shows through. */}
              {r.mine ? <View style={[StyleSheet.absoluteFill, styles.chosen, { backgroundColor: colors.chosenFill }]} /> : null}
              <Text style={styles.emoji} allowFontScaling={false}>
                {r.emoji}
              </Text>
              {r.count > 1 ? <Text style={[styles.count, { color: r.mine ? colors.chosenInk : colors.textSecondary }]}>{formatCompact(r.count, locale)}</Text> : null}
            </>
          );
          // Read as the emoji and its whole count; whether it is the reader's own is its selected state.
          const label = `${r.emoji} ${count}`;
          return (
            <ChipIn key={r.emoji} spring={!opening.current.has(r.emoji)}>
              {onToggle ? (
                <Pressable
                  onPress={() => {
                    haptic('select');
                    onToggle(r.emoji);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityHint={reactionLabel(t, r.emoji, mine)}
                  accessibilityState={{ selected: r.mine }}
                  reachSize={{ width: CHIP_MIN_WIDTH, height: CHIP_HEIGHT }}
                  testID={`reaction-${r.emoji}`}
                  style={({ pressed }) => [styles.chip, { flexDirection: dir.row, shadowColor: colors.softShadow }, chip, pressed && styles.pressed]}
                >
                  {face}
                </Pressable>
              ) : (
                <View
                  accessible
                  accessibilityLabel={label}
                  accessibilityState={{ selected: r.mine }}
                  testID={`reaction-${r.emoji}`}
                  style={[styles.chip, { flexDirection: dir.row, shadowColor: colors.softShadow }, chip]}
                >
                  {face}
                </View>
              )}
            </ChipIn>
          );
        })}
      </ReachGroup>
    </View>
  );
}

/** A chip that springs up from small as it arrives; under Reduce Motion, and for the chips a thread opens with, it is simply there. */
function ChipIn({ spring, children }: { spring: boolean; children: React.ReactNode }): React.JSX.Element {
  const reduce = useReducedMotion();
  const play = spring && !reduce;
  const p = useRef(new Animated.Value(play ? 0 : 1)).current;
  const arrive = useEffectEvent(() => {
    if (!play) return;
    const run = springTo(p, 1, 'release');
    run.start();
    return () => run.stop();
  });
  // Once, as the chip arrives.
  useEffect(() => arrive(), []);
  return (
    <Animated.View style={{ opacity: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexWrap: 'wrap', gap: CHIP_GAP },
  // A small floating pill: a hairline edge and a soft shadow lift it off the bubble it overlaps.
  chip: {
    minWidth: CHIP_MIN_WIDTH,
    minHeight: CHIP_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  chosen: { borderRadius: radii.pill },
  pressed: { transform: [{ scale: 0.94 }] },
  emoji: { fontSize: typography.sizes.text, lineHeight: 22 },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
