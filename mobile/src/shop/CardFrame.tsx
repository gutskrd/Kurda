import type { ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { TagPill } from '../profile/TagPill';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';
import { PILL_HEIGHT } from './PricePill';

/**
 * The frame the shops' cards share (the Shop, its Yours side, Hamo's stall): a tile with a hairline edge and room
 * inside, led by its picture on a square well one step off the page. Where a price pill sits half over the well's
 * bottom edge, the well keeps its foot clear so the pill never covers the art.
 */

/** Inside the card, round everything. */
export const CARD_PAD = spacing.ms;
const EDGE = 1;
/** Inside the well, round the art; with a pill, the foot also clears the pill's upper half. */
const INSET = spacing.xs + 2;
const FOOT = PILL_HEIGHT / 2 + spacing.xs;
/** The art's side before the grid is measured, for the first frame only. */
const UNMEASURED = 56;

/** The well's side for a card this wide, or null before the grid is measured. */
export function wellOf(width: DimensionValue): number | null {
  return typeof width === 'number' ? width - 2 * (CARD_PAD + EDGE) : null;
}

/** The room the art has inside a well of this side. */
export function artBox(well: number | null, pill = true): { width: number; height: number } {
  if (well === null) return { width: UNMEASURED, height: UNMEASURED };
  return { width: well - 2 * INSET, height: well - INSET - (pill ? FOOT : INSET) };
}

/** The card itself: its width, the hairline edge and the room inside; what it holds is laid out by the caller. */
export function useCardFrame(width: DimensionValue): StyleProp<ViewStyle> {
  const { colors } = useTheme();
  return [frame.card, { width, borderColor: colors.separator }];
}

/**
 * The square well the picture sits on. It takes no touch of its own, so a press reaches the card under it; what is
 * drawn in it is laid out centred in the room `artBox` gives.
 */
export function CardWell({
  well,
  pill = true,
  children,
  over,
  testID,
}: {
  well: number | null;
  /** A price pill sits on its bottom edge. */
  pill?: boolean;
  /** The art, which a screen reader skips, as the card's own label says what it is. */
  children: ReactNode;
  /** Drawn over the art and reachable (the try-on eye). */
  over?: ReactNode;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[frame.well, well === null ? frame.wellShare : { width: well, height: well }, { backgroundColor: colors.surface }]} pointerEvents="box-none" testID={testID}>
      <View
        style={[frame.art, { paddingBottom: pill ? FOOT : INSET }]}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {children}
      </View>
      {over}
    </View>
  );
}

/**
 * A word tag as a profile wears it, drawn smaller as its picture, so a word of a few letters fits a third of a phone;
 * low in the well, clear of the try-on eye in its corner.
 */
export function TagArt({ label, sku, room }: { label: string; sku?: string; room: { width: number } }): React.JSX.Element {
  return (
    <View style={frame.tagRoom}>
      <View style={frame.tag}>
        <TagPill tag={{ sku, label, meaning: null }} style={{ maxWidth: room.width / TAG_SCALE }} />
      </View>
    </View>
  );
}

/** How much smaller a tag is drawn on its card than on a profile. */
const TAG_SCALE = 0.72;

export const frame = StyleSheet.create({
  card: { borderRadius: radii.md, borderWidth: EDGE, padding: CARD_PAD },
  well: { borderRadius: radii.sm, overflow: 'hidden' },
  wellShare: { alignSelf: 'stretch', aspectRatio: 1 },
  art: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingTop: INSET, paddingHorizontal: INSET },
  // Half over the well's bottom edge, centred, over whatever follows.
  pills: { marginTop: -PILL_HEIGHT / 2, alignItems: 'center', zIndex: 1 },
  // The words start a breath under the pill; the foot sits at the card's bottom, so a row's feet line up.
  words: { flexGrow: 1, gap: 2, paddingTop: spacing.sm },
  foot: { marginTop: 'auto', paddingTop: spacing.xs, gap: 2 },
  tagRoom: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
  tag: { transform: [{ scale: TAG_SCALE }] },
});
