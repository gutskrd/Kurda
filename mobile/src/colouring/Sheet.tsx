import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path } from 'react-native-svg';
import { COLOURING_OUTLINE, COLOURING_SHEET, type ColouringLayer, type ColouringPicture, type PaintId } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { radii } from '../theme/tokens';
import { PAINT, PAPER } from './paints';

/**
 * A picture being coloured in. Paint runs out from where it was poured until it meets the part's own outline; the part
 * whose colour is asked for now stands out. A touch anywhere in a part takes that part up.
 */

const MovingCircle = Animated.createAnimatedComponent(Circle);

/** How long the paint takes over the largest part; a small one is full long before. */
const POUR_MS = 620;
/** The sky comes in gently behind a finished picture. */
const SKY_MS = 700;
/** From a corner of the sheet to the other. */
const FARTHEST = Math.hypot(COLOURING_SHEET.width, COLOURING_SHEET.height);
/** Everything beside a shape, to shade it along one edge. */
const ALL = 'M-900-900H1900V2900H-900Z';
/** How far from its mark a small part still takes the finger. */
const FINGER = 21;

export interface Poured {
  paint: PaintId | null;
  /** Where on the sheet it was poured; null for what was painted from the start. */
  from: readonly [number, number] | null;
}

/** How the part whose colour is asked for now is shown: a wash over its bare paper and a thick line round it. */
export interface Asked {
  wash: string;
  ink: string;
}

type Shape = Extract<ColouringLayer, { part: string }>;

const Painted = memo(function Painted({ layer, id, line, paint, from, asked, onPress }: {
  layer: Shape;
  id: string;
  line: number;
  paint: PaintId | null;
  from: Poured['from'];
  asked: Asked | null;
  onPress?: () => void;
}) {
  const reduce = useReducedMotion();
  const colour = paint ? PAINT[paint] : (asked?.wash ?? PAPER);
  const { x, y, s } = layer.at ?? { x: 0, y: 0, s: 1 };
  // What lies under the paint that is running now.
  const [under, setUnder] = useState(colour);
  // The shade shows beyond the half of the outline that lies inside the shape.
  const shade = (line / 2 + 4) / s;
  const run = useRef(new Animated.Value(FARTHEST)).current;
  useEffect(() => {
    if (under === colour) return;
    // The wash of the part asked for comes and goes at once; only paint runs.
    if (reduce || !from || !paint) {
      setUnder(colour);
      return;
    }
    run.setValue(0);
    const pour = Animated.timing(run, { toValue: FARTHEST / s, duration: POUR_MS, easing: Easing.in(Easing.quad), useNativeDriver: false });
    pour.start(({ finished }) => finished && setUnder(colour));
    return () => pour.stop();
  }, [colour, under, from, paint, reduce, run, s]);
  return (
    <G transform={layer.at ? `translate(${x} ${y}) scale(${s})` : undefined} onPress={onPress}>
      <Defs>
        <ClipPath id={id}>
          <Path d={layer.d} />
        </ClipPath>
      </Defs>
      <Path d={layer.d} fill={under} />
      <G clipPath={`url(#${id})`}>
        {under === colour || !from || !paint ? null : <MovingCircle cx={(from[0] - x) / s} cy={(from[1] - y) / s} r={run} fill={colour} />}
        {paint ? <Path d={`${ALL}${layer.d}`} transform={`translate(${-shade} ${-shade})`} fill="#2a1408" fillOpacity={0.14} fillRule="evenodd" /> : null}
      </G>
      <Path d={layer.d} fill="none" stroke={asked?.ink ?? COLOURING_OUTLINE} strokeWidth={(asked ? line + 3 : line) / s} strokeLinejoin="round" />
    </G>
  );
});

export function Sheet({ picture, paints, here = null, asked, finished = false, width, onPart, children }: {
  picture: ColouringPicture;
  paints: Readonly<Record<string, Poured>>;
  /** The part whose colour is asked for now. */
  here?: string | null;
  asked?: Asked;
  /** The paper behind the picture has its colour too. */
  finished?: boolean;
  width: number;
  onPart?: (part: string) => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  const base = useId().replace(/[^a-z0-9]/gi, '');
  const press = useMemo(() => Object.fromEntries(picture.parts.map(({ id }) => [id, onPart ? () => onPart(id) : undefined])), [picture, onPart]);
  const reduce = useReducedMotion();
  const sky = useRef(new Animated.Value(finished ? 1 : 0)).current;
  useEffect(() => {
    const come = Animated.timing(sky, { toValue: finished ? 1 : 0, duration: reduce ? 0 : SKY_MS, useNativeDriver: true });
    come.start();
    return () => come.stop();
  }, [finished, reduce, sky]);
  const height = (width * COLOURING_SHEET.height) / COLOURING_SHEET.width;
  return (
    <View style={[styles.sheet, { width, height }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: picture.sky, opacity: sky }]} />
      {/* In a view of its own, which the sky, being placed, would otherwise lie over. */}
      <View>
        <Svg width={width} height={height} viewBox={`0 0 ${COLOURING_SHEET.width} ${COLOURING_SHEET.height}`}>
          {picture.layers.map((layer, i) => {
            const moved = layer.at ? `translate(${layer.at.x} ${layer.at.y}) scale(${layer.at.s})` : undefined;
            if ('ink' in layer) {
              const thick = (layer.width ?? picture.line) / (layer.at?.s ?? 1);
              return <Path key={i} d={layer.ink} transform={moved} fill="none" stroke={COLOURING_OUTLINE} strokeWidth={thick} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />;
            }
            if ('fill' in layer) return <Path key={i} d={layer.d} transform={moved} fill={layer.fill} pointerEvents="none" />;
            const poured = paints[layer.part];
            return <Painted key={i} layer={layer} id={`${base}${i}`} line={picture.line} paint={poured?.paint ?? null} from={poured?.from ?? null} asked={layer.part === here && asked ? asked : null} onPress={press[layer.part]} />;
          })}
          {onPart ? picture.parts.map(({ id, at }) => <Circle key={id} cx={at[0]} cy={at[1]} r={FINGER} fill="#ffffff" fillOpacity={0.001} onPress={press[id]} />) : null}
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { borderRadius: radii.lg, overflow: 'hidden', backgroundColor: PAPER, alignSelf: 'center' },
});
