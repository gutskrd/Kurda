import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  heartArtLayerSvg,
  lessonHeartDrawing,
  potionDrawing,
  potionSvg,
  type HeartArtLayer,
  type Hearts,
  type LessonHeartDrawing,
  type PotionDrawing,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useDirection } from '../reports/direction';
import { pointOrigin } from '../theme/turnPoint';

/**
 * The lesson's hearts and the potion, drawn from the shared art (shared art/hearts.ts) as layers over one frame, as the
 * gift box is (gifts/art.tsx), so a heart can break and fill and a flask can be drunk on the native driver. Each part
 * turns and scales about the pivot the art gives it. Decorative: the words beside them say what they are.
 */

/** A heart breaking, as the verdict sheet rises: its halves tip apart and drop while its chips burst out. */
export const BREAK_MS = 600;
/** A heart filling: its bloom, and its pop from small to a little past full and back. */
export const FILL_MS = 420;
/** Hearts filled together fill one after another, this far apart. */
export const FILL_STAGGER_MS = 180;
/** Under Reduce Motion a heart or a flask only crossfades. */
export const CROSSFADE_MS = 150;
/** A flask drunk: how long its juice takes to go, in steps redrawn, and how far it tips back about its foot. */
export const DRINK_MS = 800;
const DRINK_STEPS = 8;
const TIP_DEG = -25;

type Motion = Animated.WithAnimatedObject<ViewStyle>;
type Pivot = readonly [number, number];

const hearts = new Map<number, LessonHeartDrawing>();
function heartDrawing(size: number): LessonHeartDrawing {
  let d = hearts.get(size);
  if (!d) {
    d = lessonHeartDrawing({ size, idPrefix: `lh${size}` });
    hearts.set(size, d);
  }
  return d;
}

const flasks = new Map<string, PotionDrawing>();
function flaskDrawing(size: number, level: number): PotionDrawing {
  const key = `${size}|${level}`;
  let d = flasks.get(key);
  if (!d) {
    d = potionDrawing({ size, level, idPrefix: `pt${size}` });
    flasks.set(key, d);
  }
  return d;
}

/** One layer in its own box over the frame, turned and scaled about `pivot`. */
function Layer({ layer, pivot, unit, style, testID }: { layer: HeartArtLayer; pivot: Pivot; unit: number; style?: Motion; testID?: string }): React.JSX.Element {
  const xml = useMemo(() => heartArtLayerSvg(layer), [layer]);
  const { x, y, w, h } = layer.box;
  const place: ViewStyle = {
    position: 'absolute',
    left: x * unit,
    top: y * unit,
    width: w * unit,
    height: h * unit,
    transformOrigin: pointOrigin((pivot[0] - x) * unit, (pivot[1] - y) * unit),
  };
  return (
    <Animated.View style={[place, style]} pointerEvents="none" testID={testID}>
      <SvgXml xml={xml} width={w * unit} height={h * unit} />
    </Animated.View>
  );
}

type HeartPlay = 'rest' | 'break' | 'fill';

/**
 * One lesson heart at `size` points: the glass socket, and the heart of juice in it while `full`. Going empty it breaks
 * (`BREAK_MS`): the full heart gives way to its two halves, which tip apart about their lower tips and drop a little as
 * they fade, while its chips burst out and fade, leaving the socket. Going full it fills after `delayMs` with its bloom
 * behind it and a small pop. `filling` plays the fill as it first appears, as a lesson started again does. Under Reduce
 * Motion both are a quick crossfade. It never takes a touch, so nothing waits on it.
 */
export function LessonHeart({
  size,
  full,
  delayMs = 0,
  filling = false,
  testID,
}: {
  size: number;
  full: boolean;
  delayMs?: number;
  filling?: boolean;
  testID?: string;
}): React.JSX.Element {
  const drawing = heartDrawing(size);
  const reduce = useReducedMotion();
  const unit = size / drawing.view.w;
  // What it shows and what it is doing, changed in the render that changes `full` so the delay is the one asked then.
  const [shown, setShown] = useState<{ full: boolean; play: HeartPlay; delay: number }>(() => ({ full, play: filling && full ? 'fill' : 'rest', delay: delayMs }));
  if (shown.full !== full) setShown({ full, play: full ? 'fill' : 'break', delay: delayMs });
  const p = useRef(new Animated.Value(shown.play === 'rest' ? 1 : 0)).current;
  const { play, delay } = shown;

  useEffect(() => {
    if (play === 'rest') return;
    p.setValue(0);
    const ms = reduce ? CROSSFADE_MS : play === 'break' ? BREAK_MS : FILL_MS;
    const run = Animated.timing(p, {
      toValue: 1,
      duration: ms,
      delay: play === 'fill' ? delay : 0,
      // The halves tip on a spring's overshoot; a fill eases out, its pop drawn by the stops below.
      easing: play === 'break' && !reduce ? Easing.out(Easing.back(1.3)) : Easing.out(Easing.quad),
      useNativeDriver: true,
      isInteraction: false,
    });
    run.start(({ finished }) => {
      if (finished) setShown((was) => (was.play === play ? { ...was, play: 'rest' } : was));
    });
    return () => run.stop();
  }, [play, delay, reduce, p]);

  const { layers, pivots } = drawing;
  const layer = (id: keyof typeof layers, style?: Motion) => <Layer key={id} layer={layers[id]} pivot={pivots[id]} unit={unit} style={style} />;
  const clamp = 'clamp' as const;
  let parts: React.ReactNode;
  if (play === 'break' && reduce) {
    parts = layer('heart', { opacity: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: clamp }) });
  } else if (play === 'break') {
    const fade = p.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1, 0], extrapolate: clamp });
    const drop = p.interpolate({ inputRange: [0, 1], outputRange: [0, 12 * unit] });
    const half = (side: -1 | 1): Motion => ({
      opacity: fade,
      transform: [
        { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, 6 * side * unit] }) },
        { translateY: drop },
        { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${24 * side}deg`] }) },
      ],
    });
    parts = [
      layer('left', half(-1)),
      layer('right', half(1)),
      layer('shards', {
        opacity: p.interpolate({ inputRange: [0, 0.12, 0.6, 1], outputRange: [0, 1, 0.8, 0], extrapolate: clamp }),
        transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.3] }) }],
      }),
    ];
  } else if (play === 'fill' && reduce) {
    parts = layer('heart', { opacity: p });
  } else if (play === 'fill') {
    parts = [
      layer('shine', {
        opacity: p.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0], extrapolate: clamp }),
        transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.15] }) }],
      }),
      layer('heart', {
        opacity: p.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: clamp }),
        transform: [{ scale: p.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0.7, 1.08, 1] }) }],
      }),
    ];
  } else {
    parts = full ? layer('heart') : null;
  }

  return (
    <View style={{ width: size, height: size }} pointerEvents="none" testID={testID ? `${testID}-${full ? 'full' : 'empty'}${play === 'rest' ? '' : `-${play}`}` : undefined}>
      {layer('socket')}
      {parts}
    </View>
  );
}

/**
 * A lesson's hearts in a row, full ones first and lost ones last, from the reading side. Hearts filled together fill
 * one after another (`FILL_STAGGER_MS`); `fillFrom` fills the ones from there as the row first appears, `startMs` in.
 */
export function HeartRow({
  hearts,
  size,
  gap = 2,
  fillFrom,
  startMs = 0,
  testID,
}: {
  hearts: Hearts;
  size: number;
  gap?: number;
  fillFrom?: number;
  startMs?: number;
  testID?: string;
}): React.JSX.Element {
  const dir = useDirection();
  // The hearts as they stood before this change, so the ones filling now are staggered from the first of them.
  const before = useRef(fillFrom ?? hearts.left);
  const from = before.current;
  useEffect(() => {
    before.current = hearts.left;
  }, [hearts.left]);
  return (
    <View style={[styles.row, { flexDirection: dir.row, gap }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      {Array.from({ length: hearts.max }, (_, i) => (
        <LessonHeart
          key={i}
          size={size}
          full={i < hearts.left}
          filling={fillFrom !== undefined && i >= fillFrom && i < hearts.left}
          delayMs={startMs + Math.max(0, i - from) * FILL_STAGGER_MS}
          testID={testID ? `${testID}-${i}` : undefined}
        />
      ))}
    </View>
  );
}

/** The heart's bloom alone, `size` across, behind something kept or found: a flawless lesson's hearts, a potion. */
export function HeartBloom({ size, style }: { size: number; style?: Motion }): React.JSX.Element {
  const drawing = heartDrawing(size);
  return (
    <Animated.View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Layer layer={drawing.layers.shine} pivot={drawing.pivots.shine} unit={size / drawing.view.w} />
    </Animated.View>
  );
}

/** The potion standing full, as one picture: for its row and a chest. */
export function PotionArt({ size, testID }: { size: number; testID?: string }): React.JSX.Element {
  const xml = useMemo(() => potionSvg({ size, idPrefix: `ps${size}` }), [size]);
  return (
    <View style={{ width: size, height: size }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}

/**
 * A potion that can be drunk. Standing, it is the whole flask; `drinking` tips it back about its foot as if drunk, pops
 * its cork up and away, and lowers its juice from full to empty over `DRINK_MS`, redrawn in steps, with its bubbles
 * rising. Under Reduce Motion the full flask crossfades into the empty one, and nothing moves.
 */
export function PotionFlask({ size, drinking = false, testID }: { size: number; drinking?: boolean; testID?: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const [level, setLevel] = useState(1);
  const tip = useRef(new Animated.Value(0)).current;
  const cork = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!drinking) {
      setLevel(1);
      tip.setValue(0);
      cork.setValue(0);
      fade.setValue(0);
      return;
    }
    if (reduce) {
      const run = Animated.timing(fade, { toValue: 1, duration: CROSSFADE_MS, easing: Easing.linear, useNativeDriver: true });
      run.start();
      return () => run.stop();
    }
    const run = Animated.parallel([
      Animated.spring(tip, { toValue: 1, damping: 12, stiffness: 160, mass: 1, useNativeDriver: true }),
      Animated.timing(cork, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    run.start();
    let step = 0;
    const each = setInterval(() => {
      step += 1;
      setLevel(Math.max(0, 1 - step / DRINK_STEPS));
      if (step >= DRINK_STEPS) clearInterval(each);
    }, DRINK_MS / DRINK_STEPS);
    return () => {
      run.stop();
      clearInterval(each);
    };
  }, [drinking, reduce, tip, cork, fade]);

  const frame = { width: size, height: size };
  if (reduce && drinking) {
    return (
      <View style={frame} pointerEvents="none" testID={testID ? `${testID}-drinking` : testID}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
          <Flask size={size} level={1} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Flask size={size} level={0} />
        </Animated.View>
      </View>
    );
  }
  const tipped: Motion = { transform: [{ rotate: tip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${TIP_DEG}deg`] }) }] };
  const corked: Motion = {
    opacity: cork.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1, 0], extrapolate: 'clamp' }),
    transform: [{ translateY: cork.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.22] }) }, { rotate: cork.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-30deg'] }) }],
  };
  const rising: Motion = {
    opacity: cork.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }),
    transform: [{ translateY: cork.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.1] }) }],
  };
  return (
    <View style={frame} pointerEvents="none" testID={drinking && testID ? `${testID}-drinking` : testID}>
      <Flask size={size} level={level} tipped={drinking ? tipped : undefined} corked={drinking ? corked : undefined} rising={drinking ? rising : undefined} />
    </View>
  );
}

/** The flask's layers at one level: the glow behind, then the glass and what is in it, turned about the foot as one. */
function Flask({ size, level, tipped, corked, rising }: { size: number; level: number; tipped?: Motion; corked?: Motion; rising?: Motion }): React.JSX.Element {
  const drawing = flaskDrawing(size, level);
  const unit = size / drawing.view.w;
  const { layers, pivots } = drawing;
  const foot = pivots.back;
  const part = (id: keyof typeof layers, style?: Motion) => <Layer key={id} layer={layers[id]} pivot={pivots[id]} unit={unit} style={style} />;
  return (
    <>
      {part('glow')}
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: pointOrigin(foot[0] * unit, foot[1] * unit) }, tipped]}>
        {part('back')}
        {part('liquid')}
        {part('bubbles', rising)}
        {part('front')}
        {part('tag')}
        {part('cork', corked)}
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center' },
});
