import { memo } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { PAPER_FEEL, feelLaid, feelShade, paperGrain, type LetterPaper, type PaperColors } from '@kurda/shared';
import coarse from '../../assets/papers/coarse.webp';
import grain from '../../assets/papers/grain.webp';
import { decorative } from '../a11y/a11y';
import { PAPER_FILES } from './paperFiles';

/**
 * What a sheet of paper is made of (shared letter-paper.ts `PAPER_FEEL`), painted over its colour and its lines: the light
 * and shade in the paper, tinted to its tone, and what lies on it. Laid between the sheet's ends, `top` down.
 */

/** Each painting is a page of 9 by 16. */
const TALL = 16 / 9;
/** A sheet longer than this many times its width is covered by the painting again and again. */
const LONG = 2.6;
/** A sheet no wider than this is a sample to choose by, so its paper is seen from closer. */
const SAMPLE = 60;
const CLOSER = 2.4;

interface Covered {
  source: ImageSourcePropType;
  width: number;
  height: number;
  tint?: string;
  opacity: number;
}

/** One painting over the whole sheet. */
const Stretched = ({ source, width, height, tint, opacity }: Covered): React.JSX.Element => (
  <Image source={source} resizeMode="stretch" resizeMethod="resize" fadeDuration={0} style={[styles.painting, { width, height, opacity }, tint ? { tintColor: tint } : null]} />
);

/** The same painting down the sheet at its own shape, every second one upside down so each goes on where the last ended. */
function Repeated({ width, height, ...how }: Covered): React.JSX.Element {
  const each = Math.ceil(width * TALL);
  return (
    <>
      {Array.from({ length: Math.ceil(height / each) }, (_, i) => (
        <View key={i} style={[styles.painting, { top: i * each, width, height: each }, i % 2 ? styles.turned : null]}>
          <Stretched {...how} width={width} height={each} />
        </View>
      ))}
    </>
  );
}

export const PaperLayers = memo(function PaperLayers({ paper, width, height, top = 0 }: { paper: Pick<LetterPaper, 'tone' | 'feel'>; width: number; height: number; top?: number }): React.JSX.Element | null {
  const { feel, tone } = paper;
  if (!feel || width <= 0 || height <= 0) return null;
  const { shade, laid } = PAPER_FEEL[feel];
  const cast = feelShade(tone);
  const close = width <= SAMPLE ? width * CLOSER : width;
  const Laid = feel === 'aged' || (feel === 'petals' && height <= width * LONG) ? Stretched : Repeated;
  return (
    <View pointerEvents="none" {...decorative()} style={[styles.sheet, { top, width, height }]} testID={`paper-feel-${feel}`}>
      {shade ? <Repeated source={PAPER_FILES[shade]} width={close} height={height} tint={cast.colour} opacity={cast.opacity} /> : null}
      {laid ? <Laid source={PAPER_FILES[laid]} width={width} height={height} opacity={feelLaid(feel, tone)} /> : null}
    </View>
  );
});

/** The specks in a sheet, a typewriter's coarser paper or any other: two pictures that every sheet on the phone shares. */
const GRAINS = { coarse, grain } satisfies Record<ReturnType<typeof paperGrain>['picture'], ImageSourcePropType>;

export const PaperGrain = memo(function PaperGrain({ colors, typed, width, height }: { colors: Pick<PaperColors, 'sheet' | 'muted'>; typed: boolean; width: number; height: number }): React.JSX.Element | null {
  if (width <= 0 || height <= 0) return null;
  const { picture, color, opacity } = paperGrain(colors, typed);
  return (
    <View pointerEvents="none" {...decorative()} style={[styles.sheet, { top: 0, width, height }]} testID={`paper-grain-${picture}`}>
      <Repeated source={GRAINS[picture]} width={width} height={height} tint={color} opacity={opacity} />
    </View>
  );
});

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, overflow: 'hidden' },
  painting: { position: 'absolute', left: 0, top: 0 },
  turned: { transform: [{ scaleY: -1 }] },
});
