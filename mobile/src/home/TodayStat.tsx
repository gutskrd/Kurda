import { createContext, useContext } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useDirection } from '../reports/direction';
import { Pressable } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import type { TileKind } from './moments';

/** The drawings' square on the card, from the page's width (TodayCard.tsx). */
export const StatArtContext = createContext(40);

export function useStatArt(): number {
  return useContext(StatArtContext);
}

/** How far a label may shrink before it takes a second line instead. */
const LABEL_MIN_SCALE = 0.8;

/**
 * One of the three columns of Home's "Today" card, as on the website: a drawing, one big number and a short label, the
 * column one tap that opens what its feature opens, darkening while held. The words are drawn for the eye and `name` is
 * what a screen reader hears. `mark` sits on the drawing's corner.
 */
export function TodayStat({
  kind,
  art,
  number,
  label,
  name,
  mark,
  failed = false,
  onPress,
}: {
  kind: TileKind;
  art: React.ReactNode;
  number: string;
  label: string;
  name: string;
  mark?: React.ReactNode;
  /** Its data did not load: the drawing is quieter and a tap asks again. */
  failed?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const square = useStatArt();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      testID={`today-stat-${kind}`}
      style={({ pressed }) => [styles.stat, pressed && { backgroundColor: colors.controlTrack }]}
    >
      <View
        style={[styles.art, { width: square, height: square, opacity: failed ? 0.45 : 1 }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {art}
        {mark ? (
          <View style={[styles.mark, dir.rtl ? styles.markRtl : styles.markLtr]} testID={`today-stat-${kind}-mark`}>
            {mark}
          </View>
        ) : null}
      </View>
      <Text
        style={[styles.number, { color: failed ? colors.textSecondary : colors.textPrimary }]}
        numberOfLines={1}
        maxFontSizeMultiplier={fontScaleCap.fixedBox}
      >
        {number}
      </Text>
      <Text
        style={[styles.label, { color: colors.textSecondary }]}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={LABEL_MIN_SCALE}
        maxFontSizeMultiplier={fontScaleCap.fixedBox}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** A column's shape in grey while its numbers load, so the card never jumps. */
export function TodayStatSkeleton({ kind }: { kind: TileKind }): React.JSX.Element {
  const art = useStatArt();
  return (
    <View style={styles.stat} testID={`today-stat-${kind}-loading`}>
      <Skeleton width={art} height={art} radius={radii.pill} />
      <Skeleton width="40%" height={typography.sizes.title} radius={radii.sm} style={styles.skeletonNumber} />
      <Skeleton width="70%" height={typography.sizes.text} radius={radii.sm} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Filled from the top, so a label on two lines in one column leaves its drawing and number level with its neighbours'.
  stat: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radii.md },
  art: { alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  // A coin, an arrow or a check on the drawing's top corner at the reading end.
  mark: { position: 'absolute', top: -3 },
  markLtr: { right: -7 },
  markRtl: { left: -7 },
  number: {
    fontSize: typography.sizes.title,
    lineHeight: typography.sizes.title + 2,
    fontWeight: typography.weights.bold,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  label: { marginTop: 2, fontSize: typography.sizes.text, lineHeight: typography.sizes.text + 3, fontWeight: typography.weights.semibold, textAlign: 'center' },
  skeletonNumber: { marginVertical: spacing.xs },
});
