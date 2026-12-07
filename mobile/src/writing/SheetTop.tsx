import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';

/**
 * The sheet's top as the reference draws it: its corners rounded long and deep, as a sheet curls away over the platen.
 * A view cannot be cut to a curve, so the screen's colour is laid over the sheet outside the curve and the sheet's edge
 * drawn along it; the screen's gradient spans only a few shades, so its middle one matches. It sits at the top of
 * what holds the sheet, beside the sheet itself. Decoration only.
 */
export const SheetTop = memo(function SheetTop({ width, edge }: { width: number; edge: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  if (width <= 0) return null;
  const rx = Math.min(width * CURVE_ACROSS, 44);
  const ry = Math.min(width * CURVE_DOWN, 88);
  const outside = `M0 0H${width}V${ry}A${rx} ${ry} 0 0 0 ${width - rx} 0H${rx}A${rx} ${ry} 0 0 0 0 ${ry}Z`;
  // The edge along the curve, set in by half its width so it meets the sheet's own hairline at the sides.
  const e = StyleSheet.hairlineWidth / 2;
  const rim = `M${e} ${ry}A${rx - e} ${ry - e} 0 0 1 ${rx} ${e}H${width - rx}A${rx - e} ${ry - e} 0 0 1 ${width - e} ${ry}`;
  // Touches go through to the sheet's corners and whatever is laid over them, on every platform.
  return (
    <View pointerEvents="none" aria-hidden style={[styles.top, { width, height: ry + 1 }]} testID="writing-sheet-top">
      <Svg width={width} height={ry + 1}>
        <Path d={outside} fill={colors.gradient[1]} />
        <Path d={rim} stroke={edge} strokeWidth={StyleSheet.hairlineWidth} fill="none" />
      </Svg>
    </View>
  );
});

/** How far across and down the curve of each top corner runs, as parts of the sheet's width (the reference's). */
const CURVE_ACROSS = 0.1;
const CURVE_DOWN = 0.2;

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, top: 0 },
});
