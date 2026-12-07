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
 * The typewriter's carriage over a sheet being written on: a thin rod across the paper just under the line being
 * typed, and a head riding it to the caret. A key moves the head along with a quick spring; a new line sends it
 * back with a carriage-return slide and one light tap, while the line feeds up a step at once, as a platen turns.
 * The head is drawn for the face: a type head for the typewriter, a pencil's tip for a hand, a fountain pen's nib
 * for a book, and a slim caret for the app's own face. With the lights out the room goes dark and a lamp on the head
 * throws a fan of warm light up over the lines being written, its small lights glow, and each key strikes with a
 * spark at the type bar. All of it is decoration, hidden from screen readers; under Reduce Motion the head goes
 * straight to its place and strikes without a spark.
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

/** The head's drawing box, in its own units: the tip at the top middle, the rod through it near the foot. */
const HEAD_W = 24;
const HEAD_H = 28;
const TIP_Y = 1;
const ROD_Y = 21;
/** The head's height in lines of writing. */
const HEAD_LINES = 1.3;

/** The type head's two small lights. */
const AMBER = '#ffb43a';
const RED = '#ff5a4a';
/** How long a key's spark lasts, in milliseconds. */
const SPARK_MS = 170;

/**
 * The carriage's state for a piece of writing: where the caret is and how the head should get there. Hand
 * `onCaret` to a CaretMirror over the same `text`; a caret that moved because the text changed counts as typed.
 */
export function useCarriage(text: string): { caret: CaretPlace | null; move: CarriageMove; onCaret: (place: CaretPlace) => void } {
  const [state, setState] = useState<{ caret: CaretPlace | null; move: CarriageMove }>({ caret: null, move: 'jump' });
  const now = useRef(text);
  now.current = text;
  const seen = useRef(text);
  const onCaret = useCallback((next: CaretPlace) => {
    const typed = now.current !== seen.current;
    seen.current = now.current;
    setState((s) => ({ caret: next, move: carriageMove(s.caret, next, typed) }));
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
  const line = caret?.line ?? 0;
  const scale = (frame.step * HEAD_LINES) / HEAD_H;
  const headW = HEAD_W * scale;
  const headH = HEAD_H * scale;
  // The head's tip sits just under the line being typed, so the letters stay clear above it.
  const tipY = frame.top + (line + 1) * frame.step - frame.step * 0.08;
  const headTop = tipY - TIP_Y * scale;
  const rodY = headTop + ROD_Y * scale;
  const rodH = Math.max(6, frame.step * 0.34);
  // The lamp sits on the head just above the rod; its light carries a few lines up and most of the way across.
  const lampY = headTop + 11 * scale;
  const reach = Math.max(width * 0.62, frame.step * 6);
  const glow = headW * 2.6;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      onLayout={(e) => setTall(e.nativeEvent.layout.height)}
      style={StyleSheet.absoluteFill}
      testID="writing-carriage"
    >
      {lamp ? <RoomLight x={x} lampY={lampY} width={width} height={tall} reach={reach} /> : null}
      <View style={[styles.rod, { top: rodY - rodH / 2, height: rodH }]}>
        <Svg width={width} height={rodH} viewBox={`0 0 ${width} ${rodH}`}>
          <Rect x={2} y={rodH / 2 - rodH * 0.22} width={Math.max(0, width - 4)} height={rodH * 0.44} rx={rodH * 0.22} fill={metal.rod} />
          <Rect x={4} y={rodH / 2 - rodH * 0.18} width={Math.max(0, width - 8)} height={rodH * 0.12} rx={rodH * 0.06} fill={metal.lit} />
          <Circle cx={rodH / 2 + 1} cy={rodH / 2} r={rodH / 2 - 0.5} fill={metal.knob} />
          <Circle cx={width - rodH / 2 - 1} cy={rodH / 2} r={rodH / 2 - 0.5} fill={metal.knob} />
        </Svg>
      </View>
      <Animated.View style={[styles.head, { top: headTop, left: -headW / 2, width: headW, height: headH, transform: [{ translateX: x }] }]}>
        {lamp ? (
          <>
            {/* The lamp's light running along the rod either side of the head. */}
            <View style={[styles.glow, { left: headW / 2 - glow, top: (ROD_Y - 1.6) * scale, width: glow * 2, height: 3.2 * scale }]} testID="writing-lamp">
              <Svg width={glow * 2} height={3.2 * scale}>
                <Defs>
                  <LinearGradient id="hv-rod-glow" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={LAMP_WARM} stopOpacity={0} />
                    <Stop offset="0.5" stopColor={LAMP_WARM} stopOpacity={0.7} />
                    <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect x={0} y={0} width={glow * 2} height={3.2 * scale} rx={1.6 * scale} fill="url(#hv-rod-glow)" />
              </Svg>
            </View>
            {/* A key's spark where the type bar meets the page. */}
            <Animated.View style={[styles.glow, { left: headW / 2 - headW * 0.7, top: -headW * 0.7 + TIP_Y * scale, width: headW * 1.4, height: headW * 1.4, opacity: spark }]}>
              <Svg width={headW * 1.4} height={headW * 1.4}>
                <Defs>
                  <RadialGradient id="hv-spark" cx="50%" cy="50%" r="50%">
                    <Stop offset="0" stopColor="#ffffff" stopOpacity={1} />
                    <Stop offset="0.35" stopColor="#fff4d6" stopOpacity={0.7} />
                    <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle cx={headW * 0.7} cy={headW * 0.7} r={headW * 0.7} fill="url(#hv-spark)" />
              </Svg>
            </Animated.View>
          </>
        ) : null}
        {/* Placed like the glows beside it, so it paints over them on every platform. */}
        <View style={StyleSheet.absoluteFill}>
          <Svg width={headW} height={headH} viewBox={`0 0 ${HEAD_W} ${HEAD_H}`} testID={`writing-head-${font}`}>
            <Head font={font} ink={colors.ink} metal={metal} lit={lamp} />
            {lamp ? (
              <>
                <Path d="M16.6 13.2l3.4-3.1 1.6 1.7-3.4 3.1z" fill="#2c2f35" />
                <Circle cx={20.4} cy={10.6} r={3} fill={LAMP_WARM} fillOpacity={0.35} />
                <Circle cx={20.4} cy={10.6} r={1.35} fill="#fff3cf" />
              </>
            ) : null}
          </Svg>
        </View>
      </Animated.View>
    </View>
  );
}

/** The head itself, for each face, flat painted with one highlight or shade a part; `lit` when the room is dark. */
function Head({ font, ink, metal, lit }: { font: WritingFont; ink: string; metal: { rod: string; lit: string; knob: string }; lit: boolean }): React.JSX.Element {
  switch (font) {
    case 'typewriter':
      // A type head: the slug on its bar reaching up to the line, the body riding the rod, two small lights that glow
      // in the dark.
      return (
        <>
          <Path d="M9.6 1h4.8v2.8h-1.6v9.4h-1.6V3.8H9.6z" fill="#2f3329" />
          <Rect x={3} y={13} width={18} height={12} rx={3} fill="#5f6b4f" />
          <Rect x={4.2} y={14.2} width={15.6} height={2.6} rx={1.3} fill="#7d8a68" />
          {lit ? (
            <>
              <Circle cx={8.4} cy={20.2} r={2.6} fill={AMBER} fillOpacity={0.4} />
              <Circle cx={12} cy={20.2} r={2.6} fill={RED} fillOpacity={0.4} />
            </>
          ) : null}
          <Circle cx={8.4} cy={20.2} r={1.4} fill={AMBER} />
          <Circle cx={12} cy={20.2} r={1.4} fill={RED} />
          <Rect x={15} y={18.8} width={3.6} height={2.8} rx={1} fill="#454e3a" />
        </>
      );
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
