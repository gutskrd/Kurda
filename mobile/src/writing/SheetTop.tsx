import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';

/**
 * The sheet's top as the reference draws it: its corners rounded long and deep, as a sheet curls away over the platen,
 * and deeper still in the typewriter (`deep`), where the curve stays in sight as the paper is fed up under it (`gone`)
 * and the lines go out of sight round the bend.
 * A view cannot be cut to a curve, so the screen's colour is laid over the sheet outside the curve and the sheet's edge
 * drawn along it; the screen's gradient spans only a few shades, so its middle one matches. That colour runs a point past
 * the sheet, or a phone whose dots fall between the two leaves a hair of paper beside the curve. It sits at the top of
 * what holds the sheet, beside the sheet itself. `SheetBend` is the paper going pale over the lines there, on the sheet
 * under the room's dark. A short sheet may end before the curve does, which goes no further than its foot. Decoration only.
 */
export const SheetTop = memo(function SheetTop({ width, tall, edge, deep = false, gone }: SheetTopProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const stay = useAnimatedStyle(() => ({ transform: [{ translateY: gone ? gone.get() : 0 }] }));
  const hide = useAnimatedStyle(() => ({ opacity: gone && gone.get() > 0 ? 1 : 0 }));
  if (width <= 0) return null;
  const { across, down, widest } = deep ? DEEP : CURVE;
  const [rx, ry] = [across, down].map((share) => Math.min(width, widest) * share) as [number, number];
  const outside = `M${-PAST} ${-PAST}H${width + PAST}V${ry}H${width}A${rx} ${ry} 0 0 0 ${width - rx} 0H${rx}A${rx} ${ry} 0 0 0 0 ${ry}H${-PAST}Z`;
  // The edge along the curve, set in by half its width so it meets the sheet's own hairline at the sides.
  const e = StyleSheet.hairlineWidth / 2;
  const rim = `M${e} ${ry}A${rx - e} ${ry - e} 0 0 1 ${rx} ${e}H${width - rx}A${rx - e} ${ry - e} 0 0 1 ${width - e} ${ry}`;
  // Touches go through to the sheet's corners and whatever is laid over them, on every platform.
  return (
    <View pointerEvents="none" aria-hidden style={[styles.whole, { height: tall + OVER }]} testID="writing-sheet-top">
      <Moving.View style={[styles.curve, { width, height: ry + 1 }, stay]}>
        <Svg width={width + 2 * PAST} height={ry + 1 + PAST} viewBox={`${-PAST} ${-PAST} ${width + 2 * PAST} ${ry + 1 + PAST}`} style={styles.past}>
          <Path d={outside} fill={colors.gradient[1]} />
          <Path d={rim} stroke={edge} strokeWidth={StyleSheet.hairlineWidth} fill="none" />
        </Svg>
        {gone ? (
          <Moving.View style={[styles.over, hide]}>
            <View style={[styles.wall, { backgroundColor: colors.gradient[1] }]} />
          </Moving.View>
        ) : null}
      </Moving.View>
    </View>
  );
});

interface SheetTopProps {
  width: number;
  /** The sheet's length, in points. */
  tall: number;
  /** The colour of the sheet's edge. */
  edge: string;
  deep?: boolean;
  /** How far the sheet's head has gone out of sight above the page, in points. */
  gone?: SharedValue<number>;
}

export const SheetBend = memo(function SheetBend({ width, sheet, gone }: { width: number; sheet: string; gone: SharedValue<number> }): React.JSX.Element | null {
  const stay = useAnimatedStyle(() => ({ transform: [{ translateY: gone.get() }] }));
  if (width <= 0) return null;
  return (
    <Moving.View pointerEvents="none" aria-hidden style={[styles.top, { width, height: BEND }, stay]}>
      <Svg width={width} height={BEND}>
        <Defs>
          <LinearGradient id="hv-sheet-bend" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={sheet} stopOpacity={1} />
            <Stop offset="0.3" stopColor={sheet} stopOpacity={0.85} />
            <Stop offset="1" stopColor={sheet} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={BEND} fill="url(#hv-sheet-bend)" />
      </Svg>
    </Moving.View>
  );
});

/** How far past the sheet's edge the screen's colour runs, in points. */
const PAST = 1;
/** How far over the curve the room is painted once the head has gone, to hide what went round the bend, in points. */
const OVER = 14;
/** How far down the bend a line fades, in points. */
export const BEND = 26;
/** How far across and down the curve of each top corner runs, as parts of the sheet's width up to its `widest`, in points. */
const CURVE = { across: 0.1, down: 0.2, widest: 440 } as const;
const DEEP = { across: 0.11, down: 0.33, widest: 460 } as const;

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, top: 0 },
  whole: { position: 'absolute', left: -PAST, right: -PAST, top: -OVER, overflow: 'hidden' },
  curve: { position: 'absolute', left: PAST, top: OVER },
  past: { position: 'absolute', left: -PAST, top: -PAST },
  over: { position: 'absolute', left: 0, right: 0, top: -OVER, height: OVER + 0.5 },
  wall: { flex: 1 },
});
