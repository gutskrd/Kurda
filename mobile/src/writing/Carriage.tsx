import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Moving, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { luminance, type PaperColors, type WritingFont } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Pressable } from '../theme/Pressable';
import { glide } from '../theme/settle';
import { useNewest } from '../theme/useNewest';
import { carriageMove, type CaretPlace, type CarriageMove } from './caret';
import { useRide, type PageRoll } from './ride';
import { LAMP_WARM, RoomDark, type HeadPlace, type Lamp } from './RoomLight';
import { BEND } from './SheetTop';
import { CAPSULE, HAMMER, LIGHT_PLACE, MACHINE_WIDE, MachineCapsule, MachineHammer, MachineLight, MachineRod, ROD } from './TypeMachine';
import { keystroke } from './typewriterFeel';

/**
 * The carriage over a sheet being written on: a rod across the paper under the line being typed, and a head riding it
 * to the caret (ride.ts). The head is drawn for the face: a pencil's tip for a hand, a fountain pen's nib for a book, a
 * slim caret for the app's own, and for the typewriter the machine itself (TypeMachine.tsx), whose hammer strikes
 * every letter onto the paper while its first light blinks amber, and whose paper feeds up under a rod that stands
 * still. With the lights out the room goes dark and the head throws warm light up over the lines being written; holding
 * the typewriter's capsule turns its lamp on and off too. All of it is decoration, hidden from screen readers; under
 * Reduce Motion the head goes straight to its place and nothing strikes.
 */

/** The writing on the sheet, in points: its first line's top, its line height, its letters' size, where a new line starts and which way it runs. */
export interface CarriageFrame {
  top: number;
  step: number;
  size: number;
  start: number;
  rtl: boolean;
}

export interface CarriageProps {
  /** Where the caret is (CaretMirror.tsx); null rests the head where a line starts. */
  caret: CaretPlace | null;
  /** How the head gets there (caret.ts `carriageMove`). */
  move: CarriageMove;
  /** The writing itself, whose letters the typewriter strikes, and the page it is on. */
  text: string;
  page?: number;
  font: WritingFont;
  frame: CarriageFrame;
  /** The sheet's width in points; the rod runs across all of it. */
  width: number;
  /** The sheet's colours, so the caret head takes the ink and the rod reads on pale and night paper alike. */
  colors: Pick<PaperColors, 'sheet' | 'ink'>;
  /** The room's lights are out (lightsOut.ts): the head's lamp is all that lights the page. */
  lamp: boolean;
  /** Turns the lamp on and off, asked for by holding the typewriter's capsule. */
  onLamp?: (on: boolean) => void;
  /** The page the sheet lies on, which the typewriter rolls up as a line is done. */
  roll?: PageRoll;
  /** Told where the head is, for the light it throws on the paper under the writing (RoomLight.tsx). */
  at: HeadPlace;
}

/**
 * The carriage's state for a piece of writing: where the caret is, how the head should get there and where it is on its
 * way. Hand `onCaret` to a CaretMirror over the same `text`; a caret that moved because the text changed counts as typed, and one
 * on another `page` is simply there.
 */
export function useCarriage(text: string, page = 0): { caret: CaretPlace | null; move: CarriageMove; at: HeadPlace; onCaret: (place: CaretPlace) => void } {
  const [state, setState] = useState<{ caret: CaretPlace | null; move: CarriageMove }>({ caret: null, move: 'jump' });
  const [x, y] = [useSharedValue(0), useSharedValue(0)];
  const at = useMemo(() => ({ x, y }), [x, y]);
  const now = useRef(text);
  useNewest(now, text);
  const seen = useRef(text);
  const pageNow = useRef(page);
  useNewest(pageNow, page);
  const seenPage = useRef(page);
  const onCaret = useCallback((next: CaretPlace) => {
    const typed = now.current !== seen.current;
    const turned = pageNow.current !== seenPage.current;
    seen.current = now.current;
    seenPage.current = pageNow.current;
    setState((s) => ({ caret: next, move: turned ? 'jump' : carriageMove(s.caret, next, typed) }));
  }, []);
  return { ...state, at, onCaret };
}

/** Keeps `at` where the head is. */
function useTold(at: HeadPlace, { x, y }: HeadPlace): void {
  useAnimatedReaction(
    () => ({ x: x.get(), y: y.get() }),
    (now) => {
      at.x.set(now.x);
      at.y.set(now.y);
    },
  );
}

/** Where the lamp of a face's head is: in the slot on top of the typewriter's capsule, or beside a pen's tip. */
export function lampOf(font: WritingFont, frame: Pick<CarriageFrame, 'step'>, width: number): Lamp {
  const reach = Math.min(width, WIDEST);
  if (font === 'typewriter') return { x: 0, y: (-(CAPSULE.h / 2) * reach) / MACHINE_WIDE, reach };
  const unit = Math.min(frame.step, LARGEST) * PEN.unit;
  return { x: (PEN.lamp.x - PEN.anchor) * unit, y: (PEN.lamp.y - PEN.rod) * unit, reach };
}

export function Carriage(props: CarriageProps): React.JSX.Element {
  const [tall, setTall] = useState(0);
  const laid = (e: LayoutChangeEvent): void => setTall(e.nativeEvent.layout.height);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="box-none" onLayout={laid} style={StyleSheet.absoluteFill} testID="writing-carriage">
      {props.font === 'typewriter' ? <Typewriter {...props} tall={tall} /> : <PenCarriage {...props} tall={tall} />}
    </View>
  );
}

// ── the typewriter

/** The sheet's width the machine grows with, so that on a tablet it stays a machine for a hand. */
const WIDEST = 460;
/** From a line's middle down to the feet of its letters, and how far under them the hammer rests, as shares of their size. */
const FEET = 0.264;
const REST = 0.34;
/** How far over their feet the letters' middle is, and half a letter's width, all alike on a typewriter. */
const MIDDLE = 0.21;
const HALF_LETTER = 0.256;
/** The hammer's way up and down, in milliseconds. */
const UP_MS = 32;
const DOWN_MS = 110;

/** How far under a line's top the hammer rests, in points. */
const hammerUnder = ({ step, size }: Pick<CarriageFrame, 'step' | 'size'>): number => step / 2 + size * (FEET + REST);

/** How far under the top of the line being typed the machine reaches, in points, for a page that keeps it all in sight. */
export const machineReach = (frame: Pick<CarriageFrame, 'step' | 'size'>, width: number): number =>
  hammerUnder(frame) + (HAMMER.up + CAPSULE.h / 2 + 12) * (Math.min(width, WIDEST) / MACHINE_WIDE);

/**
 * From how far down the sheet it is kept in sight as a line is written, in points: from the line before, or for the first
 * line the head of the sheet. Where something under the sheet is to show too (`spare`), only as much stands over the line
 * as fades on its way round the bend.
 */
export function sightTop(line: number, { top, step }: Pick<CarriageFrame, 'top' | 'step'>, spare: boolean): number {
  const lineTop = top + line * step;
  if (spare) return Math.max(0, lineTop - BEND);
  return line === 0 ? 0 : lineTop - step;
}

function Typewriter({ caret, move, text, page = 0, font, frame, width, lamp, onLamp, roll, at, tall }: CarriageProps & { tall: number }): React.JSX.Element {
  const reduce = useReducedMotion();
  const unit = Math.min(width, WIDEST) / MACHINE_WIDE;
  const line = caret?.line ?? 0;
  const half = frame.size * HALF_LETTER * (frame.rtl ? -1 : 1);
  const { x, y } = useRide({
    x: (caret?.x ?? frame.start) + half,
    y: frame.top + line * frame.step + hammerUnder(frame) + HAMMER.up * unit,
    line,
    move,
    roll,
    strikes: true,
  });
  useTold(at, { x, y });

  // Every letter is struck, before the head steps on; a space and a deletion only move it.
  const strike = useSharedValue(0);
  const blink = useSharedValue(0);
  const seen = useRef({ text, page });
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = { text, page };
    if (reduce || before.page !== page) return;
    const key = keystroke(before.text, text);
    if (key !== 'char' && key !== 'paste') return;
    strike.set(withSequence(withTiming(1, { duration: UP_MS, easing: Easing.linear }), glide(0, DOWN_MS)));
    blink.set(withSequence(withTiming(1, { duration: UP_MS }), withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) })));
  }, [text, page, reduce, strike, blink]);

  const up = frame.size * (REST + MIDDLE) + (HAMMER.h / 2) * unit;
  const down = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const ride = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  const hammer = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() - strike.get() * up }] }));
  const struck = useAnimatedStyle(() => ({ opacity: blink.get() }));
  const [wide, high] = [CAPSULE.w + CAPSULE.shade * 2, CAPSULE.h + CAPSULE.shade * 2];
  return (
    <>
      <RoomDark at={at} lamp={lampOf(font, frame, width)} height={tall} lit={lamp} />
      <Moving.View pointerEvents="none" style={[styles.rod, { top: -(ROD.collar.h / 2) * unit }, down]}>
        <MachineRod width={width} unit={unit} lit={lamp} />
      </Moving.View>
      <Moving.View pointerEvents="none" style={[styles.part, { left: -(HAMMER.w / 2) * unit, top: -HAMMER.up * unit }, hammer]} testID="writing-hammer">
        <MachineHammer unit={unit} lit={lamp} />
      </Moving.View>
      <Moving.View pointerEvents="box-none" style={[styles.part, { left: -(wide / 2) * unit, top: -(high / 2) * unit, width: wide * unit, height: high * unit }, ride]} testID="writing-head-typewriter">
        <View pointerEvents="none">
          <MachineCapsule unit={unit} lit={lamp} />
          <Moving.View style={[styles.part, { left: LIGHT_PLACE.x * unit, top: LIGHT_PLACE.y * unit }, struck]}>
            <MachineLight unit={unit} />
          </Moving.View>
          {lamp ? <View testID="writing-lamp" /> : null}
        </View>
        {onLamp ? (
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onLongPress={() => onLamp(!lamp)}
            style={[styles.part, { left: CAPSULE.shade * unit, top: CAPSULE.shade * unit, width: CAPSULE.w * unit, height: CAPSULE.h * unit }]}
            testID="writing-capsule"
          />
        ) : null}
      </Moving.View>
    </>
  );
}

// ── the pens

/**
 * Their drawing, in its own units: its box, where its tip and the rod's middle are, the point that sits under the
 * caret, where its lamp shines from, and how many points a unit is for each point of line height.
 */
const PEN = { w: 24, h: 28, tip: 1, rod: 21, anchor: 12, lamp: { x: 20.4, y: 10.6 }, unit: 1.3 / 28 } as const;

/** The tallest line the head is drawn to, in points: on large writing it keeps the size it has on a letter, or it would hide the words. */
const LARGEST = 27;

/** How long a key's spark lasts, in milliseconds. */
const SPARK_MS = 170;

function PenCarriage({ caret, move, font, frame, width, colors, lamp, at, tall }: CarriageProps & { tall: number }): React.JSX.Element {
  const reduce = useReducedMotion();
  const spark = useSharedValue(0);
  const line = caret?.line ?? 0;
  const size = Math.min(frame.step, LARGEST);
  const unit = size * PEN.unit;
  // The head's tip sits just under the line being typed, so the letters stay clear above it.
  const { x, y } = useRide({ x: caret?.x ?? frame.start, y: frame.top + (line + 1) * frame.step - frame.step * 0.08 + (PEN.rod - PEN.tip) * unit, line, move, strikes: false });
  useTold(at, { x, y });
  useEffect(() => {
    if (lamp && move === 'type' && !reduce) spark.set(withSequence(withTiming(1, { duration: 0 }), glide(0, SPARK_MS)));
  }, [spark, lamp, move, reduce, caret?.x]);

  const down = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const ride = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  const night = luminance(colors.sheet) < 0.2;
  const metal = night ? { rod: '#aab3c5', lit: '#e3e8f2', knob: '#8c95a8' } : { rod: '#4b5058', lit: '#9aa0a8', knob: '#353940' };
  const rodH = Math.max(6, size * 0.34);
  const [headW, headH] = [PEN.w * unit, PEN.h * unit];
  const glow = headW * 1.6;
  return (
    <>
      <RoomDark at={at} lamp={lampOf(font, frame, width)} height={tall} lit={lamp} />
      <Moving.View pointerEvents="none" style={[styles.rod, { top: -rodH / 2, height: rodH }, down]}>
        <Svg width={width} height={rodH} viewBox={`0 0 ${width} ${rodH}`}>
          <Rect x={2} y={rodH / 2 - rodH * 0.22} width={Math.max(0, width - 4)} height={rodH * 0.44} rx={rodH * 0.22} fill={metal.rod} />
          <Rect x={4} y={rodH / 2 - rodH * 0.18} width={Math.max(0, width - 8)} height={rodH * 0.12} rx={rodH * 0.06} fill={metal.lit} />
          <Circle cx={rodH / 2 + 1} cy={rodH / 2} r={rodH / 2 - 0.5} fill={metal.knob} />
          <Circle cx={width - rodH / 2 - 1} cy={rodH / 2} r={rodH / 2 - 0.5} fill={metal.knob} />
        </Svg>
      </Moving.View>
      <Moving.View pointerEvents="none" style={[styles.part, { top: -PEN.rod * unit, left: -PEN.anchor * unit, width: headW, height: headH }, ride]}>
        {lamp ? (
          // The lamp's light caught along the top of the rod either side of the head.
          <View style={[styles.part, { left: PEN.anchor * unit - glow, top: PEN.rod * unit - rodH * 0.2, width: glow * 2, height: rodH * 0.24 }]} testID="writing-lamp">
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
          <Svg width={headW} height={headH} viewBox={`0 0 ${PEN.w} ${PEN.h}`} testID={`writing-head-${font}`}>
            <Head font={font} ink={colors.ink} metal={metal} />
            {lamp ? (
              <>
                <Path d="M16.6 13.2l3.4-3.1 1.6 1.7-3.4 3.1z" fill="#2c2f35" />
                <Circle cx={20.4} cy={10.6} r={3} fill={LAMP_WARM} fillOpacity={0.35} />
                <Circle cx={20.4} cy={10.6} r={1.35} fill="#fff3cf" />
              </>
            ) : null}
          </Svg>
        </View>
        {lamp ? <Spark x={PEN.anchor * unit} y={PEN.tip * unit} size={headH * 0.9} shown={spark} /> : null}
      </Moving.View>
    </>
  );
}

/** A key's spark at the pen's tip: a white-hot flash with a warm halo, gone in a moment. */
function Spark({ x, y, size, shown }: { x: number; y: number; size: number; shown: SharedValue<number> }): React.JSX.Element {
  const r = size / 2;
  const fade = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <Moving.View style={[styles.part, { left: x - r, top: y - r, width: size, height: size }, fade]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="hv-spark" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={1} />
            <Stop offset="0.3" stopColor="#fff4d6" stopOpacity={0.6} />
            <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#hv-spark)" />
      </Svg>
    </Moving.View>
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
  part: { position: 'absolute', overflow: 'visible' },
});
