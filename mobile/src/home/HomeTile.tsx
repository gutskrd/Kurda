import { createContext, useContext } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import type { TileKind } from './moments';

/** A tile's side and its drawing's square, from the page's width (HomeTiles.tsx). */
export interface TileSize {
  side: number;
  art: number;
}

export const TileSizeContext = createContext<TileSize>({ side: 104, art: 40 });

export function useTileSize(): TileSize {
  return useContext(TileSizeContext);
}

/** How far a label may shrink before it takes a second line instead. */
const LABEL_MIN_SCALE = 0.8;

/**
 * One of Home's three square tiles, as on the website: a drawing, one big number and a short label, the whole tile one
 * tap that opens what its feature opens. The words are drawn for the eye and `name` is what a screen reader hears.
 * `mark` sits on the drawing's corner, and `reward` edges the tile in gold while something waits to be opened or claimed.
 */
export function HomeTile({
  kind,
  art,
  number,
  label,
  name,
  mark,
  reward = false,
  failed = false,
  onPress,
}: {
  kind: TileKind;
  art: React.ReactNode;
  number: string;
  label: string;
  name: string;
  mark?: React.ReactNode;
  reward?: boolean;
  /** Its data did not load: the drawing is quieter and a tap asks again. */
  failed?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { side, art: square } = useTileSize();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      testID={`home-tile-${kind}`}
      style={[styles.tile, { minHeight: side, backgroundColor: colors.surface, borderColor: reward ? colors.gold : 'transparent' }]}
    >
      <View
        style={[styles.art, { width: square, height: square, opacity: failed ? 0.45 : 1 }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {art}
        {mark ? (
          <View style={[styles.mark, dir.rtl ? styles.markRtl : styles.markLtr]} testID={`home-tile-${kind}-mark`}>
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
    </PressableScale>
  );
}

/** A tile's shape in grey while its numbers load, so the row never jumps. */
export function HomeTileSkeleton({ kind }: { kind: TileKind }): React.JSX.Element {
  const { colors } = useTheme();
  const { side, art } = useTileSize();
  return (
    <View style={[styles.tile, { minHeight: side, backgroundColor: colors.surface, borderColor: 'transparent' }]} testID={`home-tile-${kind}-loading`}>
      <Skeleton width={art} height={art} radius={radii.pill} />
      <Skeleton width="40%" height={typography.sizes.title} radius={radii.sm} style={styles.skeletonNumber} />
      <Skeleton width="70%" height={typography.sizes.text} radius={radii.sm} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Filled from the top, so a label on two lines in one tile leaves its drawing and number level with its neighbours'.
  tile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs + 2,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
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
