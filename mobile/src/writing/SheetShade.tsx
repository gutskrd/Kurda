import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PAPER_W, luminance, paperSpecks, type PaperColors } from '@kurda/shared';

/**
 * The feel of a real sheet over a letter's picture: its grain (shared paper-specks.ts) and, while the sheet is in the
 * typewriter, its head and foot shaded a step where it bends away round the platen. Flat, drawn in page units and scaled
 * like the picture under it; decoration, hidden from screen readers.
 */

export interface SheetShadeProps {
  colors: Pick<PaperColors, 'sheet' | 'muted'>;
  /** The sheet's length in page units, and its width in points. */
  length: number;
  width: number;
  /** The sheet stands in the typewriter. */
  bent?: boolean;
  /** A typewriter's coarse paper, and how wide its margins are, in page units. */
  flecked?: number | false;
}

/** How deep the bend reaches at the sheet's sides and at its middle, in page units. */
const BEND_SIDE = 64;
const BEND_MIDDLE = 18;

export const SheetShade = memo(function SheetShade({ colors, length, width, bent = false, flecked = false }: SheetShadeProps): React.JSX.Element | null {
  const night = luminance(colors.sheet) < 0.2;
  const grain = useMemo(() => paperSpecks(colors, length, flecked), [colors, length, flecked]);
  if (width <= 0 || length <= 0) return null;
  const head = `M0 0H${PAPER_W}V${BEND_SIDE}Q${PAPER_W / 2} ${BEND_MIDDLE} 0 ${BEND_SIDE}Z`;
  const foot = `M0 ${length}H${PAPER_W}V${length - BEND_SIDE}Q${PAPER_W / 2} ${length - BEND_MIDDLE} 0 ${length - BEND_SIDE}Z`;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.box, { height: (length * width) / PAPER_W }]}>
      <Svg width={width} height={(length * width) / PAPER_W} viewBox={`0 0 ${PAPER_W} ${length}`} testID="sheet-shade">
        {bent ? <Path d={head + foot} fill="#000000" fillOpacity={night ? 0.22 : 0.045} /> : null}
        {grain.map(({ d, color, opacity, width: size }, i) => (
          <Path key={i} d={d} stroke={color} strokeOpacity={opacity} strokeWidth={size} strokeLinecap="round" fill="none" />
        ))}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0, top: 0 },
});
