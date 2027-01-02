import { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  CHEST_BOX,
  CHEST_FOOT,
  CHEST_HOP,
  CHEST_HOP_BLOOM,
  CHEST_HOP_BLOOM_SIZE,
  CHEST_HOP_LAND,
  CHEST_HOP_LID,
  CHEST_HOP_LIGHT,
  CHEST_HOP_MS,
  CHEST_HOP_RAYS,
  CHEST_HOP_RAYS_REACH,
  CHEST_HOP_COINS,
  CHEST_HOP_SEAM,
  CHEST_HOP_SHADOW,
  CHEST_KNOCK,
  CHEST_KNOCK_MS,
  CHEST_LID_AJAR,
  CHEST_LID_AWAY,
  CHEST_LID_RISE,
  CHEST_MOTES,
  CHEST_MOTE_MS,
  CHEST_SMALL,
  chestDrawing,
  chestGlint,
  chestKnockPose,
  chestLayerSvg,
  chestLidAway,
  chestLidRise,
  chestMote,
  type ChestBox,
  type ChestDrawing,
  type ChestHopCurve,
  type ChestLayer,
  type ChestPose,
  type ChestTier,
} from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { Endless } from '../theme/Endless';
import { glintRounds } from '../theme/glint';
import { keyed, thereAndBack, through, type Round } from '../theme/round';
import { shareOrigin } from '../theme/turnPoint';

/**
 * A quest's chest, drawn as on the web (shared `art/chest.ts`): a chunky hand-painted sandûq of walnut in pewter,
 * sky-blue planks in copper, or pomegranate lacquer in gold with a kilim strap and a garnet, in three-quarter view.
 * `size` is the shut chest's width; the height follows.
 *
 * Each layer is its own picture over the same frame, so parts move without redrawing. Opening is a hop
 * (`motion.hop`, 0 → 1 through the shared `CHEST_HOP`): everything but the shadow crouches with light building at
 * the seam and springs about the chest's foot; the shut lid lifts ajar on its hinge with light pouring out of the
 * gap, then gives way to the open lid, which stands up off the hinge (shared `CHEST_LID_RISE`) as light floods over
 * the rim and the column of it shoots up out of the mouth, rocking back as the chest lands and the gold is thrown.
 * `lid`, `light` and `coins` can also be driven separately. With `rays: 'breathing'` the column then breathes, and
 * motes rise in the light; and `shine` makes a chest waiting to be opened knock now and then (shared
 * `CHEST_KNOCK`: the lid jumps on its hinge, the seam's light flares, the box squats as it lands) with a glint over
 * its lock; both go on only while the screen is focused and motion is allowed, and under Reduce Motion a waiting chest just glows softly at its seam. `open` draws it standing open. Decorative: its
 * container says what it is.
 */

/** How the chest's moving parts stand, each 0 → 1; an omitted part stands as drawn, or follows the hop when there is one. */
export interface ChestMotion {
  /** 0 → 1 through the opening hop (shared `CHEST_HOP`); the lid, light and thrown gold follow it unless given. */
  hop?: AnimatedNumber;
  /** 0 shut → 1 open. */
  lid?: AnimatedNumber;
  /** 0 → 1: the light inside, and the rays with it. */
  light?: AnimatedNumber;
  /** 0 → 1: the gold thrown up out of it, flying and fading. */
  coins?: AnimatedNumber;
}

type AnimatedNumber = Animated.Value | Animated.AnimatedInterpolation<number>;

/** The lid's curve at the points the shut lid's pose is read at as it lifts ajar and swings away. */
const AWAY_ATS = [0, CHEST_LID_AJAR.at / 2, CHEST_LID_AJAR.at, 0.35, (CHEST_LID_AJAR.at + CHEST_LID_AWAY.at) / 2, CHEST_LID_AWAY.at];

/** A layer moved through shared poses as a value runs through `ats`: shifted, turned, sheared and stretched about its hinge. */
function poseTransform(value: AnimatedNumber, ats: readonly number[], poses: readonly ChestPose[], unit: number): Animated.WithAnimatedObject<ViewStyle>['transform'] {
  const read = <T extends number | string>(pick: (p: ChestPose) => T): Animated.AnimatedInterpolation<T> =>
    value.interpolate({ inputRange: [...ats], outputRange: poses.map(pick) as number[] | string[], extrapolate: 'clamp' }) as Animated.AnimatedInterpolation<T>;
  return [
    { translateX: read((p) => p.x * unit) },
    { translateY: read((p) => p.y * unit) },
    { rotate: read((p) => `${p.rotate}deg`) },
    { skewX: read((p) => `${p.skew}deg`) },
    { scaleX: read((p) => p.scaleX) },
    { scaleY: read((p) => p.scaleY) },
  ];
}

/** Read a shared hop curve at a value: linear between its points, flat beyond them, as `chestHopAt` does. */
const along = (value: AnimatedNumber, curve: ChestHopCurve): Animated.AnimatedInterpolation<number> =>
  value.interpolate({ inputRange: curve.map(([at]) => at), outputRange: curve.map(([v]) => v).map((_, i) => curve[i]?.[1] ?? 0), extrapolate: 'clamp' });

/** The chest's height against its width. */
export const CHEST_RATIO = CHEST_BOX.h / CHEST_BOX.w;

/**
 * How long the column takes to breathe out and in and how far it dims; it keeps its size, so its haze stays off the
 * lid. And the light over the rim's breath.
 */
const RAYS_BREATH_MS = 5200;
const RAYS_DIM = 0.72;
const BLOOM_BREATH_MS = 5600;
/** How bright the bloom stands once open, and how far it dims as it breathes. */
const BLOOM_OPEN = 0.78;
const BLOOM_LOW = 0.6;
const dimmingTo = (low: number, ms: number): Round => ({ ms, at: (moment) => ({ opacity: 1 - (1 - low) * thereAndBack(moment) }) });
const RAYS_BREATH = dimmingTo(RAYS_DIM, RAYS_BREATH_MS);
const BLOOM_BREATH = dimmingTo(BLOOM_LOW / BLOOM_OPEN, BLOOM_BREATH_MS);
/** Where the glint is drawn on its way over the plate; stepping through them is the pass, now and then, not a strobe. */
const GLINT_PHASES = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9] as const;
const GLINTS = glintRounds(GLINT_PHASES.length, { waitMs: 1200, stepMs: 80, restMs: 3200 });

/** A waiting chest's knock: the box squatting under it, and the light flaring at the seam. The lid's jump is drawn to size (`ChestArt`). */
const BOX_KNOCK = keyed(CHEST_KNOCK_MS, CHEST_KNOCK.map(({ at, wide, tall }) => ({ at, scaleX: wide, scaleY: tall })), { quick: true });
const SEAM_KNOCK = keyed(CHEST_KNOCK_MS, CHEST_KNOCK.map(({ at, seam }) => ({ at, opacity: seam })), { quick: true });

/** What a part of the chest goes through by itself, within however it is moved as the chest opens. */
interface Goes {
  round: Round;
  on: boolean;
  /** The point it is about, as shares of the part. */
  about?: readonly [number, number];
}

export function ChestArt({
  tier,
  size,
  open = false,
  motion,
  rays,
  shine = false,
  style,
  testID,
}: {
  tier: ChestTier;
  /** How wide the shut chest is drawn; the height follows. */
  size: number;
  /** Drawn standing open, with the gold out of it. */
  open?: boolean;
  /** The parts moving, for a chest being opened. */
  motion?: ChestMotion;
  /** The column of light out of it: breathing, or standing still; left out, there is none. */
  rays?: 'breathing' | 'still';
  /** A chest waiting to be opened: it knocks now and then, with light at its seam and a glint over its lock. */
  shine?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}): React.JSX.Element {
  // A screen still being laid out may report no width: draw at the small size and take no room until there is some.
  const drawing = useMemo(() => chestDrawing(tier, { size: size > 0 ? size : CHEST_SMALL }), [tier, size]);
  const unit = size / drawing.box.w;
  const height = drawing.box.h * unit;
  const { layers } = drawing;
  const alive = useMotionAlive();
  const hop = motion?.hop;
  // The lid, the light and the thrown gold take their cue from the hop unless they are driven on their own.
  const lid = motion?.lid ?? (hop ? along(hop, CHEST_HOP_LID) : undefined);
  const coins = motion?.coins ?? (hop ? along(hop, CHEST_HOP_COINS) : undefined);
  const opening = lid !== undefined;
  const showOpen = open || opening;
  const light = motion?.light ?? (hop ? along(hop, CHEST_HOP_LIGHT) : open ? 1 : 0);
  const breathing = rays === 'breathing' && alive;
  const waiting = shine && !showOpen;
  const knocking = waiting && alive;

  // The shut lid: lifted ajar on its hinge, then swung on and gone as the open one lands; or jumping as it knocks. Its
  // poses are the shared flat moves that follow the solid lid turning (chestLidPose), as the web plays them.
  const lidKnock = useMemo(() => {
    const keys = CHEST_KNOCK.map((frame) => {
      const { x, y, rotate, skew, scaleX, scaleY } = chestKnockPose(frame.lid);
      return { at: frame.at, x: x * unit, y: y * unit, turn: rotate, lean: skew, scaleX, scaleY };
    });
    return keyed(CHEST_KNOCK_MS, keys, { quick: true });
  }, [unit]);
  const lidStyle: Animated.WithAnimatedObject<ViewStyle> | null = lid
    ? {
        opacity: lid.interpolate({ inputRange: AWAY_ATS, outputRange: AWAY_ATS.map((v) => chestLidAway(v).opacity), extrapolate: 'clamp' }),
        transform: poseTransform(lid, AWAY_ATS, AWAY_ATS.map((v) => chestLidAway(v).pose), unit),
      }
    : null;
  // The open lid stands up off the hinge on the same value, which overshoots 1 and returns, so it leans back and rocks
  // as it lands (shared CHEST_LID_RISE).
  const riseAts = [CHEST_LID_RISE.from, CHEST_LID_RISE.full, 1, 1.2];
  const risen = riseAts.map(chestLidRise);
  const openStyle: Animated.WithAnimatedObject<ViewStyle> | null = lid
    ? {
        opacity: lid.interpolate({ inputRange: riseAts, outputRange: risen.map((r) => r.opacity), extrapolate: 'clamp' }),
        transform: [
          { rotate: lid.interpolate({ inputRange: riseAts, outputRange: risen.map((r) => `${r.lean}deg`), extrapolateLeft: 'clamp' }) },
          { scaleY: lid.interpolate({ inputRange: riseAts, outputRange: risen.map((r) => r.tall), extrapolateLeft: 'clamp' }) },
        ],
      }
    : null;
  const coinsStyle: Animated.WithAnimatedObject<ViewStyle> | null = coins
    ? {
        opacity: coins.interpolate({ inputRange: [0, 0.12, 0.7, 1], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
        transform: [{ scale: coins.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.2], extrapolate: 'clamp' }) }],
      }
    : null;
  // The hop: the body crouches, springs and lands about its foot; the shadow stays on the ground and shrinks under it.
  const ats = CHEST_HOP.map((f) => f.at);
  const foot = shareIn(drawing.box, CHEST_FOOT);
  const hopStyle: Animated.WithAnimatedObject<ViewStyle> | null = hop
    ? {
        transformOrigin: shareOrigin(...foot),
        transform: [
          { translateY: hop.interpolate({ inputRange: ats, outputRange: CHEST_HOP.map((f) => -f.rise * height), extrapolate: 'clamp' }) },
          { scaleX: hop.interpolate({ inputRange: ats, outputRange: CHEST_HOP.map((f) => f.wide), extrapolate: 'clamp' }) },
          { scaleY: hop.interpolate({ inputRange: ats, outputRange: CHEST_HOP.map((f) => f.tall), extrapolate: 'clamp' }) },
          { rotate: hop.interpolate({ inputRange: ats, outputRange: CHEST_HOP.map((f) => `${f.tilt}deg`), extrapolate: 'clamp' }) },
        ],
      }
    : null;
  const shadowStyle: Animated.WithAnimatedObject<ViewStyle> | null = hop ? { transform: [{ scale: along(hop, CHEST_HOP_SHADOW) }] } : null;
  // The column leaks out of the gap and shoots up out of the mouth as the lid opens, then breathes; the light over
  // the rim flashes and settles, then breathes too.
  const reach = hop ? along(hop, CHEST_HOP_RAYS_REACH) : 1;
  const raysStyle: Animated.WithAnimatedObject<ViewStyle> = { opacity: hop ? along(hop, CHEST_HOP_RAYS) : light, transform: [{ scale: reach }] };
  const bloomStyle: Animated.WithAnimatedObject<ViewStyle> = {
    opacity: hop ? along(hop, CHEST_HOP_BLOOM) : Animated.multiply(light, BLOOM_OPEN),
    transform: [{ scale: hop ? along(hop, CHEST_HOP_BLOOM_SIZE) : 1 }],
  };
  // The light at the seam: flaring with the knock, building through the hop's crouch, or a still glow under Reduce Motion.
  const seam: Animated.WithAnimatedObject<ViewStyle> | null = hop ? { opacity: along(hop, CHEST_HOP_SEAM) } : waiting ? { opacity: knocking ? 1 : 0.5 } : null;
  const hingeOf = (layer: ChestLayer): readonly [number, number] => shareIn(layer.box, drawing.hinge);

  return (
    <View style={[{ width: size, height }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <Part drawing={drawing} layer={layers.shadow} unit={unit} style={shadowStyle} />
      <Animated.View style={[StyleSheet.absoluteFill, hopStyle]} pointerEvents="none" testID={testID && hop ? `${testID}-hop` : undefined}>
        <Endless round={BOX_KNOCK} on={knocking} about={foot} style={StyleSheet.absoluteFill} testID={testID && knocking ? `${testID}-knocking` : undefined}>
          {rays && showOpen ? <Part drawing={drawing} layer={layers.bloom} unit={unit} style={bloomStyle} goes={{ round: BLOOM_BREATH, on: breathing }} /> : null}
          {showOpen ? <Part drawing={drawing} layer={layers.lidOpen} unit={unit} style={[openStyle, { transformOrigin: shareOrigin(...hingeOf(layers.lidOpen)) }]} testID={testID ? `${testID}-lid-open` : undefined} /> : null}
          {rays && showOpen ? <Part drawing={drawing} layer={layers.rays} unit={unit} style={raysStyle} goes={{ round: RAYS_BREATH, on: breathing }} testID={testID ? `${testID}-rays${breathing ? '-breathing' : ''}` : undefined} /> : null}
          <Part drawing={drawing} layer={layers.body} unit={unit} />
          {showOpen ? <Part drawing={drawing} layer={layers.light} unit={unit} style={{ opacity: light }} /> : null}
          <Part drawing={drawing} layer={layers.lock} unit={unit} />
          {shine && !showOpen ? <Glint drawing={drawing} unit={unit} /> : null}
          {!open ? <Part drawing={drawing} layer={layers.lid} unit={unit} style={[lidStyle, { transformOrigin: shareOrigin(...hingeOf(layers.lid)) }]} goes={{ round: lidKnock, on: knocking, about: hingeOf(layers.lid) }} testID={testID ? `${testID}-lid` : undefined} /> : null}
          {seam ? <Part drawing={drawing} layer={layers.seam} unit={unit} style={seam} goes={{ round: SEAM_KNOCK, on: knocking }} /> : null}
          {coinsStyle ? <Part drawing={drawing} layer={layers.coins} unit={unit} style={coinsStyle} /> : null}
        </Endless>
      </Animated.View>
      {breathing && showOpen ? <Motes drawing={drawing} unit={unit} startMs={hop ? CHEST_HOP_MS * CHEST_HOP_LAND : 0} /> : null}
    </View>
  );
}

/**
 * The motes of an open chest (shared `CHEST_MOTES`), from `startMs` on: each drifts up the column in its turn, every
 * one its own picture, as the web plays them.
 */
function Motes({ drawing, unit, startMs }: { drawing: ChestDrawing; unit: number; startMs: number }): React.JSX.Element {
  return (
    <>
      {CHEST_MOTES.map((mote, i) => (
        <Mote key={i} i={i} drawing={drawing} unit={unit} waitMs={startMs + mote.delay * CHEST_MOTE_MS} />
      ))}
    </>
  );
}

function Mote({ i, drawing, unit, waitMs }: { i: number; drawing: ChestDrawing; unit: number; waitMs: number }): React.JSX.Element | null {
  const layer = useMemo(() => chestMote(i), [i]);
  const round = useMemo((): Round => {
    const up = -CHEST_MOTES[i]!.rise * unit;
    return { ms: CHEST_MOTE_MS, at: (moment) => ({ y: up * moment, opacity: through([[0, 0], [0.18, 1], [0.7, 0.8], [1, 0]], moment) }) };
  }, [i, unit]);
  const [rising, setRising] = useState(false);
  useEffect(() => {
    const begins = setTimeout(setRising, waitMs, true);
    return () => clearTimeout(begins);
  }, [waitMs]);
  return rising ? <Part drawing={drawing} layer={layer} unit={unit} goes={{ round, on: true }} /> : null;
}

/** A point of the chest as shares of a box it lies in. */
const shareIn = (box: ChestBox, [x, y]: readonly [number, number]): readonly [number, number] => [(x - box.x) / box.w, (y - box.y) / box.h];

/** Where a layer's box lies in the frame, in points. */
function place(box: ChestBox, frame: ChestBox, unit: number): ViewStyle {
  return { position: 'absolute', left: (box.x - frame.x) * unit, top: (box.y - frame.y) * unit, width: box.w * unit, height: box.h * unit };
}

/** One layer of the drawing, in its own box over the frame, moved as a whole, and what it goes through by itself within that. */
function Part({
  drawing,
  layer,
  unit,
  style,
  goes,
  testID,
}: {
  drawing: ChestDrawing;
  layer: ChestLayer;
  unit: number;
  style?: StyleProp<Animated.WithAnimatedObject<ViewStyle>>;
  goes?: Goes;
  testID?: string;
}): React.JSX.Element {
  const xml = useMemo(() => chestLayerSvg(layer), [layer]);
  const art = <SvgXml xml={xml} width={layer.box.w * unit} height={layer.box.h * unit} />;
  return (
    <Animated.View style={[place(layer.box, drawing.box, unit), style]} pointerEvents="none" testID={testID}>
      {goes ? (
        <Endless {...goes} style={StyleSheet.absoluteFill}>
          {art}
        </Endless>
      ) : (
        art
      )}
    </Animated.View>
  );
}

/**
 * The lock-plate glint: six still frames of the light band across it (`glintRounds`). It rests between passes, and
 * entirely while the screen is not focused or motion is reduced.
 */
function Glint({ drawing, unit }: { drawing: ChestDrawing; unit: number }): React.JSX.Element | null {
  const alive = useMotionAlive();
  const frames = useMemo(() => GLINT_PHASES.map((phase) => chestGlint(phase)), []);
  if (!alive) return null;
  return (
    <>
      {frames.map((frame, i) => (
        <Part key={i} drawing={drawing} layer={frame} unit={unit} goes={{ round: GLINTS[i]!, on: true }} />
      ))}
    </>
  );
}
