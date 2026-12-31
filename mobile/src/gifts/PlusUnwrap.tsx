import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutRectangle, type ViewStyle } from 'react-native';
import { AnimatedText } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import {
  PLUS_UNWRAP_GLOW,
  PLUS_UNWRAP_LOOK,
  PLUS_UNWRAP_PARTS,
  PLUS_UNWRAP_RAYS_REST,
  PLUS_UNWRAP_REDUCED_MS,
  plusUnwrapDrawing,
  plusUnwrapPlay,
  plusUnwrapPoseAt,
  type GiftLoopKey,
  type GiftLoopPose,
  type PlusGiftTerm,
  type PlusUnwrapPart,
  type PlusUnwrapPlay,
  type PlusUnwrapSettle,
} from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useDirection } from '../reports/direction';
import { spacing, typography } from '../theme/tokens';
import { GiftLight } from './GiftLight';
import { pointOrigin } from '../theme/turnPoint';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';

/** The stage's side in points, over the art's 120 units. */
const STAGE = 200;
const UNIT = STAGE / 120;
/** The seal beside the name, in points: the size a member's seal is worn at next to a title. */
const SEAL = 24;
/** The seal's drawn width at its full size, in stage units: the rosette of radius 16. */
const SEAL_UNITS = 32;
/** The line the name stands on under the stage. */
const NAME_LINE = 40;

type Motion = Animated.WithAnimatedObject<ViewStyle>;

/** A layer's track as a style on the play's clock, running 0 to 1; what never changes along it stays a number. */
function styleOf(keys: readonly GiftLoopKey[], clock: Animated.Value): Motion {
  const inputRange = keys.map((k) => k.at);
  const along = (pick: (k: GiftLoopKey) => number): Animated.AnimatedInterpolation<number> | number => {
    const out = keys.map(pick);
    return out.every((v) => v === out[0]) ? (out[0] ?? 0) : clock.interpolate({ inputRange, outputRange: out, extrapolate: 'clamp' });
  };
  const rots = keys.map((k) => k.rot);
  const rotate = rots.every((v) => v === rots[0]) ? `${rots[0] ?? 0}deg` : clock.interpolate({ inputRange, outputRange: rots.map((r) => `${r}deg`), extrapolate: 'clamp' });
  return {
    opacity: along((k) => k.o),
    transform: [{ translateX: along((k) => k.x * UNIT) }, { translateY: along((k) => k.y * UNIT) }, { rotate }, { scaleX: along((k) => k.sx) }, { scaleY: along((k) => k.sy) }],
  } as Motion;
}

/** One pose held still, for Reduce Motion. */
function still(pose: GiftLoopPose): ViewStyle {
  return {
    opacity: pose.o,
    transform: [{ translateX: pose.x * UNIT }, { translateY: pose.y * UNIT }, { rotate: `${pose.rot}deg` }, { scaleX: pose.sx }, { scaleY: pose.sy }],
  };
}

/**
 * Under Reduce Motion nothing moves: the card stands open in its light and the seal is already beside the name, as the
 * shared play leaves them, the leaves and the flight never seen.
 */
function stillPose(play: PlusUnwrapPlay, part: PlusUnwrapPart): GiftLoopPose {
  if (part === 'seal') return plusUnwrapPoseAt(play, part, play.ms);
  const open = plusUnwrapPoseAt(play, part, play.burstMs + 400);
  return part === 'sealShadow' || part === 'sparks' ? { ...open, o: 0 } : open;
}

/**
 * Hevalo+ given as a gift, opening (shared art/plus-unwrap.ts): a card bound in teal and gold, held shut by the member's
 * rosette as its seal. The seal is pressed, the leaves swing open on a warm light, the rosette rises and turns in it (a
 * year's ringed by twelve gold beads), then flies down to settle beside the person's own name, at the size their seal is
 * worn there. The phone is felt as the seal is pressed, as the light breaks out and as it lands, with the reward chime;
 * the rays then sink, so the name and the words over them read calmly. `skipped` (a tap) goes straight to the seal
 * beside the name. Under Reduce Motion the open card and the settled seal show at once, still felt and heard. Each part is its own small picture over one stage,
 * moved on the native driver. Decorative: the words round it say what came.
 */
export function PlusUnwrapStage({
  term,
  name,
  colour,
  reduce,
  skipped,
  onSettled,
}: {
  term: PlusGiftTerm;
  /** the person's own name, which the seal comes to rest beside */
  name: string;
  /** the name's colour, the night's own */
  colour: string;
  reduce: boolean;
  skipped: boolean;
  /** the seal is beside the name: the words come up */
  onSettled: () => void;
}): React.JSX.Element {
  const dir = useDirection();
  const drawing = useMemo(() => plusUnwrapDrawing(term, { idPrefix: `plus-unwrap-${term}-` }), [term]);
  const xml = useMemo(() => {
    const picture = (id: PlusUnwrapPart): string => {
      const { box, markup } = drawing.layers[id];
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${markup}</svg>`;
    };
    return Object.fromEntries(PLUS_UNWRAP_PARTS.map((id) => [id, picture(id)])) as Record<PlusUnwrapPart, string>;
  }, [drawing]);
  // Where the seal comes to rest: the middle of the room left for it beside the name, once laid out.
  const [line, setLine] = useState<LayoutRectangle | null>(null);
  const [spot, setSpot] = useState<LayoutRectangle | null>(null);
  const settle = useMemo<PlusUnwrapSettle | undefined>(
    () => (line && spot ? { to: [(line.x + spot.x + spot.width / 2) / UNIT, (line.y + spot.y + spot.height / 2) / UNIT], scale: SEAL / (SEAL_UNITS * UNIT) } : undefined),
    [line, spot],
  );
  const play = useMemo(() => plusUnwrapPlay(term, settle), [term, settle]);
  const clock = useAnimated(reduce ? 1 : 0);
  const rays = useAnimated(1);
  const nameIn = useAnimated(0);
  const [lit, setLit] = useState(reduce);
  const [landed, setLanded] = useState(false);
  const landedRef = useRef(false);
  const settled = useRef(onSettled);
  useNewest(settled, onSettled);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const run = useRef<Animated.CompositeAnimation | null>(null);

  // The seal is beside the name, once, however it got there, and the gift's celebration is felt and heard then.
  const land = (): void => {
    if (landedRef.current) return;
    landedRef.current = true;
    haptic('celebrate');
    playSound('reward');
    setLit(true);
    setLanded(true);
    settled.current();
  };

  // The play's beats keep to the same times wherever the seal lands, so they are read from it as it starts.
  useEffect(() => {
    const beats = plusUnwrapPlay(term);
    if (reduce) {
      clock.setValue(1);
      const wait = setTimeout(land, PLUS_UNWRAP_REDUCED_MS);
      return () => clearTimeout(wait);
    }
    clock.setValue(0);
    run.current = Animated.timing(clock, { toValue: 1, duration: beats.ms, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    run.current.start();
    timers.current = [
      // The landing's own buzz is `land`'s, so a skip or Reduce Motion still has it.
      ...beats.haptics.filter((beat) => beat.event !== 'celebrate').map((beat) => setTimeout(() => haptic(beat.event), beat.ms)),
      setTimeout(() => setLit(true), beats.burstMs),
      setTimeout(land, beats.settleMs),
    ];
    return () => {
      run.current?.stop();
      timers.current.forEach(clearTimeout);
    };
    // once for each gift opened; `land` only sets what is already its own
  }, [term, reduce, clock]);

  // A tap before the seal has landed puts it beside the name at once.
  useEffect(() => {
    if (!skipped || reduce || landedRef.current) return;
    run.current?.stop();
    timers.current.forEach(clearTimeout);
    clock.setValue(1);
    land();
  }, [skipped, reduce, clock]);

  // Once it has landed the rays sink and the name comes up beside the seal.
  useEffect(() => {
    if (!landed) return;
    const after = Animated.parallel([
      Animated.timing(rays, { toValue: PLUS_UNWRAP_RAYS_REST, duration: reduce ? 0 : 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(nameIn, { toValue: 1, duration: reduce ? PLUS_UNWRAP_REDUCED_MS : 240, useNativeDriver: true }),
    ]);
    after.start();
    return () => after.stop();
  }, [landed, reduce, rays, nameIn]);

  const layer = (id: PlusUnwrapPart): React.JSX.Element => {
    const { x, y, w, h } = drawing.layers[id].box;
    const [px, py] = drawing.pivots[id];
    const place: ViewStyle = { position: 'absolute', left: x * UNIT, top: y * UNIT, width: w * UNIT, height: h * UNIT, transformOrigin: pointOrigin((px - x) * UNIT, (py - y) * UNIT) };
    return (
      <Animated.View key={id} style={[place, reduce ? still(stillPose(play, id)) : styleOf(play.tracks[id], clock)]} pointerEvents="none" testID={`plus-unwrap-${id}`}>
        <SvgXml xml={xml[id]} width={w * UNIT} height={h * UNIT} />
      </Animated.View>
    );
  };

  return (
    <View style={styles.column} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`plus-unwrap-${term}`}>
      <Animated.View style={[styles.light, { opacity: rays }]}>
        <GiftLight sku="" look={PLUS_UNWRAP_LOOK} art={STAGE * 0.55} lit={lit} still={reduce} glow={PLUS_UNWRAP_GLOW}>
          <View style={styles.room} />
        </GiftLight>
      </Animated.View>
      <View style={styles.stage}>{PLUS_UNWRAP_PARTS.map(layer)}</View>
      <View style={[styles.line, { flexDirection: dir.row }]} onLayout={(e) => setLine(e.nativeEvent.layout)}>
        <AnimatedText style={[styles.name, { color: colour, opacity: nameIn }]} numberOfLines={1} testID="plus-unwrap-name">
          {name}
        </AnimatedText>
        {/* the room the seal settles in, beside the name on its reading side */}
        <View style={styles.spot} onLayout={(e) => setSpot(e.nativeEvent.layout)} />
      </View>
    </View>
  );
}


const styles = StyleSheet.create({
  column: { width: STAGE, alignItems: 'center' },
  // the light behind the card, centred on it
  light: { position: 'absolute', top: 0, left: 0, width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center' },
  room: { width: STAGE * 0.55, height: STAGE * 0.55 },
  stage: { width: STAGE, height: STAGE },
  line: { width: STAGE, height: NAME_LINE, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  name: { flexShrink: 1, fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  spot: { width: SEAL, height: SEAL },
});

