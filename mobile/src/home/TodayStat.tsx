import { createContext, useContext, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useDirection } from '../reports/direction';
import { Pressable } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import type { TileKind } from './moments';

/** The drawings' square on the card, from the page's width (TodayCard.tsx). */
export const StatArtContext = createContext(64);

export function useStatArt(): number {
  return useContext(StatArtContext);
}

/** How far a label may shrink before it takes a second line instead. */
const LABEL_MIN_SCALE = 0.8;

/** How far a held column gives under the finger, as the app's other cards do (motion.ts). */
const PRESS_SCALE = 0.97;

/**
 * One of the three columns of Home's "Today" card, as on the website: a drawing, one big number and a short label, the
 * column one tap that opens what its feature opens, highlighted and giving a little while held. The drawing stands on a
 * soft contact shadow in a faint glow of its own colour (`glow`), so it sits on the scene rather than floats. The words
 * are drawn for the eye and `name` is what a screen reader hears. `mark` sits on the drawing's corner.
 */
export function TodayStat({
  kind,
  art,
  number,
  label,
  name,
  mark,
  glow,
  failed = false,
  onPress,
}: {
  kind: TileKind;
  art: React.ReactNode;
  number: string;
  label: string;
  name: string;
  mark?: React.ReactNode;
  /** The colour of the drawing's own light: the fire's amber, the chest's gold, the league's metal. */
  glow?: string;
  /** Its data did not load: the drawing is quieter and a tap asks again. */
  failed?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const square = useStatArt();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      testID={`today-stat-${kind}`}
      style={({ pressed }) => [styles.stat, pressed && { backgroundColor: colors.controlTrack }, pressed && !reduce && styles.held]}
    >
      <View
        style={[styles.art, { width: square, height: square, opacity: failed ? 0.45 : 1 }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {glow && !failed ? <Halo size={square} colour={glow} /> : null}
        <ContactShadow size={square} colour={colors.softShadow} />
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

/** The drawing's own light behind it: its colour, faint, fading out from the middle and reaching past its square. */
function Halo({ size, colour }: { size: number; colour: string }): React.JSX.Element {
  const id = `halo${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const reach = size * 1.5;
  return (
    <View pointerEvents="none" style={[styles.layer, { width: reach, height: reach, left: (size - reach) / 2, top: (size - reach) / 2 }]}>
      <Svg width={reach} height={reach} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colour} stopOpacity={0.32} />
            <Stop offset="0.6" stopColor={colour} stopOpacity={0.1} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={50} cy={50} rx={50} ry={50} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The soft shadow a drawing casts where it stands, under its foot. */
function ContactShadow({ size, colour }: { size: number; colour: string }): React.JSX.Element {
  const id = `shade${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const [w, h] = [size * 0.76, size * 0.16];
  return (
    <View pointerEvents="none" style={[styles.layer, { width: w, height: h, left: (size - w) / 2, top: size - h * 0.6 }]}>
      {/* A round fade, stretched flat to the shadow's shape. */}
      <Svg width={w} height={h} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colour} stopOpacity={0.4} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={50} cy={50} rx={50} ry={50} fill={`url(#${id})`} />
      </Svg>
    </View>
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
  stat: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: 2, borderRadius: radii.lg },
  held: { transform: [{ scale: PRESS_SCALE }] },
  art: { alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs + 2 },
  // The glow and the shadow stack behind the drawing, placed in its square.
  layer: { position: 'absolute' },
  // A coin, an arrow or a check on the drawing's top corner at the reading end.
  mark: { position: 'absolute', top: -3 },
  markLtr: { right: -7 },
  markRtl: { left: -7 },
  number: {
    fontSize: typography.sizes.title,
    lineHeight: typography.sizes.title + 2,
    fontWeight: typography.weights.semibold,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  label: { marginTop: 2, fontSize: typography.sizes.text, lineHeight: typography.sizes.text + 3, fontWeight: typography.weights.semibold, textAlign: 'center' },
  skeletonNumber: { marginVertical: spacing.xs },
});
