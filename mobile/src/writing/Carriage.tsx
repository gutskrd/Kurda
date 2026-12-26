import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { luminance, type PaperColors, type WritingFont } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { ease, springTo, timing } from '../theme/animate';
import { duration } from '../theme/motion';
import { haptic } from '../feedback/haptics';
import { carriageMove, type CaretPlace, type CarriageMove } from './caret';
import { LAMP_WARM, RoomLight } from './RoomLight';

/**
 * The typewriter's carriage over a sheet being written on: a rod across the paper just under the line being typed,
 * and a head riding it to the caret. A key moves the head along with a quick spring; a new line sends it back with a
 * carriage-return slide and one light tap, while the line feeds up a step at once, as a platen turns. The head is
 * drawn for the face: for the typewriter a sage type head with a brass plate and two small lights on a heavy gunmetal
 * rod, a pencil's tip for a hand, a fountain pen's nib for a book, and a slim caret for the app's own face. With the
 * lights out the room goes dark and the head throws warm light up over the lines being written, its amber light
 * comes on, and each key strikes with a spark. All of it is decoration, hidden from screen readers; under Reduce
 * Motion the head goes straight to its place and strikes without a spark.
 */

/** The writing on the sheet, in points: its first line's top, its line height, and where a new line starts. */
export interface CarriageFrame {
  top: number;
  step: number;
  start: number;
}

export interface CarriageProps {
  /** Where the caret is (CaretMirror.tsx); null rests the head where a line starts. */
  caret: CaretPlace | null;
  /** How the head gets there (caret.ts `carriageMove`). */
  move: CarriageMove;
  font: WritingFont;
  frame: CarriageFrame;
  /** The sheet's width in points; the rod runs across all of it. */
  width: number;
  /** The sheet's colours, so the caret head takes the ink and the rod reads on pale and night paper alike. */
  colors: Pick<PaperColors, 'sheet' | 'ink'>;
  /** The room's lights are out (lightsOut.ts): the head's lamp is all that lights the page. */
  lamp: boolean;
}

/**
 * Each head's drawing, in its own units: its box, where its tip and the rod's middle are, the point that sits under
 * the caret, the rod's thickness (0 for the slim rod), where its lamp shines from, and how many points a unit is for
 * each point of line height.
 */
interface Rig {
  w: number;
  h: number;
  tip: number;
  rod: number;
  anchor: number;
  rodThick: number;
  lamp: { x: number; y: number };
  unit: number;
}

/** The typewriter's is traced from the owner's reference: a capsule on a heavy rod, its type bar on a plate on top. */
const TYPE_RIG: Rig = { w: 46, h: 37, tip: 0, rod: 24.3, anchor: 23.1, rodThick: 10.5, lamp: { x: 23.1, y: 12.9 }, unit: 0.075 };
const PEN_RIG: Rig = { w: 24, h: 28, tip: 1, rod: 21, anchor: 12, rodThick: 0, lamp: { x: 20.4, y: 10.6 }, unit: 1.3 / 28 };

/** The tallest line the head is drawn to, in points. */
const LARGEST = 27;

/** How long a key's spark lasts, in milliseconds. */
const SPARK_MS = 170;

/**
 * The carriage's state for a piece of writing: where the caret is and how the head should get there. Hand
 * `onCaret` to a CaretMirror over the same `text`; a caret that moved because the text changed counts as typed, and one
 * on another `page` is simply there.
 */
export function useCarriage(text: string, page = 0): { caret: CaretPlace | null; move: CarriageMove; onCaret: (place: CaretPlace) => void } {
  const [state, setState] = useState<{ caret: CaretPlace | null; move: CarriageMove }>({ caret: null, move: 'jump' });
  const now = useRef(text);
  now.current = text;
  const seen = useRef(text);
  const pageNow = useRef(page);
  pageNow.current = page;
  const seenPage = useRef(page);
  const onCaret = useCallback((next: CaretPlace) => {
    const typed = now.current !== seen.current;
    const turned = pageNow.current !== seenPage.current;
    seen.current = now.current;
    seenPage.current = pageNow.current;
    setState((s) => ({ caret: next, move: turned ? 'jump' : carriageMove(s.caret, next, typed) }));
  }, []);
  return { ...state, onCaret };
}

export function Carriage({ caret, move, font, frame, width, colors, lamp }: CarriageProps): React.JSX.Element {
  const reduce = useReducedMotion();
  const x = useRef(new Animated.Value(caret?.x ?? frame.start)).current;
  const spark = useRef(new Animated.Value(0)).current;
  const [tall, setTall] = useState(0);
  const to = caret?.x ?? frame.start;

  useEffect(() => {
    if (reduce || move === 'jump') {
      x.stopAnimation();
      x.setValue(to);
      return;
    }
    if (move === 'return') {
      haptic('tap');
      timing(x, to, duration.base, { easing: ease.out }).start();
      return;
    }
    springTo(x, to, 'release').start();
    if (lamp && move === 'type') {
      spark.setValue(1);
      timing(spark, 0, SPARK_MS).start();
    }
  }, [x, spark, to, move, reduce, lamp, caret?.line]);

  const night = luminance(colors.sheet) < 0.2;
  const metal = night ? { rod: '#aab3c5', lit: '#e3e8f2', knob: '#8c95a8' } : { rod: '#4b5058', lit: '#9aa0a8', knob: '#353940' };
  const typewriter = font === 'typewriter';
  const rig = typewriter ? TYPE_RIG : PEN_RIG;
  const line = caret?.line ?? 0;
  // On large writing the head keeps the size it has on a letter, or it would hide the words.
  const size = Math.min(frame.step, LARGEST);
  const unit = size * rig.unit;
  const headW = rig.w * unit;
  const headH = rig.h * unit;
  // The head's tip sits just under the line being typed, so the letters stay clear above it.
  const tipY = frame.top + (line + 1) * frame.step - frame.step * 0.08;
  const headTop = tipY - rig.tip * unit;
  const rodY = headTop + rig.rod * unit;
  const rodH = typewriter ? rig.rodThick * unit : Math.max(6, size * 0.34);
  // The lamp shines from the head's top; its light carries up over the lines above and fades as it goes.
  const lampY = headTop + rig.lamp.y * unit;
  const lampDx = (rig.lamp.x - rig.anchor) * unit;
  const reach = Math.max(width * 0.72, size * 8);
  const glow = headW * 1.6;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      onLayout={(e) => setTall(e.nativeEvent.layout.height)}
      style={StyleSheet.absoluteFill}
      testID="writing-carriage"
    >
      {lamp ? <RoomLight x={x} lampX={lampDx} lampY={lampY} width={width} height={tall} reach={reach} /> : null}
      {typewriter ? (
        <View style={[styles.rod, { top: rodY - rodH * 0.7, height: rodH * 1.45 }]}>
          <HeavyRod width={width} thick={rodH} lamp={lamp} />
        </View>
      ) : (
        <View style={[styles.rod, { top: rodY - rodH / 2, height: rodH }]}>
          <Svg width={width} height={rodH} viewBox={`0 0 ${width} ${rodH}`}>
            <Rect x={2} y={rodH / 2 - rodH * 0.22} width={Math.max(0, width - 4)} height={rodH * 0.44} rx={rodH * 0.22} fill={metal.rod} />
            <Rect x={4} y={rodH / 2 - rodH * 0.18} width={Math.max(0, width - 8)} height={rodH * 0.12} rx={rodH * 0.06} fill={metal.lit} />
            <Circle cx={rodH / 2 + 1} cy={rodH / 2} r={rodH / 2 - 0.5} fill={metal.knob} />
            <Circle cx={width - rodH / 2 - 1} cy={rodH / 2} r={rodH / 2 - 0.5} fill={metal.knob} />
          </Svg>
        </View>
      )}
      <Animated.View style={[styles.head, { top: headTop, left: -rig.anchor * unit, width: headW, height: headH, transform: [{ translateX: x }] }]}>
        {lamp ? (
          // The lamp's light caught along the top of the rod either side of the head.
          <View
            style={[styles.glow, { left: rig.anchor * unit - glow, top: rodY - headTop - rodH * (typewriter ? 0.42 : 0.2), width: glow * 2, height: rodH * 0.24 }]}
            testID="writing-lamp"
          >
            <Svg width={glow * 2} height={rodH * 0.24}>
              <Defs>
                <LinearGradient id="hv-rod-glow" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={LAMP_WARM} stopOpacity={0} />
                  <Stop offset="0.5" stopColor={LAMP_WARM} stopOpacity={0.55} />
                  <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={glow * 2} height={rodH * 0.24} rx={rodH * 0.12} fill="url(#hv-rod-glow)" />
            </Svg>
          </View>
        ) : null}
        {/* Placed like the glows beside it, so it paints over them on every platform. */}
        <View style={StyleSheet.absoluteFill}>
          <Svg width={headW} height={headH} viewBox={`0 0 ${rig.w} ${rig.h}`} testID={`writing-head-${font}`}>
            {typewriter ? <TypeHead lit={lamp} /> : <Head font={font} ink={colors.ink} metal={metal} />}
            {lamp && !typewriter ? (
              <>
                <Path d="M16.6 13.2l3.4-3.1 1.6 1.7-3.4 3.1z" fill="#2c2f35" />
                <Circle cx={20.4} cy={10.6} r={3} fill={LAMP_WARM} fillOpacity={0.35} />
                <Circle cx={20.4} cy={10.6} r={1.35} fill="#fff3cf" />
              </>
            ) : null}
          </Svg>
        </View>
        {lamp ? <Spark at={typewriter ? { x: 45.6 * unit, y: 24.3 * unit } : { x: rig.anchor * unit, y: rig.tip * unit }} size={headH * 0.9} tall={typewriter} opacity={spark} /> : null}
      </Animated.View>
    </View>
  );
}

/**
 * A key's spark: a white-hot flash with a warm halo, gone in a moment. On the type head it is a streak at the end of
 * the collar, as the reference strikes; on the other heads a round flash at the tip.
 */
function Spark({ at, size, tall, opacity }: { at: { x: number; y: number }; size: number; tall: boolean; opacity: Animated.Value }): React.JSX.Element {
  const r = size / 2;
  return (
    <Animated.View style={[styles.glow, { left: at.x - r, top: at.y - r, width: size, height: size, opacity }]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="hv-spark" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={1} />
            <Stop offset="0.3" stopColor="#fff4d6" stopOpacity={0.6} />
            <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#hv-spark)" />
        {tall ? <Path d={`M${r} ${r * 0.28}L${r * 1.07} ${r * 0.8}L${r * 0.95} ${r * 1.05}L${r * 1.05} ${r * 1.72}`} stroke="#ffffff" strokeWidth={r * 0.07} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
      </Svg>
    </Animated.View>
  );
}

/** The typewriter's heavy rod: a gunmetal bar with one bright line along its top, capped at both ends, its shadow on the page. */
function HeavyRod({ width, thick, lamp }: { width: number; thick: number; lamp: boolean }): React.JSX.Element | null {
  if (width <= 0) return null;
  const cap = thick * 0.8;
  const top = thick * 0.2;
  return (
    <Svg width={width} height={thick * 1.45}>
      <Defs>
        <LinearGradient id="hv-rod" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#5b6168" />
          <Stop offset="0.22" stopColor="#8a9199" />
          <Stop offset="0.42" stopColor="#4a4f56" />
          <Stop offset="0.78" stopColor="#2c3035" />
          <Stop offset="1" stopColor="#1c1f23" />
        </LinearGradient>
        <LinearGradient id="hv-rod-cap" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#40444a" />
          <Stop offset="0.25" stopColor="#5a5f66" />
          <Stop offset="1" stopColor="#141619" />
        </LinearGradient>
      </Defs>
      {lamp ? null : <Rect x={cap} y={top + thick * 0.92} width={Math.max(0, width - cap * 2)} height={thick * 0.3} rx={thick * 0.15} fill="#000000" fillOpacity={0.1} />}
      <Rect x={cap * 0.5} y={top} width={Math.max(0, width - cap)} height={thick} fill="url(#hv-rod)" />
      <Rect x={cap} y={top + thick * 0.14} width={Math.max(0, width - cap * 2)} height={thick * 0.07} fill="#c3c9d0" fillOpacity={0.5} />
      <Rect x={0} y={top - thick * 0.15} width={cap} height={thick * 1.3} rx={thick * 0.16} fill="url(#hv-rod-cap)" />
      <Rect x={width - cap} y={top - thick * 0.15} width={cap} height={thick * 1.3} rx={thick * 0.16} fill="url(#hv-rod-cap)" />
    </Svg>
  );
}

/** The type head lights: green while the machine is on, amber too once the room is dark, the third left unlit. */
const GREEN = '#5fe063';
const AMBER = '#ff9a2e';
const LIGHTS = [4.6, 10.4, 16.2] as const;

/**
 * The type head, traced from the owner's reference: a sage capsule whose collar is held by two screws, a row of three
 * small lights on its face, and the type bar standing on a plate on top. In the dark it is lit from its own plate.
 */
function TypeHead({ lit }: { lit: boolean }): React.JSX.Element {
  const body = lit ? ['#7b8162', '#5d6349', '#484d38', '#2f3226'] : ['#abb291', '#9ba282', '#888f70', '#6d7359'];
  const collar = lit ? ['#81876b', '#676d51', '#555b43', '#3e4231', '#33362a'] : ['#b3b999', '#a2a888', '#969c7d', '#7d8268', '#71765d'];
  return (
    <>
      <Defs>
        <LinearGradient id="hv-head-body" x1="0" y1="0" x2="0" y2="1">
          {body.map((c, i) => (
            <Stop key={c} offset={[0, 0.2, 0.62, 1][i]} stopColor={c} />
          ))}
        </LinearGradient>
        <LinearGradient id="hv-head-collar" x1="0" y1="0" x2="0" y2="1">
          {collar.map((c, i) => (
            <Stop key={c} offset={[0, 0.22, 0.62, 0.64, 1][i]} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x={22.35} y={2.4} width={1.5} height={10.8} fill={lit ? '#26281f' : '#8e928a'} />
      <Rect x={18.6} y={0} width={9} height={3} rx={0.7} fill="#2a2b26" />
      <Rect x={33.7} y={11.2} width={2.6} height={4.4} rx={1.1} fill={lit ? '#5b604a' : '#8b9175'} />
      <Rect x={33.7} y={32.4} width={2.6} height={4.4} rx={1.1} fill={lit ? '#43473a' : '#757a62'} />
      <Path d="M7.4 14H27.6V34.6H7.4A6.9 6.9 0 0 1 0.5 27.7V20.9A6.9 6.9 0 0 1 7.4 14Z" fill="url(#hv-head-body)" />
      <Path d="M27.6 14H40.6A4.9 4.9 0 0 1 45.5 18.9V29.7A4.9 4.9 0 0 1 40.6 34.6H27.6Z" fill="url(#hv-head-collar)" />
      <Rect x={27.3} y={14} width={0.7} height={20.6} fill={lit ? '#1f2119' : '#5a5f49'} />
      <Rect x={17.6} y={12.7} width={10.4} height={1.8} rx={0.6} fill={lit ? '#fff1c9' : '#3b3f33'} />
      {LIGHTS.map((cx) => (
        <Circle key={cx} cx={cx} cy={24.3} r={1.75} fill="#22241d" />
      ))}
      <Circle cx={LIGHTS[0]} cy={24.3} r={2.9} fill={GREEN} fillOpacity={0.28} />
      <Circle cx={LIGHTS[0]} cy={24.3} r={1.25} fill={GREEN} />
      {lit ? (
        <>
          <Circle cx={LIGHTS[1]} cy={24.3} r={2.9} fill={AMBER} fillOpacity={0.3} />
          <Circle cx={LIGHTS[1]} cy={24.3} r={1.25} fill={AMBER} />
        </>
      ) : null}
    </>
  );
}

/** The pen heads, for the other faces, flat painted with one highlight or shade a part. */
function Head({ font, ink, metal }: { font: WritingFont; ink: string; metal: { rod: string; lit: string; knob: string } }): React.JSX.Element {
  switch (font) {
    case 'hand':
      // A pencil, sharpened: graphite, the bare wood, the painted body with its shaded side, the ferrule and eraser.
      return (
        <>
          <Path d="M8 9.6h8l-2.3-5h-3.4z" fill="#efcf9f" />
          <Path d="M10.3 4.6h3.4L12 1z" fill="#3d3d42" />
          <Rect x={8} y={9.6} width={8} height={11.6} fill="#f0b93a" />
          <Rect x={12.6} y={9.6} width={3.4} height={11.6} fill="#d39a26" />
          <Rect x={7.6} y={21.2} width={8.8} height={2.8} fill={metal.lit} />
          <Rect x={8} y={24} width={8} height={3} rx={1.2} fill="#e98a8f" />
        </>
      );
    case 'book':
      // A fountain pen's nib, its slit and breather hole, on the dark grip.
      return (
        <>
          <Path d="M12 1c2.5 4 4.5 7.5 4.5 11.5V15h-9v-2.5C7.5 8.5 9.5 5 12 1z" fill="#d4a843" />
          <Path d="M12 1c2.5 4 4.5 7.5 4.5 11.5V15H12z" fill="#b98d2f" />
          <Path d="M12 3.6v7" stroke="#2b2f3a" strokeWidth={0.8} strokeLinecap="round" />
          <Circle cx={12} cy={11.6} r={1.1} fill="#2b2f3a" />
          <Rect x={7} y={15} width={10} height={11} rx={2.4} fill="#2b2f3a" />
          <Rect x={8} y={16} width={8} height={1.6} rx={0.8} fill="#4a5163" />
        </>
      );
    default:
      // The app's own face: a slim caret in the ink, on a collar round the rod.
      return (
        <>
          <Rect x={10.7} y={1} width={2.6} height={16} rx={1.3} fill={ink} />
          <Rect x={8} y={17} width={8} height={8} rx={4} fill={metal.knob} />
          <Circle cx={12} cy={21} r={1.6} fill={metal.lit} />
        </>
      );
  }
}

const styles = StyleSheet.create({
  rod: { position: 'absolute', left: 0, right: 0 },
  head: { position: 'absolute', overflow: 'visible' },
  glow: { position: 'absolute' },
});
