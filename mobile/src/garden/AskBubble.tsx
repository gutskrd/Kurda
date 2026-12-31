/**
 * The bubbles over the garden, with a picture of what would be liked: nothing in them needs reading, and what is there is
 * ticked. `AskBubble` stands over Hevalo at his apple tree, or over an animal that asks for itself; it grows out of whoever asks
 * and goes back once it has it all. `WishBubble` is the small one over the animal still to come, with what it still
 * waits for: what is missing, or the lesson that brings it.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import {
  HEVALO_HEAD,
  WAITING_PLACE,
  gardenCamera,
  likePictureOf,
  visitorHead,
  wantPictureOf,
  type GardenAsk,
  type GardenLevel,
  type GardenPictureName,
  type GardenVisitorKey,
  type WaitingVisitor,
} from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { radii } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { GARDEN_PICTURE_FILES } from './pictureFiles';
import type { Point } from './arc';

/** One thing he asks for, its picture a little smaller, and the air round them all; at a feast three stand closer. */
const WANT = 44;
const WANT_OF_MANY = 34;
const WISHED = 28;
const ART = 0.86;
const PAD = 5;
const sizeOf = (wants: number): number => (wants > 2 ? WANT_OF_MANY : WANT);
/** The corner that points at him: a square stood on its tip, sunk so far that its side corners meet the round edge. */
const TAIL = 14;
const TAIL_OF_SMALL = 11;
const tailOf = (size: number): number => (size === WISHED ? TAIL_OF_SMALL : TAIL);
const TAIL_HALF = TAIL / Math.SQRT2;
const TAIL_SUNK = 2;
const tailOut = (size: number): number => tailOf(size) / Math.SQRT2 - TAIL_SUNK;
/** How far the bubble keeps from the picture's sides, and its tip from his head. */
const EDGE = 8;
const OFF = 1;
const TICK = 18;
/** In with a little overshoot, and out again sooner. */
const IN_MS = 280;
const OUT_MS = 160;

/** How far its tip stands in from its left end: under the middle of a round one, and where a long one's straight edge begins, so it spreads over the tree and leaves the oven beside him to be seen. */
const tipIn = (wide: number, tall: number): number => Math.min(wide / 2, tall / 2 + TAIL_HALF);

/** What an animal standing on the hill is known by here. */
type Standing = { kind: GardenVisitorKey; u: number; v: number };
/** The head the bubble of an ask stands over, in scene units: the animal's that asks, else Hevalo's. */
export function askerHead(ask: Pick<GardenAsk, 'who'>, animals: readonly Standing[]): readonly [number, number] {
  const animal = ask.who && animals.find((a) => a.kind === ask.who);
  return animal ? visitorHead(animal) : HEVALO_HEAD;
}

/** Where the bubble stands in a scene `width` points wide: its body, and where its tip meets the head it is `over`. */
export function askBox(level: GardenLevel, width: number, wants: number, over = HEVALO_HEAD, size = sizeOf(wants)): { left: number; top: number; width: number; height: number; tip: Point } {
  const view = gardenCamera(level);
  const k = width / view.width;
  const tip = { x: (over[0] - view.left) * k, y: (over[1] - view.top) * k - OFF };
  const wide = wants * size + 2 * PAD;
  const tall = size + 2 * PAD;
  return { left: Math.max(EDGE, Math.min(width - EDGE - wide, tip.x - tipIn(wide, tall))), top: tip.y - tailOut(size) - tall, width: wide, height: tall, tip };
}

/** The middle of the `at`th thing in the bubble, which is where it is handed to. */
export function wantPoint(level: GardenLevel, width: number, wants: number, at: number, over = HEVALO_HEAD): Point {
  const box = askBox(level, width, wants, over);
  return { x: box.left + PAD + sizeOf(wants) * (at + 0.5), y: box.top + box.height / 2 };
}

export function AskBubble({
  ask,
  animals = [],
  level,
  width,
  label,
  onPress,
}: {
  /** what is asked for now, or null for nothing, when the bubble goes */
  ask: GardenAsk | null;
  /** the animals on the hill, one of which may be asking */
  animals?: readonly Standing[];
  level: GardenLevel;
  /** the scene's width in points */
  width: number;
  label: string;
  onPress: () => void;
}): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(ask);
  const pop = useAnimated(0);
  // The same ask with one thing more handed over only gains its tick.
  if (ask !== null && ask !== shown && ask.n === shown?.n) setShown(ask);
  const n = ask?.n ?? null;
  const showing = shown?.n ?? null;
  const next = useRef(ask);
  useEffect(() => {
    next.current = ask;
  });
  useEffect(() => {
    if (reduce) {
      pop.setValue(1);
      setShown(next.current);
      return;
    }
    if (n === showing) {
      const grow = Animated.timing(pop, { toValue: 1, duration: IN_MS, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true });
      if (n !== null) grow.start();
      return () => grow.stop();
    }
    const go = Animated.timing(pop, { toValue: 0, duration: showing === null ? 0 : OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true });
    go.start(({ finished }) => finished && setShown(next.current));
    return () => go.stop();
  }, [n, showing, reduce, pop]);
  if (!shown) return null;
  const box = askBox(level, width, shown.wants.length, askerHead(shown, animals));
  const size = sizeOf(shown.wants.length);
  const least = tipIn(box.width, box.height);
  const tip = Math.max(least, Math.min(box.width - least, box.tip.x - box.left));
  return (
    <Animated.View
      style={[
        styles.bubble,
        {
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
          transformOrigin: [tip, box.height + tailOut(size), 0],
          opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
        },
      ]}
      pointerEvents={n === showing ? 'auto' : 'none'}
    >
      <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.press} testID="garden-bubble">
        <Pictured tip={tip} size={size} things={shown.wants.map((want) => ({ name: want, picture: wantPictureOf(want), there: shown.given.includes(want) }))} />
      </PressableScale>
    </Animated.View>
  );
}

/** The paper with its tip, and on it the pictures, those that are there already pale behind their tick. */
function Pictured({ tip, size, things }: { tip: number; size: number; things: ReadonlyArray<{ name: string; picture: GardenPictureName; there: boolean }> }): React.JSX.Element {
  const tail = [styles.tail, { left: tip - tailOf(size) / 2, bottom: TAIL_SUNK - tailOf(size) / 2, width: tailOf(size), height: tailOf(size) }];
  return (
    <>
      {/* The tip again over the body, whose shadow would otherwise part the two. */}
      <View style={[tail, styles.raised]} />
      <View style={[styles.body, styles.raised]} />
      <View style={tail} />
      <View style={styles.wants}>
        {things.map(({ name, picture, there }, i) => (
          <View key={`${name}-${i}`} style={[styles.want, { width: size, height: size }]} testID={`garden-bubble-${name}`}>
            <Image source={GARDEN_PICTURE_FILES[picture]} resizeMode="contain" style={[{ width: size * ART, height: size * ART }, there ? styles.given : null]} />
            {there ? (
              <View style={styles.tick} testID={`garden-bubble-given-${name}`}>
                <Icon name="check" size={12} color="#ffffff" />
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </>
  );
}

/** The animal under it is the button a screen reader finds; for a finger the bubble is one with it. */
export function WishBubble({ waiting, level, width, onPress }: { waiting: Pick<WaitingVisitor, 'kind' | 'likes'>; level: GardenLevel; width: number; onPress: () => void }): React.JSX.Element {
  const missing = waiting.likes.filter(({ there }) => !there);
  const box = askBox(level, width, Math.max(1, missing.length), visitorHead({ kind: waiting.kind, u: WAITING_PLACE[0], v: WAITING_PLACE[1] }), WISHED);
  const least = tipIn(box.width, box.height);
  const tip = Math.max(least, Math.min(box.width - least, box.tip.x - box.left));
  return (
    <View style={[styles.bubble, { left: box.left, top: box.top, width: box.width, height: box.height }]} {...decorative()}>
      <PressableScale onPress={onPress} style={styles.press} testID="garden-wish">
        <Pictured tip={tip} size={WISHED} things={missing.map(({ like }) => ({ name: like, picture: likePictureOf(like), there: false }))} />
        {missing.length === 0 ? (
          <View style={styles.lesson} testID="garden-wish-lesson">
            <Icon name="book-fill" size={WISHED * ART} color={GREEN} />
          </View>
        ) : null}
      </PressableScale>
    </View>
  );
}

const PAPER = '#fffdf5';
const GREEN = '#00863b';
const styles = StyleSheet.create({
  bubble: { position: 'absolute' },
  raised: { shadowColor: '#12281e', shadowOpacity: 0.28, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  press: { flex: 1 },
  body: { ...StyleSheet.absoluteFill, borderRadius: radii.pill, backgroundColor: PAPER },
  wants: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: PAD },
  tail: { position: 'absolute', borderBottomRightRadius: radii.xs / 2, backgroundColor: PAPER, transform: [{ rotate: '45deg' }] },
  want: { alignItems: 'center', justifyContent: 'center' },
  given: { opacity: 0.45 },
  tick: { position: 'absolute', right: 1, bottom: 1, width: TICK, height: TICK, borderRadius: TICK / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: GREEN },
  lesson: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
