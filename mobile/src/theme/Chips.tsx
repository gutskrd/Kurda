import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { ScrollView } from './Scroll';
import { Text } from './Text';
import { reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Pressable, ReachGroup } from './Pressable';
import { fontScaleCap, layout, radii, spacing, typography } from './tokens';
import { useTheme } from './ThemeProvider';
import { useDirection } from '../reports/direction';
import { haptic } from '../feedback/haptics';
import { pressedDim } from './motion';
import { Skeleton } from './Skeleton';
import { FadeEdges } from './FadeEdges';
import { useSteady } from './useSteady';

/**
 * A row of filter chips (All · Unread · Groups). Unlike the segmented control, which splits a screen into equal
 * halves, chips narrow a list, each as wide as its word, and the row scrolls sideways when words do not fit. The
 * chosen chip is a faint ground of the ink with its word and edge in the ink, as on the website, and is announced as selected.
 *
 * The row sits in the page's gutter but scrolls out to the screen's edges, where it fades, so a chip past the edge
 * reads as "more this way". Chips are drawn 36 tall and answer over 48 across their word plus half the gap each side, so there are no
 * dead seams; since a scroller clips any reach past its edge, the row keeps `room` above and below inside it, offset
 * by an equal negative margin. A chip tapped with the keyboard up is chosen at once, and the row moves only when the chosen
 * one is not whole in sight, as when it was chosen from elsewhere.
 */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  labelOf,
  countOf,
  iconOf,
  room = 6,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labelOf: (v: T) => string;
  /** A number after the word, where one is worth showing. */
  countOf?: (v: T) => number | null;
  /** A picture before the word, for a choice that has one. */
  iconOf?: (v: T) => IconName | null;
  /** How far above and below the row the chips reach, which the scroller grows to hold: at most the gap to the neighbours, less their own reach into it. */
  room?: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  const reduce = useReducedMotion();
  const widths = useRef(new Map<T, number>());
  const row = useRef({ x: 0, width: 0, long: 0 });
  const bring = useSteady((animated: boolean) => {
    const { x, width, long } = row.current;
    // Not before every chip has said its width, a row's new ones too.
    const wide = options.map((one) => widths.current.get(one) ?? 0);
    if (wide.includes(0) || width === 0 || long <= width) return;
    const at = options.indexOf(value);
    const chip = wide[at] ?? 0;
    const before = wide.slice(0, at).reduce((sum, one) => sum + one + spacing.sm, layout.gutter);
    const left = mirrored ? long - before - chip : before;
    if (left >= x + layout.gutter && left + chip <= x + width - layout.gutter) return;
    row.current.x = Math.min(long - width, Math.max(0, left + (chip - width) / 2));
    scroller.current?.scrollTo({ x: row.current.x, animated });
  });
  useEffect(() => bring(!reduce), [value, bring, reduce]);
  const rr = reachRoom(room);
  return (
    <FadeEdges style={[styles.scroller, rr.scroller]}>
      <ScrollView
        ref={scroller}
        // Right to left, the first chip is on the right, so start the row there: a short row is as wide as the screen
        // and starts at its right edge, a long one is scrolled to its start.
        onContentSizeChange={(long) => {
          row.current.long = long;
          if (mirrored) {
            scroller.current?.scrollToEnd({ animated: false });
            row.current.x = Math.max(0, long - row.current.width);
          }
          bring(false);
        }}
        onLayout={(e) => (row.current.width = e.nativeEvent.layout.width)}
        onScroll={(e) => (row.current.x = e.nativeEvent.contentOffset.x)}
        scrollEventThrottle={64}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.row, rr.content, { flexDirection: dir.row }, mirrored ? styles.rowMirrored : null]}
        style={styles.fill}
      >
        {/* Each chip reaches half the gap to the next, and vertically as far as the row's room (the group's row gap is twice it). */}
        <ReachGroup gap={spacing.sm} rowGap={room * 2}>
          {options.map((opt) => {
            const active = opt === value;
            const label = labelOf(opt);
            const count = countOf?.(opt) ?? null;
            const icon = iconOf?.(opt) ?? null;
            const ink = active ? colors.chosenInk : colors.textPrimary;
            return (
              <Pressable
                key={opt}
                onLayout={(e) => {
                  widths.current.set(opt, e.nativeEvent.layout.width);
                  bring(false);
                }}
                onPress={() => {
                  if (!active) haptic('select');
                  onChange(opt);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={count ? `${label}, ${count}` : label}
                // A chip's width is unknown before layout, so `open` reaches past every edge and the group caps it to the gap and room.
                reach="open"
                style={({ pressed }) => [
                  styles.chip,
                  { flexDirection: dir.row, backgroundColor: active ? colors.chosenFill : colors.controlTrack, borderColor: active ? colors.chosenEdge : 'transparent', opacity: pressed ? pressedDim : 1 },
                ]}
              >
                {icon ? <Icon name={icon} size={18} color={ink} grows /> : null}
                <Text style={[styles.text, { color: ink }]} numberOfLines={1}>
                  {label}
                </Text>
                {/* The count turns over on the chosen chip, so it stays a mark of its own. */}
                {count ? (
                  <View style={[styles.count, { backgroundColor: active ? colors.chosenInk : colors.primary }]}>
                    <Text style={[styles.countText, { color: colors.textOnPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                      {count > 9 ? '9+' : count}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ReachGroup>
      </ScrollView>
    </FadeEdges>
  );
}

/** The chips while what they filter loads: pills of their height, in the row's own place. */
export function ChipsSkeleton(): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={styles.scroller}>
      <View style={[styles.row, { flexDirection: dir.row }]}>
        {[56, 72, 88, 64].map((w, i) => (
          <Skeleton key={i} width={w} height={CHIP} radius={radii.pill} />
        ))}
      </View>
    </View>
  );
}

/** A chip's height, which its placeholder shares. */
const CHIP = 36;

const styles = StyleSheet.create({
  scroller: { flexGrow: 0, marginHorizontal: -layout.gutter },
  fill: { flexGrow: 0 },
  row: { gap: spacing.sm, alignItems: 'center', paddingHorizontal: layout.gutter },
  rowMirrored: { flexGrow: 1 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: CHIP,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  count: { minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
