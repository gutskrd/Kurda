import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PAPER_W, luminance, type PaperColors } from '@kurda/shared';
import { PaperGrain } from '../letters/PaperLayers';

/**
 * The feel of a real sheet over a letter's picture: its grain and, while the sheet is in the typewriter, its head and foot
 * shaded a step where it bends away round the platen. Flat, drawn in page units and scaled like the picture under it;
 * decoration, hidden from screen readers.
 */

export interface SheetShadeProps {
  colors: Pick<PaperColors, 'sheet' | 'muted'>;
  /** The sheet's length in page units, and its width in points. */
  length: number;
  width: number;
  /** The sheet stands in the typewriter. */
  bent?: boolean;
  /** A typewriter's coarse paper. */
  typed?: boolean;
}

/** How deep the bend reaches at the sheet's sides and at its middle, in page units. */
const BEND_SIDE = 64;
const BEND_MIDDLE = 18;

export const SheetShade = memo(function SheetShade({ colors, length, width, bent = false, typed = false }: SheetShadeProps): React.JSX.Element | null {
  if (width <= 0 || length <= 0) return null;
  const height = (length * width) / PAPER_W;
  const shade = luminance(colors.sheet) < 0.2 ? 0.22 : 0.045;
  const deep = (BEND_SIDE * width) / PAPER_W;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.box, { height }]} testID="sheet-shade">
      {bent ? (
        <>
          <Svg width={width} height={deep} viewBox={`0 0 ${PAPER_W} ${BEND_SIDE}`} style={styles.head}>
            <Path d={`M0 0H${PAPER_W}V${BEND_SIDE}Q${PAPER_W / 2} ${BEND_MIDDLE} 0 ${BEND_SIDE}Z`} fill="#000000" fillOpacity={shade} />
          </Svg>
          <Svg width={width} height={deep} viewBox={`0 0 ${PAPER_W} ${BEND_SIDE}`} style={styles.foot}>
            <Path d={`M0 ${BEND_SIDE}H${PAPER_W}V0Q${PAPER_W / 2} ${BEND_SIDE - BEND_MIDDLE} 0 0Z`} fill="#000000" fillOpacity={shade} />
          </Svg>
        </>
      ) : null}
      <PaperGrain colors={colors} typed={typed} width={width} height={height} />
    </View>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0, top: 0 },
  head: { position: 'absolute', left: 0, top: 0 },
  foot: { position: 'absolute', left: 0, bottom: 0 },
});
