import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { Icon, type IconName } from '../theme/Icon';
import { WhyBubble } from '../theme/WhyBubble';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { radii, spacing, typography } from '../theme/tokens';
import { useDirection } from '../reports/direction';

/**
 * A price on a shop card, sitting on its picture's bottom edge, which is the way to buy it: the coin or gem and the
 * amount, in the accent while the purse covers it. While it does not, the pill is quieter and a press says how many
 * more are needed, as a disabled button's reason does. Another glyph in its place marks something not sold (a lock,
 * a keepsake's medal), whose press says why. The `line` look is the same button drawn as a plain line, for the second
 * price a narrow card has no room to show as a pill.
 */
export function PricePill({
  icon,
  amount,
  ready,
  busy = false,
  whyNot,
  onPress,
  look = 'pill',
  accessibilityLabel,
  testID,
}: {
  icon: IconName | null;
  /** The amount as read, or a word ("Free"); a glyph alone may have none. */
  amount?: string;
  /** The purse covers it, so a press goes on to buy. */
  ready: boolean;
  busy?: boolean;
  /** Said in a bubble when pressed while not ready. */
  whyNot?: string | null;
  /** Left out for a pill that only shows, or only explains. */
  onPress?: () => void;
  look?: 'pill' | 'line';
  accessibilityLabel: string;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const [asked, setAsked] = useState(0);
  const explains = !ready && !busy && Boolean(whyNot);
  const pill = look === 'pill';
  const ink = ready && pill ? colors.textOnAccent : ready ? colors.textPrimary : colors.textSecondary;
  const face = (
    <View
      style={[
        pill ? styles.pill : styles.line,
        { flexDirection: dir.row },
        pill && (ready ? { backgroundColor: colors.accent, borderColor: colors.accent } : { backgroundColor: colors.panel, borderColor: colors.separator }),
      ]}
    >
      <View style={[styles.words, { flexDirection: dir.row }, busy && styles.away]}>
        {/* The coin and the gem are pictures in their own colours; any other glyph takes the words' ink. */}
        {icon ? <Icon name={icon} size={GLYPH} color={ink} /> : null}
        {amount ? (
          <Text style={[styles.amount, { color: ink }]} numberOfLines={1}>
            {amount}
          </Text>
        ) : null}
      </View>
      {busy ? (
        <View style={styles.over}>
          <ActivityIndicator color={ink} />
        </View>
      ) : null}
    </View>
  );
  if (!onPress && !explains) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} testID={testID}>
        {face}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => {
        if (busy) return;
        if (explains) setAsked((n) => n + 1);
        else if (ready) onPress?.();
      }}
      disabled={busy || (!ready && !explains)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={explains ? (whyNot ?? undefined) : undefined}
      accessibilityState={{ busy, disabled: !ready }}
      testID={testID}
      reachSize={{ height: pill ? PILL_HEIGHT : LINE_HEIGHT }}
      // A line sits at its own width on the reading side, so its reach covers the words rather than the card's width.
      style={({ pressed }) => [pill ? null : { alignSelf: dir.row === 'row-reverse' ? 'flex-end' : 'flex-start' }, { opacity: pressed ? pressedDim : 1 }]}
    >
      {face}
      {explains ? <WhyBubble text={whyNot ?? ''} shown={asked} /> : null}
    </Pressable>
  );
}

/** Drawn slimmer than a fingertip, to sit on a picture's edge; its reach makes up the rest (theme/Pressable.tsx). */
export const PILL_HEIGHT = 32;
/** The line look's drawn height, a line of words; its reach makes up the rest too. */
const LINE_HEIGHT = 24;
const GLYPH = 16;

const styles = StyleSheet.create({
  pill: {
    minHeight: PILL_HEIGHT,
    minWidth: PILL_HEIGHT,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { minHeight: LINE_HEIGHT, alignItems: 'center' },
  words: { alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  away: { opacity: 0 },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  amount: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
