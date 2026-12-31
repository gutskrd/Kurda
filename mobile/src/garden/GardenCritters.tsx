import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import {
  CRITTER_PICTURE,
  CRITTER_SIZE,
  CRITTER_TIMES,
  GARDEN_ART_SCALE,
  GARDEN_PICTURES,
  critterFacing,
  critterFlight,
  critterWait,
  nextCritter,
  type CritterSpot,
  type CritterVisit,
  type GardenBox,
  type GardenLight,
  type GardenPictureName,
} from '@kurda/shared';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { POINT } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';
import { lightOn } from './light';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

/** How many points a flight is drawn through; enough for its curve and the bee's weave to read as smooth. */
const FLIGHT_POINTS = 24;
const STEPS = Array.from({ length: FLIGHT_POINTS + 1 }, (_, i) => i / FLIGHT_POINTS);
/** Gliding down onto the perch, and lifting off slowly before speeding away. */
const EASE_IN = Easing.bezier(0.2, 0.6, 0.35, 1);
const EASE_OUT = Easing.bezier(0.55, 0, 0.8, 0.4);
/** A bee's hover over its bloom: how far it bobs, in scene units, and how long each way takes. */
const HOVER = [-1.4, 1.1] as const;
const HOVER_MS = 640;

const UNSEEN = { pointerEvents: 'none' as const, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

type Phase = 'in' | 'sit' | 'out';

/** A picture standing with its painted foot on the critter's point, `k` points to the scene unit, with the hour's light on it. */
function Frame({ name, k, light, opacity }: { name: GardenPictureName; k: number; light: GardenLight | null; opacity: Animated.Value | Animated.AnimatedInterpolation<number> | number }): React.JSX.Element {
  const p = GARDEN_PICTURES[name];
  const unit = (k * CRITTER_SIZE) / GARDEN_ART_SCALE;
  const box = { position: 'absolute' as const, width: p.w * unit, height: p.h * unit, left: -p.x * unit, top: -p.y * unit };
  const source: ImageSourcePropType = GARDEN_PICTURE_FILES[name];
  const lit = light ? lightOn('multiply', light.alpha) : null;
  return (
    <>
      <Animated.Image {...UNSEEN} source={source} style={[box, { opacity }]} />
      {light && lit ? (
        <Animated.Image
          {...UNSEEN}
          source={source}
          style={[box, lit, { opacity: typeof opacity === 'number' ? opacity * lit.opacity : Animated.multiply(opacity, lit.opacity) }]}
          tintColor={light.color}
        />
      ) : null}
    </>
  );
}

/**
 * The bee and the sparrow that come and go over the garden, one at a time: it flies in to the thing it chose, stays a
 * while (a sparrow turning round once), and flies off. Nothing comes while `quiet` holds or the screen is out of sight,
 * and one already here leaves once it has landed if the learner gets busy or its perch goes. Kept `still`, a critter
 * fades in and out where it sits. `view` is the part of the scene shown, `k` points to the scene unit.
 */
export function GardenCritters({
  spots,
  quiet,
  still,
  view,
  k,
  light,
}: {
  spots: readonly CritterSpot[];
  quiet: boolean;
  still: boolean;
  view: GardenBox;
  k: number;
  light: GardenLight | null;
}): React.JSX.Element | null {
  const awake = useScreenAwake();
  const [visit, setVisit] = useState<CritterVisit | null>(null);
  const [phase, setPhase] = useState<Phase>('in');
  const [turned, setTurned] = useState(false);
  const spotsNow = useRef(spots);
  useNewest(spotsNow, spots);
  const first = useRef(true);
  // How far through its flight or its fade the critter is, set back before each one so it never starts a frame late.
  const t = useAnimated(0);
  const flap = useAnimated(0);
  const hover = useAnimated(0);

  // The next visit, after a wait, while the garden is calm and in front.
  useEffect(() => {
    if (visit || quiet || !awake) return;
    const timer = setTimeout(() => {
      const next = nextCritter(spotsNow.current, Math.random, still);
      first.current = false;
      if (!next) return;
      t.setValue(0);
      setTurned(false);
      setPhase('in');
      setVisit(next);
    }, critterWait(first.current, Math.random()));
    return () => clearTimeout(timer);
  }, [visit, quiet, awake, still, t]);

  // One that has landed leaves when the learner gets busy, the screen goes, or its perch is gone.
  const perchGone = visit !== null && !spots.some((s) => s.thing.id === visit.id);
  useEffect(() => {
    if (visit && phase === 'sit' && (quiet || !awake || perchGone)) {
      t.setValue(0);
      setPhase('out');
    }
  }, [visit, phase, quiet, awake, perchGone, t]);

  // Its stay: half of it facing one way and half the other, for a sparrow, then away.
  useEffect(() => {
    if (!visit || phase !== 'sit') return;
    const turn = visit.critter === 'sparrow' && !still ? setTimeout(() => setTurned(true), visit.stay / 2) : null;
    const leave = setTimeout(() => {
      t.setValue(0);
      setPhase('out');
    }, visit.stay);
    return () => {
      if (turn) clearTimeout(turn);
      clearTimeout(leave);
    };
  }, [visit, phase, still, t]);

  // The flight in or out, or the fade where it sits.
  useEffect(() => {
    if (!visit || phase === 'sit') return;
    const run = Animated.timing(t, {
      toValue: 1,
      duration: still ? CRITTER_TIMES.fade : CRITTER_TIMES.fly[visit.critter],
      easing: still ? Easing.linear : phase === 'in' ? EASE_IN : EASE_OUT,
      useNativeDriver: true,
    });
    run.start(({ finished }) => {
      if (!finished) return;
      if (phase === 'in') setPhase('sit');
      else setVisit(null);
    });
    return () => run.stop();
  }, [visit, phase, still, t]);

  const flying = visit !== null && phase !== 'sit' && !still;
  const flapping = flying && visit.critter === 'sparrow';
  const hovering = visit !== null && visit.critter === 'bee' && !still;

  // A sparrow beats its wings all the way, one frame up and one down.
  useEffect(() => {
    if (!flapping) return;
    const loop = Animated.loop(Animated.timing(flap, { toValue: 1, duration: CRITTER_TIMES.flap, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      flap.setValue(0);
    };
  }, [flapping, flap]);

  // A bee bobs gently the whole time it is here.
  useEffect(() => {
    if (!hovering) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hover, { toValue: 1, duration: HOVER_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(hover, { toValue: 0, duration: HOVER_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      hover.setValue(0);
    };
  }, [hovering, hover]);

  const where = useMemo(() => {
    if (!visit) return null;
    const toView = ([x, y]: [number, number]): [number, number] => [(x - view.left) * k, (y - view.top) * k];
    const [px, py] = toView([visit.x, visit.y]);
    if (!flying) return { x: px, y: py };
    const path = STEPS.map((s) => toView(critterFlight(visit, phase as 'in' | 'out', s)));
    return {
      x: t.interpolate({ inputRange: STEPS, outputRange: path.map((p) => p[0]) }),
      y: t.interpolate({ inputRange: STEPS, outputRange: path.map((p) => p[1]) }),
    };
  }, [visit, phase, flying, view.left, view.top, k, t]);

  if (!visit || !where) return null;
  const facing = flying ? critterFacing(visit, phase as 'in' | 'out') : phase === 'sit' && turned ? -critterFacing(visit, 'in') : critterFacing(visit, 'in');
  const seen = still && phase !== 'sit' ? (phase === 'in' ? t : t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })) : 1;
  const up = flap.interpolate({ inputRange: [0, 0.5, 0.5001, 1], outputRange: [1, 1, 0, 0] });
  const down = flap.interpolate({ inputRange: [0, 0.5, 0.5001, 1], outputRange: [0, 0, 1, 1] });
  const bob = hovering ? hover.interpolate({ inputRange: [0, 1], outputRange: [HOVER[0] * k, HOVER[1] * k] }) : 0;
  return (
    <View {...UNSEEN} style={StyleSheet.absoluteFill} testID="garden-critters">
      <Animated.View style={[styles.critter, { transform: [{ translateX: where.x }, { translateY: where.y }, { translateY: bob }, { scaleX: facing > 0 ? -1 : 1 }] }]} testID={`garden-critter-${visit.critter}`}>
        {visit.critter === 'bee' ? (
          <Frame name={CRITTER_PICTURE.bee} k={k} light={light} opacity={seen} />
        ) : flapping ? (
          <>
            <Frame name={CRITTER_PICTURE.sparrowUp} k={k} light={light} opacity={up} />
            <Frame name={CRITTER_PICTURE.sparrowDown} k={k} light={light} opacity={down} />
          </>
        ) : (
          <Frame name={CRITTER_PICTURE.sparrow} k={k} light={light} opacity={seen} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  critter: POINT,
});
