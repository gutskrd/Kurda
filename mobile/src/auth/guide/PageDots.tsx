import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { springTo } from '../../theme/animate';
import { useTheme } from '../../theme/ThemeProvider';
import { radii } from '../../theme/tokens';
import { useAnimated } from '../../theme/useAnimated';

/** A dot, the slot each dot has (the capsule's width), and the air between slots. */
const DOT = 8;
const SLOT = 18;
const GAP = 4;
const PITCH = SLOT + GAP;

/** At most this many dots show at once, so a long flow never reads as a long list of chores. */
export const DOTS_SHOWN = 7;

/** The first dot of the shown run for the step at `index`: the current dot kept near the middle, the run inside the flow. */
export function dotsStart(index: number, count: number, shown = DOTS_SHOWN): number {
  return Math.max(0, Math.min(index - Math.floor(shown / 2), count - shown));
}

/** How large dot `i` is drawn: full in the run, smaller toward an end with more beyond it, gone outside the run. */
export function dotScale(i: number, start: number, count: number, shown = DOTS_SHOWN): number {
  if (count <= shown) return 1;
  const end = start + shown - 1;
  if (i < start || i > end) return 0;
  const moreBefore = start > 0;
  const moreAfter = end < count - 1;
  if ((i === start && moreBefore) || (i === end && moreAfter)) return 0.5;
  if ((i === start + 1 && moreBefore) || (i === end - 1 && moreAfter)) return 0.75;
  return 1;
}

/** Each dot's size as a value that can move, for a run that starts at the step at `first`. */
function dotScales(first: number, count: number): Animated.Value[] {
  const start = dotsStart(first, count);
  return Array.from({ length: count }, (_, i) => new Animated.Value(dotScale(i, start, count)));
}

/**
 * Which step of how many: a dot for each, with a capsule in the brand's colour that slides to the current one. A flow
 * longer than `DOTS_SHOWN` shows a run of them that moves along, its outer dots smaller where more lie beyond, the way a
 * long row of pages is shown. Everything moves by transform on the native driver and simply jumps under Reduce Motion.
 * `from` is where the capsule starts, so a screen that carries on a flow from the one before arrives one dot back and
 * steps forward.
 */
export function PageDots({
  count,
  index,
  from,
  mirrored = false,
  label,
  testID = 'step-progress',
}: {
  count: number;
  index: number;
  from?: number;
  mirrored?: boolean;
  /** Read in place of the dots, which only draw it: "Step 3 of 9". */
  label: string;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const shown = Math.min(count, DOTS_SHOWN);
  const first = from ?? index;
  const strip = useAnimated(-dotsStart(first, count) * PITCH);
  const capsule = useAnimated(first * PITCH);
  // The values follow `index` below; they are made again only for a flow of another length.
  const [scales, setScales] = useState(() => dotScales(first, count));
  if (scales.length !== count) setScales(dotScales(first, count));

  useEffect(() => {
    const start = dotsStart(index, count);
    const targets: Array<[Animated.Value, number]> = [
      [strip, -start * PITCH],
      [capsule, index * PITCH],
      ...scales.map((s, i): [Animated.Value, number] => [s, dotScale(i, start, count)]),
    ];
    if (reduce) {
      targets.forEach(([v, to]) => v.setValue(to));
      return;
    }
    const runs = targets.map(([v, to]) => springTo(v, to, 'chrome'));
    runs.forEach((r) => r.start());
    return () => runs.forEach((r) => r.stop());
  }, [index, count, reduce, strip, capsule, scales]);

  return (
    <View
      style={[styles.window, { width: shown * PITCH - GAP }, mirrored && styles.mirrored]}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={index + 1}
      testID={testID}
    >
      <Animated.View style={[styles.strip, { transform: [{ translateX: strip }] }]}>
        {scales.map((scale, i) => (
          <View key={i} style={[styles.slot, { left: i * PITCH }]}>
            <Animated.View style={[styles.dot, { backgroundColor: colors.controlTrack, transform: [{ scale }] }]} />
          </View>
        ))}
        <Animated.View style={[styles.capsule, { backgroundColor: colors.primary, transform: [{ translateX: capsule }] }]} testID="page-dots-active" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The run is cut at its ends, so dots slide in and out of it rather than across the bar.
  window: { height: DOT, overflow: 'hidden' },
  // A right-to-left flow reads its dots from the right; they are all alike, so turning the row over is enough.
  mirrored: { transform: [{ scaleX: -1 }] },
  strip: { position: 'absolute', left: 0, top: 0, height: DOT },
  slot: { position: 'absolute', top: 0, width: SLOT, height: DOT, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill },
  capsule: { position: 'absolute', left: 0, top: 0, width: SLOT, height: DOT, borderRadius: radii.pill },
});
