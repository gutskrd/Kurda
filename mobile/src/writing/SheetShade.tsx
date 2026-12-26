import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PAPER_H, PAPER_W, luminance, type PaperColors } from '@kurda/shared';

/**
 * The feel of a real sheet over the paper's picture: a faint grain of specks and, while the sheet is in the typewriter,
 * its head and foot shaded a step where it bends away round the platen. A typewriter's own paper is coarser: specks of
 * every size down to dust (`flecked`), dots all of them, since anything longer reads as a hair. The larger ones keep to
 * the margins: beside a letter they would read as its dot or its tail. Flat, one shade step and one speck colour, drawn in
 * page units and scaled like the picture under it; decoration, hidden from screen readers.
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
/** Specks per page, and their size in page units. */
const SPECKS = 90;
const SPECK = 2.6;

/** A typewriter's paper: how many of each on a page, how large, and how strong. */
const FLECKS = [
  { many: 420, size: 1.7, share: 0.22, large: false },
  { many: 250, size: 2.6, share: 0.38, large: false },
  { many: 60, size: 4, share: 0.62, large: true },
  { many: 14, size: 6, share: 0.78, large: true },
] as const;
const FLECK = '#2a2420';

/** The same specks on every page, each page its own, so the grain stays put as a letter runs onto another. */
function grain(length: number, many: number, seed = 0, margin = PAPER_W): string {
  let d = '';
  for (let page = 0; page * PAPER_H < length; page++) {
    let s = (0x9e3779b9 + page * 0x85ebca6b + seed * 0x2545f491) >>> 0;
    const rand = (): number => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < many; i++) {
      const [x, y] = [Math.round(rand() * PAPER_W), Math.round(page * PAPER_H + rand() * PAPER_H)];
      if (y < length && (x < margin || x > PAPER_W - margin)) d += `M${x} ${y}h0.1`;
    }
  }
  return d;
}

export const SheetShade = memo(function SheetShade({ colors, length, width, bent = false, flecked = false }: SheetShadeProps): React.JSX.Element | null {
  const night = luminance(colors.sheet) < 0.2;
  const coarse = flecked !== false && !night;
  const specks = useMemo(() => (coarse ? FLECKS.map(({ many, large }, i) => grain(length, many, i + 1, large ? flecked : PAPER_W)) : [grain(length, SPECKS)]), [length, coarse, flecked]);
  if (width <= 0 || length <= 0) return null;
  const head = `M0 0H${PAPER_W}V${BEND_SIDE}Q${PAPER_W / 2} ${BEND_MIDDLE} 0 ${BEND_SIDE}Z`;
  const foot = `M0 ${length}H${PAPER_W}V${length - BEND_SIDE}Q${PAPER_W / 2} ${length - BEND_MIDDLE} 0 ${length - BEND_SIDE}Z`;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.box, { height: (length * width) / PAPER_W }]}>
      <Svg width={width} height={(length * width) / PAPER_W} viewBox={`0 0 ${PAPER_W} ${length}`} testID="sheet-shade">
        {bent ? <Path d={head + foot} fill="#000000" fillOpacity={night ? 0.22 : 0.045} /> : null}
        {specks.map((d, i) =>
          coarse ? (
            <Path key={i} d={d} stroke={FLECK} strokeOpacity={FLECKS[i]!.share} strokeWidth={FLECKS[i]!.size} strokeLinecap="round" fill="none" />
          ) : (
            <Path key={i} d={d} stroke={colors.muted} strokeOpacity={night ? 0.22 : 0.16} strokeWidth={SPECK} strokeLinecap="round" fill="none" />
          ),
        )}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0, top: 0 },
});
