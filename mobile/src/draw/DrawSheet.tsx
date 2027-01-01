import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { PAPER_W, broadLineAt, fillFrom, sameHand, type LetterPaper, type Paint, type PaperStroke } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { PaperPicture, useSheetColors } from '../letters/PaperSheet';
import { cardLift } from '../theme/floating';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { DrawCanvas, type Settled } from './DrawCanvas';
import { heldIn, laidOn, strokeOf, wholeScale, type Pen, type Stage, type View as Lie } from './drawKit';
import { coatsOf, drawingPicture, maskOf } from './ink';
import { useHand, type InHand, type LiveLine } from './useHand';

/**
 * A sheet under a hand: it lies in sight from edge to edge, one finger draws on it or tips the bucket out, and two bring it
 * closer and move it. Its host keeps what is drawn and says what else lies on it: on the drawing page (DrawPage.tsx) the
 * writer's own words and stickers, on a board made together (joint/) what everybody laid.
 */

/** What lies on the sheet is laid out this much larger than it is shown at first, to stay sharp up close. */
export const SHARP = 2;
/** How long poured paint takes to spread, in milliseconds. */
const SPREADS = 340;

/** Where the sheet is, for what is laid on it. */
export interface SheetAt {
  /** Points to a page unit with the sheet whole. */
  scale: number;
  stage: Stage;
  /** Where it lies this moment, on the phone's own thread, and whether fingers have it. */
  view: SharedValue<Lie>;
  moving: SharedValue<boolean>;
  /** Where it lay when it was last let go of: points to a page unit, and its corner on the stage. */
  frame: { scale: number; left: number; top: number };
}

export interface SheetHandle {
  /** The whole sheet in sight. */
  whole: () => void;
  /** Brings a place on it, in page units, to the middle, this many times larger than whole. */
  look: (x: number, y: number, zoom: number) => void;
  /** The place on it, in page units, that is in the middle of what is in sight. */
  middle: () => { x: number; y: number };
}

export interface DrawSheetProps {
  ref?: Ref<SheetHandle>;
  paper: LetterPaper;
  /** How deep it is, in page units, and what it is called. */
  length: number;
  label: string;
  /** All that is drawn on it, in the order it was. */
  strokes: readonly PaperStroke[];
  /** Whose lines this hand's are, where several draw on it (`PaperStroke.hand`). */
  hand?: number;
  /** What a finger does: draws with this, tips out the bucket in `paint`, or only moves the sheet. */
  does: Pen | 'pour' | 'move';
  paint: Paint;
  /** How many more points and lines it takes. */
  room: number;
  linesLeft: number;
  /** A line, or paint poured; `n` is the line's number among those drawn here, as in `onLines`. */
  onStroke: (stroke: PaperStroke, n: number | null) => void;
  /** The bucket was tipped on a line broad enough to be painted itself, by its place among `strokes`. */
  onRepaint?: (at: number) => void;
  /** A tap on the sheet while a finger only moves it, in page units. */
  onTap?: (x: number, y: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onNeat?: () => void;
  /** The phone took the finger for a swipe of its own. */
  onTaken?: () => void;
  /** Whether it is larger than whole. */
  onClose?: (close: boolean) => void;
  /** A place in page units to keep in the middle, close enough to read, as while words are written there. */
  near?: { x: number; y: number } | null;
  /** The lines under the finger as they grow, on the phone's own thread. */
  onLines?: (lines: SharedValue<LiveLine[]>) => ReactNode;
  /** What lies under the lines, right over them, and on top; `words` is laid out at a size and moves with the sheet by itself. */
  under?: (at: SheetAt) => ReactNode;
  over?: (at: SheetAt) => ReactNode;
  words?: (scale: number) => ReactNode;
  things?: (at: SheetAt) => ReactNode;
  children?: ReactNode;
  testID?: string;
}

export function DrawSheet({
  ref, paper, length, label, strokes, hand: whose = 0, does, paint, room, linesLeft, onStroke, onRepaint, onTap, onUndo, onRedo, onNeat, onTaken, onClose, near = null, onLines, under, over, words, things, children, testID,
}: DrawSheetProps): React.JSX.Element {
  const { t, rtl } = useI18n();
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);
  const { tone } = paper;
  const [stage, setStage] = useState<Stage>({ width: 0, height: 0 });
  const [close, setClose] = useState(false);
  const scale = stage.width > 0 ? wholeScale(stage, length) : 0;
  const pen = typeof does === 'string' ? null : does;
  const moves = does === 'move';
  // A line may begin beside the sheet, at the very edge of the screen, and come in from there.
  const beside = moves ? 0 : BESIDE;

  const inHand = useMemo<InHand | null>(
    () => (scale > 0 ? { pen, coats: pen ? coatsOf(pen, tone) : [], mask: pen?.tool === 'eraser' ? maskOf(pen) : [], moves, scale, length, stage, room, strokes: linesLeft, beside } : null),
    [pen, moves, tone, scale, length, stage, room, linesLeft, beside],
  );

  const pouring = useRef<{ x: number; y: number; far: number } | null>(null);
  const spread = useSharedValue(1);
  const pour = (x: number, y: number): void => {
    if (moves) {
      onTap?.(x, y);
      return;
    }
    // A tap on a line broad enough to hit paints the line itself; nobody paints another hand's.
    const at = broadLineAt(x, y, strokes);
    if (at >= 0) {
      if (strokes[at]!.color === paint || !sameHand(strokes[at]!, { hand: whose })) return;
      haptic('strike');
      onRepaint?.(at);
      return;
    }
    if (room < 2 || linesLeft < 1) return;
    const points = fillFrom(x, y, strokes, length);
    if (!points || points.length / 2 > room) return;
    haptic('strike');
    let far = 0;
    for (let i = 0; i < points.length; i += 2) far = Math.max(far, Math.hypot(points[i]! - x, points[i + 1]! - y));
    pouring.current = { x, y, far };
    onStroke({ tool: 'fill', color: paint, width: 1, points }, null);
  };

  const hand = useHand(inHand, {
    onStroke: ({ points, press, scale: near, neat }, held, n) => onStroke(neat ? { ...held, points, ...(press ? { press } : {}) } : strokeOf({ points, press }, held, near), n),
    onPour: pour,
    onUndo,
    onRedo,
    onNeat: () => {
      haptic('select');
      onNeat?.();
    },
    onTaken: () => onTaken?.(),
  });
  const { view, moving } = hand;

  const picture = useMemo(() => drawingPicture(strokes, tone), [strokes, tone]);
  // What the others drew stays where this hand's eraser goes.
  const rubs = pen?.tool === 'eraser';
  const others = useMemo(() => {
    const theirs = rubs ? strokes.filter((stroke) => !sameHand(stroke, { hand: whose })) : [];
    return theirs.length > 0 ? drawingPicture(theirs, tone) : null;
  }, [rubs, strokes, whose, tone]);
  const settled = useSharedValue<Settled>({ picture, others, version: 0, added: null, next: 0, pour: null });
  const shown = useRef({ picture, strokes, tone, version: 0 });
  useLayoutEffect(() => {
    const was = shown.current;
    const version = was.picture === picture ? was.version : was.version + 1;
    const poured = was.picture === picture ? null : pouring.current;
    pouring.current = null;
    const laid = was.picture === picture || was.tone !== tone ? null : laidOn(was.strokes, strokes);
    const added = laid && drawingPicture(laid, tone);
    shown.current = { picture, strokes, tone, version };
    const spreads = poured && !reduce ? { was: was.picture, ...poured } : null;
    const next = hand.first;
    scheduleOnUI(() => {
      'worklet';
      if (spreads) spread.set(0);
      settled.set({ picture, others, version, added, next, pour: spreads });
      if (spreads) spread.set(withTiming(1, { duration: SPREADS, easing: Easing.out(Easing.quad) }));
    });
  }, [picture, strokes, tone, others, hand.first, reduce, settled, spread]);

  // ── where it lies

  const sheet = useSheetColors(paper);
  const wide = PAPER_W * scale * SHARP;
  const lies = useAnimatedStyle(() => {
    const { zoom, x, y } = view.get();
    return { transform: [{ translateX: x }, { translateY: y }, { scale: zoom / SHARP }] };
  });
  const [rest, setRest] = useState<Lie>({ zoom: 1, x: 0, y: 0 });
  useAnimatedReaction(
    () => ({ still: !moving.get(), ...view.get() }),
    ({ still, zoom, x, y }, was) => {
      if (still && (!was?.still || was.zoom !== zoom || was.x !== x || was.y !== y)) scheduleOnRN(setRest, { zoom, x, y });
    },
  );
  useAnimatedReaction(
    () => view.get().zoom > 1.02 && !moving.get(),
    (now, was) => {
      if (now !== (was ?? false)) scheduleOnRN(setClose, now);
    },
  );
  const told = useRef(false);
  useLayoutEffect(() => {
    if (told.current === close) return;
    told.current = close;
    onClose?.(close);
  }, [close, onClose]);

  const lay = (to: Lie): void => {
    const held = heldIn(to, stage, scale, length);
    scheduleOnUI(() => {
      'worklet';
      view.set(held);
    });
  };
  const whole = (): void => {
    lay({ zoom: 1, x: 0, y: 0 });
    setClose(false);
  };
  // Kept there as the stage changes under it, as when the keyboard comes; where it is moved to meanwhile is the hand's.
  const comesNear = near !== null;
  const [nearTo, setNearTo] = useState(near);
  if ((nearTo !== null) !== comesNear) setNearTo(near);
  const wasNear = useRef(false);
  const settle = useSteady(() => {
    const to = nearTo;
    if (scale === 0 || (!to && !wasNear.current)) return;
    wasNear.current = to !== null;
    if (!to) return whole();
    const zoom = Math.max(1, stage.width / (PAPER_W * scale));
    lay({ zoom, x: stage.width / 2 - to.x * scale * zoom, y: stage.height / 2 - to.y * scale * zoom });
  });
  useEffect(() => settle(), [comesNear, stage, settle]);
  useImperativeHandle(ref, () => ({
    whole,
    look: (x, y, zoom) => lay({ zoom, x: stage.width / 2 - x * scale * zoom, y: stage.height / 2 - y * scale * zoom }),
    middle: () => {
      const near = scale * rest.zoom || 1;
      return { x: Math.max(0, Math.min(PAPER_W, (stage.width / 2 - rest.x) / near)), y: Math.max(0, Math.min(length, (stage.height / 2 - rest.y) / near)) };
    },
  }));

  const at: SheetAt = { scale, stage, view, moving, frame: { scale: scale * rest.zoom, left: rest.x, top: rest.y } };
  const touched = (
    <GestureDetector gesture={hand.gesture}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={StyleSheet.absoluteFill} testID={id('canvas')} />
    </GestureDetector>
  );
  return (
    <View style={styles.room}>
      <View style={styles.stage} testID={id('stage')} onLayout={(e) => setStage({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        {scale > 0 ? (
          <>
            <Moving.View {...decorative()} pointerEvents="none" style={[styles.sheet, cardLift, { width: wide, height: length * scale * SHARP, backgroundColor: sheet.sheet }, lies]}>
              <PaperPicture paper={paper} length={length} width={wide} />
            </Moving.View>
            {/* A finger that only moves the sheet reaches what lies on it first. */}
            {moves ? touched : null}
            {under?.(at)}
            <DrawCanvas stage={stage} scale={scale} length={length} view={view} moving={moving} settled={settled} lines={hand.lines} spread={spread} />
            {onLines?.(hand.lines)}
            {over?.(at)}
            {words ? (
              <Moving.View {...decorative()} pointerEvents="none" style={[styles.sheet, { width: wide, height: length * scale * SHARP }, lies]}>
                {words(scale * SHARP)}
              </Moving.View>
            ) : null}
            {things?.(at)}
          </>
        ) : null}
        {children}
      </View>
      {moves || scale === 0 ? null : touched}
      {close ? (
        <PressableScale
          onPress={() => {
            haptic('select');
            whole();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('letters.paper.whole')}
          testID={id('whole')}
          style={[styles.whole, rtl ? styles.atLeft : styles.atRight, cardLift, { backgroundColor: colors.surfaceRaised }]}
        >
          <Icon name="frame-corners" size={24} color={colors.textPrimary} />
        </PressableScale>
      ) : null}
    </View>
  );
}
/** The room beside the stage, in points. */
const BESIDE = spacing.sm;

const styles = StyleSheet.create({
  room: { flex: 1, marginBottom: spacing.sm },
  stage: { flex: 1, marginHorizontal: BESIDE, overflow: 'hidden', borderRadius: radii.xs },
  sheet: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left', overflow: 'hidden' },
  whole: { position: 'absolute', bottom: spacing.sm, width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  atLeft: { left: BESIDE + spacing.sm },
  atRight: { right: BESIDE + spacing.sm },
});
