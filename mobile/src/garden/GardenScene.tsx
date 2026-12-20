import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, StyleSheet, View, type GestureResponderEvent, type ImageSourcePropType, type PanResponderGestureState } from 'react-native';
import Svg, { Circle, Defs, Ellipse, Polygon, RadialGradient, Stop } from 'react-native-svg';
import {
  GARDEN_PICTURES,
  GARDEN_SHADOW_ALPHA,
  GARDEN_SIDE,
  GARDEN_THEME_KINDS,
  cloudsBox,
  cloudsPicture,
  critterHour,
  gardenSway,
  depthScale,
  dropSquare,
  gardenCamera,
  gardenLamps,
  hillBox,
  groundOf,
  hillPicture,
  isOpen,
  layOutGarden,
  paintedAt,
  pictureBox,
  gardenPlacesLaid,
  placeAt,
  squareAt,
  squareCorners,
  squareMiddle,
  standingAt,
  standsOn,
  thingAt,
  visitorPictureOf,
  type GardenBox,
  type GardenPlaced,
  type GardenKey,
  type GardenLevel,
  type GardenLight,
  type GardenPictureName,
  type GardenMeadowSpot,
  type GardenSpot,
  type GardenSway,
  type GardenThemeKey,
  type GardenTile,
  type GardenVisitorKey,
  type NewrozStage,
} from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { radii } from '../theme/tokens';
import { useGardenStill } from './calm';
import { GardenCritters } from './GardenCritters';
import { GardenDrift } from './GardenDrift';
import { lightOn } from './light';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

/** A thing the scene draws: where it stands and how it has grown, and its id when it can be tapped. */
export type SceneThing = GardenSpot & { id?: string; pays?: number };

/** The painted pictures bundled with the app, by name. */
export const pictureOf = (name: GardenPictureName) => GARDEN_PICTURE_FILES[name];

/** Whether a picture is both drawn for the scene and bundled with this app, so one still to come draws nothing. */
export const hasPicture = (name: string): name is GardenPictureName => name in GARDEN_PICTURES && GARDEN_PICTURE_FILES[name as GardenPictureName] !== undefined;

/**
 * Where a standing thing shows in a scene `width` points wide, a little below the top of its picture, in points from
 * the scene's corner: where what it gives leaves from.
 */
export function thingPoint(level: GardenLevel, width: number, things: readonly SceneThing[], id: string): { x: number; y: number } | null {
  const p = layOutGarden(things).find((x) => x.thing.id === id);
  if (!p) return null;
  const view = gardenCamera(level);
  const k = width / view.width;
  return { x: (p.box.left + p.box.width / 2 - view.left) * k, y: (p.box.top + p.box.height * 0.3 - view.top) * k };
}

/** An animal visiting the garden, on the free square it stands on; `arriving` fades it in, the first time it comes. */
export interface SceneVisitor {
  kind: GardenVisitorKey;
  u: number;
  v: number;
  arriving: boolean;
}

/** How a thing that has just grown springs up, as on the website (garden.css `garden-grow`). */
const SPRING_MS = 520;

/** The round sign over a thing ready to pick, over a full well or a friend's thirsty plant: big enough to aim at. */
const SIGN = 30;
const SIGN_ICON = 18;
/** How far above its thing's picture a sign stands, in its own sizes. */
const SIGN_UP = 0.7;
/** How wide round a sign's middle a finger still finds it, wider than it is drawn, as a fingertip is. */
const SIGN_REACH = 44;
/** How far a sign bobs, and how long it takes to rise or settle. */
const BOB = 3;
const BOB_MS = 1400;
/** How long a sign takes to pop up, as on the website (garden.css `garden-sign`). */
const SIGN_POP_MS = 280;
/**
 * The pin over the thing the next step is done on, as on the website: a drop on a cream rim with a cream hole, bobbing
 * once a second. It keeps the day's deep green in both schemes, since the painted garden under it does not change.
 */
const MARKER = 20;
const MARKER_RIM = 2;
const MARKER_HOLE = MARKER - 2 * (MARKER_RIM + 4);
const MARKER_BOUNCE = 6;
const MARKER_MS = 500;
const POINT_GREEN = '#00863b';
const POINT_CREAM = '#fffdf5';
/** How far above its thing, or its sign, the pin's tip keeps. */
const MARKER_GAP = 4;
/** The ring under that thing, as on the website: its size in the scene, one breath, and its lines. */
const RING_W = 46;
const RING_H = 24;
const RING_MS = 800;
const RING_RIM = 2;
const RING_LINE = 1.5;
const RING_EDGE = 'rgba(0, 134, 59, 0.75)';
const RING_WASH = 'rgba(255, 252, 220, 0.3)';
const RING_GLOW = 'rgba(255, 252, 220, 0.35)';
/** The ring's room round its lines, for the glow. */
const RING_PAD = 4;
/** The ease of a breath in and out, as the website's ease-in-out. */
const BREATH = Easing.bezier(0.42, 0, 0.58, 1);
/** The gift is drawn in the text's colour, which is pale at night; on the cream disc it stays dark. */
const SIGN_INK = '#12281e';

/** As on the website (web/src/garden/GardenScene.tsx): a finger holds still this long, within `SLOP`, to lift a thing. */
const HOLD_MS = 280;
const SLOP = 8;
/** How a carried thing rides above the ground: risen a little, a little larger, swinging with its speed. */
const LIFT_RISE = 0.12;
const LIFT_SCALE = 1.08;
const TILT_PER_SPEED = 9;
const TILT_MOST = 7;
/** How long a thing glides to its new place, how it lands, and how something new drops in. */
const GLIDE_MS = 240;
const SETTLE_MS = 300;
const ARRIVE_MS = 520;
/** How a planted thing rises out of the ground: from this share of its size, over this long. */
const SPROUT_FROM = 0.15;
const SPROUT_MS = 640;
/** How long a refused thing takes to go home, quicker than a move so the no reads at once. */
const RETURN_MS = 200;
/** A refused square's red: in quickly, held a moment, then gone (as garden.css `garden-refused`). */
const REFUSE_IN_MS = 90;
const REFUSE_HOLD_MS = 120;
const REFUSE_OUT_MS = 350;
const REFUSE_MS = REFUSE_IN_MS + REFUSE_HOLD_MS + REFUSE_OUT_MS;
/** A red that says no, edged in cream so it shows on the light grass and the dark (as garden.css). */
const NO_RED = '#b42318';
const NO_LINE = '#9f1239';
const NO_EDGE = '#fffbe8';
const NO_WASH = 'rgba(196, 44, 32, 0.45)';
/** The round sign by a carried thing that cannot be set down where it is. */
const NO_SIGN = 24;
/** A visiting animal fades in the first time it comes, never travelling. */
const VISIT_MS = 280;
/** A shower of rain over the whole garden: drops falling one after another for about two seconds. */
export const SHOWER_MS = 2000;
const SHOWER_DROPS = 32;
const SHOWER_FALL_MS = 640;
/** A tile laid, or tried out, fades in. */
const TILE_MS = 140;

/** A place in the view, in points, which suits a picture or a view alike. */
interface Placed {
  position: 'absolute';
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A screen reader's double tap, answered by the button itself. */
const ACTIVATE = [{ name: 'activate' as const }];

/** Laid down and painted over, never touched or read on its own. */
const UNSEEN = { pointerEvents: 'none' as const, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** Where a thing stood when last drawn: the middle of its square, or where it was let go, still in the air. */
interface Spot {
  x: number;
  y: number;
  tilt?: number;
  /** let go where it could not stay, so it hurries home */
  back?: boolean;
}

/** How one drawn piece of a thing (the thing, its shadow, its ground) gets to where it now stands. */
interface Mover {
  /** from `dx`, `dy` points away, `r` times its size, risen and turned when it was let go in the air */
  glide: (m: { dx: number; dy: number; r: number; rise: number; tilt: number; settle: boolean; quick?: boolean }) => void;
  /** come in new: dropped in from above, or with `up` risen out of the ground */
  arrive: (up?: boolean) => void;
}

/** A thing picked up: what it shows, the square it came from, and where on it the finger holds it. */
interface Carry {
  id: string;
  picture: GardenPictureName;
  kind: GardenKey;
  from: [number, number];
  /** the finger less the ground under the thing, in scene units */
  grab: [number, number];
  /** the point held, in hundredths of the picture, which it swings from */
  hold: [number, number];
  /** how far it rises when lifted, in points */
  rise: number;
}

/**
 * The garden on its hill above the clouds, as on the website (web/src/garden/GardenScene.tsx): the hill with the land
 * open, the tiles laid on it, the grounds, every shadow in one layer at one alpha (so overlapping shadows do not
 * darken), the things and any visiting animal from the back to the front, and the clouds in front, seen close while the
 * garden is young (shared `gardenCamera`). A thing that can be picked carries a sign that bobs gently and is part of
 * its button; `pointAt` marks the thing the next step is done on with a ring on the ground and a marker over it. Given
 * `onThing`, a tap picks the thing painted under the finger, so a tree behind another can still be tapped where it
 * shows, and a screen reader finds each thing as a button; given `onSquare`, the open squares are drawn out and a tap chooses one, for moving a
 * thing. Given `onDrop`, a finger held still on a thing lifts it, to be carried to another free square; `onCarry` says
 * when one is lifted and set down, so the page can stop scrolling meanwhile. A square something else stands on shows
 * red and refuses it: the square flashes and the thing goes straight home (`onRefuse`). Whatever moves glides to its
 * new place and lands softly; something new drops in. Given `onPaint`, the squares are drawn out for laying paths: a
 * tap or a finger drawn across them changes each in turn, and one begun on land not yet open says so (`onPaintClosed`). The places beside the garden stand on the grass below it, in
 * front of everything in it; given `onPlace`, a tap where one is painted is for it, and each is a button for a screen
 * reader.
 */
export function GardenScene({
  level,
  theme = 'default',
  things,
  width,
  label,
  selected,
  grew,
  rain,
  thirsty,
  onThing,
  onSquare,
  onCarry,
  onDrop,
  onRefuse,
  onDropClosed,
  moving,
  onMove,
  moveLabel,
  thingLabel,
  squareLabel,
  tiles,
  visitor,
  onVisitor,
  visitorLabel,
  shower = false,
  onPaint,
  onPainting,
  onPaintClosed,
  paintLabel,
  onPlace,
  placeLabel,
  fire = null,
  light = null,
  pointAt,
  critters = false,
  quiet = false,
  sprout,
}: {
  level: GardenLevel;
  /** the look the hill, its sky and its clouds are painted in, with whatever drifts over it */
  theme?: GardenThemeKey;
  things: readonly SceneThing[];
  /** The scene's width in points; its height follows the painting's shape. */
  width: number;
  label: string;
  selected?: string | null;
  /** ids that have just grown, which spring up once */
  grew?: ReadonlySet<string>;
  /** ids just watered, which drops fall on */
  rain?: ReadonlySet<string>;
  /** ids that wait for water in a friend's garden, which carry a drop */
  thirsty?: ReadonlySet<string>;
  onThing?: (id: string) => void;
  onSquare?: (u: number, v: number) => void;
  onCarry?: (id: string | null) => void;
  onDrop?: (id: string, u: number, v: number) => void;
  /** a thing carried or chosen for a square something else stands on, which stays where it was */
  onRefuse?: (id: string, u: number, v: number) => void;
  /** a carried thing let go over land not yet open, which goes back where it was */
  onDropClosed?: (id: string) => void;
  /** the thing being moved by choosing a square, whose own square is free to it */
  moving?: string | null;
  /** a screen reader's own action on a thing, `moveLabel` by name, to move it by choosing a square */
  onMove?: (id: string) => void;
  moveLabel?: string;
  thingLabel?: (thing: SceneThing) => string;
  squareLabel?: (u: number, v: number) => string;
  /** the floor laid, drawn under everything that stands */
  tiles?: readonly GardenTile[];
  /** an animal visiting, on a free square; a tap on it is `onVisitor` */
  visitor?: SceneVisitor | null;
  onVisitor?: () => void;
  visitorLabel?: string;
  /** a shower of rain falls over the whole garden while this is true */
  shower?: boolean;
  /** laying paths: a square tapped (`tap`) or a finger drawn over it; `onPainting` says when a drawn stroke starts and ends */
  onPaint?: (u: number, v: number, tap: boolean) => void;
  onPainting?: (on: boolean) => void;
  /** a tap or stroke begun on a square of the hill not yet open, where no tile can go */
  onPaintClosed?: () => void;
  paintLabel?: (u: number, v: number) => string;
  /** one of the places beside the garden tapped: the hut, the stall or the apple tree */
  onPlace?: (place: GardenMeadowSpot) => void;
  placeLabel?: (place: GardenMeadowSpot) => string;
  /** the Newroz fire on the meadow while the festival lasts, at its stage */
  fire?: NewrozStage | null;
  /** the light of the learner's hour over the painting, or none for the plain light of day */
  light?: GardenLight | null;
  /** the thing the next step is done on, pointed at while nothing is moved, carried or laid */
  pointAt?: string | null;
  /** a bee or a sparrow now and then, over what calls it */
  critters?: boolean;
  /** the learner is busy elsewhere on the screen, so no critter comes and one here leaves */
  quiet?: boolean;
  /** ids that rise out of the ground when they first appear, as something planted does, rather than drop in */
  sprout?: ReadonlySet<string>;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const still = useGardenStill();
  const alive = useMotionAlive();
  const [carry, setCarry] = useState<Carry | null>(null);
  const [over, setOver] = useState<[number, number] | null>(null);
  const [pressing, setPressing] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ u: number; v: number; n: number } | null>(null);
  const refusing = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (refusing.current) clearTimeout(refusing.current);
    },
    [],
  );
  const picking = onThing !== undefined && onSquare === undefined && onPaint === undefined;
  // The places answer whenever nothing is being moved or laid.
  const placing = onPlace !== undefined && onSquare === undefined && onPaint === undefined;

  const laid = useMemo(() => layOutGarden(things), [things]);
  // A critter keeps off what carries a sign or the marker for the next step, which would hide it once it settled.
  const perches = useMemo(
    () =>
      laid.flatMap(({ thing, picture, box }) =>
        thing.id && signOf(thing, thirsty) === null && thing.id !== pointAt ? [{ thing: { id: thing.id, kind: thing.kind, stage: thing.stage }, picture, box }] : [],
      ),
    [laid, thirsty, pointAt],
  );
  const places = useMemo(() => gardenPlacesLaid(fire), [fire]);
  const lamps = useMemo(() => gardenLamps(fire), [fire]);
  // The light tints each picture on its own, so the signs over things keep their colours.
  const tint = light && light.alpha > 0 ? light : null;
  // Every sign bobs to one slow beat, while there is one and the screen is in front.
  const signed = laid.some((p) => signOf(p.thing, thirsty) !== null);
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!alive || !signed || still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: BOB_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: BOB_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      bob.setValue(0);
    };
  }, [alive, signed, still, bob]);
  // Laid back to front, so a tile in front overlaps the one behind it as the painting does.
  const floor = useMemo(() => [...(tiles ?? [])].sort((a, b) => a.u + a.v - (b.u + b.v) || a.u - b.u), [tiles]);
  const guest = useMemo(() => guestOf(visitor ?? null), [visitor]);
  /** Where the visitor comes in the drawing order: before the first thing in front of it. */
  const guestAt = guest ? laid.findIndex((p) => p.thing.u + p.thing.v > guest.u + guest.v || (p.thing.u + p.thing.v === guest.u + guest.v && p.thing.u > guest.u)) : -1;
  /** Whether something other than `id` stands on a square. */
  const taken = (u: number, v: number, id: string | null | undefined): boolean => standsOn(things as Array<SceneThing & { id: string }>, u, v, id ?? undefined) !== null;
  const blocked = carry !== null && over !== null && taken(over[0], over[1], carry.id);
  const view = gardenCamera(level);
  const k = width / view.width;
  const height = view.height * k;
  /** A box in scene units as a place in the view, in points. */
  const placed = (box: GardenBox): Placed => ({
    position: 'absolute',
    left: (box.left - view.left) * k,
    top: (box.top - view.top) * k,
    width: box.width * k,
    height: box.height * k,
  });
  const squares = useMemo(() => {
    const out: Array<[number, number]> = [];
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) if (isOpen(u, v, level)) out.push([u, v]);
    return out;
  }, [level]);

  const movers = useRef(new Map<string, Mover>()).current;
  const spots = useRef<Map<string, Spot> | null>(null);
  /** Keeps how each piece moves, by what it is and whose. */
  const keep = (part: string, id: string | undefined) => (m: Mover | null) => {
    if (!id) return;
    if (m) movers.set(`${part}:${id}`, m);
    else movers.delete(`${part}:${id}`);
  };

  // Each time the things are drawn, whatever stands somewhere new glides there from where it was, and lands softly
  // unless it is only stepping aside for something still carried; whatever was not there before drops in, or rises if
  // it was planted.
  useLayoutEffect(() => {
    const known = spots.current;
    const now = new Map<string, Spot>();
    for (const p of laid) {
      const [x, y] = squareMiddle(p.thing.u, p.thing.v);
      if (p.thing.id) now.set(p.thing.id, { x, y });
    }
    spots.current = now;
    if (!known || reduce) return;
    for (const p of laid) {
      const id = p.thing.id;
      if (!id || id === carry?.id) continue;
      const to = now.get(id)!;
      const from = known.get(id);
      if (!from) {
        for (const part of ['thing', 'shadow', 'ground']) movers.get(`${part}:${id}`)?.arrive(sprout?.has(id));
        continue;
      }
      const air = from.tilt !== undefined;
      if (from.x === to.x && from.y === to.y && !air) continue;
      const move = { dx: (from.x - to.x) * k, dy: (from.y - to.y) * k, r: depthScale(from.y) / depthScale(to.y), tilt: 0, rise: 0, settle: false, quick: from.back };
      const lifted = { tilt: from.tilt ?? 0, rise: air ? LIFT_RISE * p.box.height * k : 0 };
      movers.get(`thing:${id}`)?.glide({ ...move, ...lifted, r: move.r * (air ? LIFT_SCALE : 1), settle: !carry });
      movers.get(`shadow:${id}`)?.glide(move);
      // The ground keeps its size, filling its square, and comes down from the air with its thing.
      movers.get(`ground:${id}`)?.glide({ ...move, ...lifted, r: air ? LIFT_SCALE : 1 });
    }
  }, [laid, carry, k, reduce, movers, sprout]);

  // The carried thing, drawn above everything where the finger holds it, over its shadow on the grass.
  const ghost = useRef({
    box: { left: new Animated.Value(0), top: new Animated.Value(0), width: new Animated.Value(0), height: new Animated.Value(0) },
    shadow: { left: new Animated.Value(0), top: new Animated.Value(0), width: new Animated.Value(0), height: new Animated.Value(0) },
    /** the ground it stands on, within its box, so it rides with it */
    ground: { left: new Animated.Value(0), top: new Animated.Value(0), width: new Animated.Value(0), height: new Animated.Value(0) },
    lift: new Animated.Value(0),
    tilt: new Animated.Value(0),
  }).current;
  const finger = useRef({
    x: 0,
    y: 0,
    tilt: 0,
    start: [0, 0] as [number, number],
    timer: null as ReturnType<typeof setTimeout> | null,
    id: null as string | null,
    lifted: null as Carry | null,
    over: null as [number, number] | null,
    /** while laying paths: the square last changed, and whether the finger has been drawn rather than tapped */
    painted: null as [number, number] | null,
    painting: false,
    toldClosed: false,
  });
  const latest = useRef({ laid, level, view, k, reduce, picking, placing, fire, onThing, onSquare, onCarry, onDrop, onDropClosed, onRefuse, moving, taken, guest, onVisitor, onPaint, onPainting, onPaintClosed, onPlace, thirsty, pointAt });
  useLayoutEffect(() => {
    latest.current = { laid, level, view, k, reduce, picking, placing, fire, onThing, onSquare, onCarry, onDrop, onDropClosed, onRefuse, moving, taken, guest, onVisitor, onPaint, onPainting, onPaintClosed, onPlace, thirsty, pointAt };
  });

  /**
   * What a finger at a point of the scene picks: a thing's sign or the pin over the next step, which are drawn over
   * everything; else a place below the garden where it is painted, in front of the garden; else the visitor where it is
   * painted in front, else the thing there.
   */
  const pickAt = (x: number, y: number): { id: string } | { place: GardenMeadowSpot } | 'visitor' | null => {
    const { laid: now, guest: g, onVisitor: greets, picking: picks, placing: places, fire: lit, k: scale, thirsty: dry, pointAt: next } = latest.current;
    if (picks) {
      const sign = signAt(now, dry, scale, x, y);
      if (sign) return { id: sign };
      const pinned = next ? now.find((p) => p.thing.id === next) : undefined;
      if (pinned && pinAt(pinned, dry, scale, x, y)) return { id: next! };
    }
    const place = places ? placeAt(x, y, lit) : null;
    if (place) return { place };
    if (placeAt(x, y, lit)) return null;
    const hit = thingAt(now, x, y);
    if (g && greets && guestUnder(g, x, y) && (!hit || hit.u + hit.v <= g.u + g.v)) return 'visitor';
    return hit?.id ? { id: hit.id } : null;
  };

  /** Lays the square under a point of the scene, when it is open and not the one just laid. */
  const paintAt = (x: number, y: number, tap: boolean): void => {
    const f = finger.current;
    const square = dropSquare(x, y, latest.current.level);
    // Only a gesture begun on closed land says why nothing changed; one wandering off the open land mid-stroke stays quiet.
    if (!square && f.painted === null && !f.toldClosed && squareAt(x, y)) {
      f.toldClosed = true;
      latest.current.onPaintClosed?.();
    }
    if (!square || (f.painted?.[0] === square[0] && f.painted[1] === square[1])) return;
    f.painted = square;
    latest.current.onPaint?.(square[0], square[1], tap);
  };

  /** Shows a square red for a moment, where something else stands, and says no. */
  const refuse = (id: string | null | undefined, u: number, v: number): void => {
    setRefused((was) => ({ u, v, n: (was?.n ?? 0) + 1 }));
    // The red goes when its pulse is over, timed here rather than by the pulse, which a newer refusal cuts short.
    if (refusing.current) clearTimeout(refusing.current);
    refusing.current = setTimeout(() => {
      refusing.current = null;
      setRefused(null);
    }, REFUSE_MS);
    haptic('wrong');
    if (id) latest.current.onRefuse?.(id, u, v);
  };

  /** Sets the carried thing, its ground and its shadow over the ground point the finger holds it above. */
  const follow = (c: Carry, x: number, y: number): void => {
    const { view: v, k: scale } = latest.current;
    const held: [number, number] = [x - c.grab[0], y - c.grab[1]];
    const at = standingAt(c.picture, c.kind, ...held);
    /** Places a box in points, from the view's corner or else from the corner of another box. */
    const set = (values: typeof ghost.box, box: GardenBox, within: { left: number; top: number } = v): void => {
      values.left.setValue((box.left - within.left) * scale);
      values.top.setValue((box.top - within.top) * scale);
      values.width.setValue(box.width * scale);
      values.height.setValue(box.height * scale);
    };
    set(ghost.box, at.box);
    if (at.shadow) set(ghost.shadow, at.shadow.box);
    const ground = groundOf(c.kind);
    if (ground) set(ghost.ground, pictureBox(ground, ...held), at.box);
  };

  const lift = (): void => {
    const f = finger.current;
    const spot = f.id ? latest.current.laid.find((p) => p.thing.id === f.id) : null;
    if (!spot || !f.id) return;
    const [gx, gy] = squareMiddle(spot.thing.u, spot.thing.v);
    const c: Carry = {
      id: f.id,
      picture: spot.picture,
      kind: spot.thing.kind,
      from: [spot.thing.u, spot.thing.v],
      grab: [f.x - gx, f.y - gy],
      hold: [((f.x - spot.box.left) / spot.box.width) * 100, ((f.y - spot.box.top) / spot.box.height) * 100],
      rise: LIFT_RISE * spot.box.height * latest.current.k,
    };
    f.lifted = c;
    f.over = c.from;
    f.tilt = 0;
    follow(c, f.x, f.y);
    ghost.tilt.setValue(0);
    ghost.lift.setValue(latest.current.reduce ? 1 : 0);
    // Up off the grass with a little overshoot, most of the way in a tenth of a second.
    if (!latest.current.reduce) Animated.spring(ghost.lift, { toValue: 1, stiffness: 600, damping: 29, mass: 1, useNativeDriver: true }).start();
    setCarry(c);
    setOver(c.from);
    setPressing(null);
    haptic('tap');
    latest.current.onCarry?.(c.id);
  };

  /**
   * Sets a carried thing down: on the square under it when `drop` and that is open and free, else back where it came
   * from. Let go over something else, or over land not yet open, that square flashes red as the thing goes home.
   */
  const letGo = (drop: boolean): void => {
    const f = finger.current;
    const c = f.lifted;
    if (!c) return;
    f.lifted = null;
    f.over = null;
    const gx = f.x - c.grab[0];
    const gy = f.y - c.grab[1];
    const to = drop ? dropSquare(gx, gy, latest.current.level) : null;
    const closedAt = drop && !to ? squareAt(gx, gy) : null;
    const elsewhere = to !== null && (to[0] !== c.from[0] || to[1] !== c.from[1]);
    const no = elsewhere && latest.current.taken(to[0], to[1], c.id);
    spots.current?.set(c.id, { x: gx, y: gy, tilt: f.tilt, back: no || closedAt !== null });
    setCarry(null);
    setOver(null);
    latest.current.onCarry?.(null);
    if (no) refuse(c.id, to[0], to[1]);
    else if (closedAt) {
      refuse(null, closedAt[0], closedAt[1]);
      latest.current.onDropClosed?.(c.id);
    } else if (elsewhere) latest.current.onDrop?.(c.id, to[0], to[1]);
  };

  /** Where a finger is, in scene units, from where it came down and how far it has moved. */
  const sceneAt = (gesture: PanResponderGestureState): [number, number] => {
    const { view: v, k: scale } = latest.current;
    const [sx, sy] = finger.current.start;
    return [v.left + (sx + gesture.dx) / scale, v.top + (sy + gesture.dy) / scale];
  };

  const stopHold = (): void => {
    const f = finger.current;
    if (f.timer) clearTimeout(f.timer);
    f.timer = null;
    f.id = null;
    setPressing(null);
  };

  const touch = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // While a thing is carried, or a path drawn, the finger stays here; until then the page may take it to scroll.
      onPanResponderTerminationRequest: () => finger.current.lifted === null && !finger.current.painting,
      onPanResponderGrant: (e: GestureResponderEvent) => {
        const f = finger.current;
        const { view: v, k: scale, picking: picks, onDrop: drops } = latest.current;
        f.start = [e.nativeEvent.locationX, e.nativeEvent.locationY];
        f.x = v.left + f.start[0] / scale;
        f.y = v.top + f.start[1] / scale;
        f.painted = null;
        f.painting = false;
        f.toldClosed = false;
        const picked = picks ? pickAt(f.x, f.y) : null;
        f.id = picked && picked !== 'visitor' && 'id' in picked ? picked.id : null;
        if (f.id && drops) {
          setPressing(f.id);
          f.timer = setTimeout(lift, HOLD_MS);
        }
      },
      onPanResponderMove: (_e: GestureResponderEvent, gesture: PanResponderGestureState) => {
        const f = finger.current;
        if (latest.current.onPaint) {
          if (!f.painting) {
            if (gesture.numberActiveTouches > 1 || Math.hypot(gesture.dx, gesture.dy) <= SLOP) return;
            // Drawn rather than tapped: the square it came down on is laid first, then each it passes over.
            f.painting = true;
            latest.current.onPainting?.(true);
            paintAt(f.x, f.y, false);
          }
          const [x, y] = sceneAt(gesture);
          paintAt(x, y, false);
          return;
        }
        if (!f.lifted) {
          // Moving first, or a second finger come down for a pinch, is no pick-up.
          if (gesture.numberActiveTouches > 1 || Math.hypot(gesture.dx, gesture.dy) > SLOP) stopHold();
          return;
        }
        [f.x, f.y] = sceneAt(gesture);
        const c = f.lifted;
        follow(c, f.x, f.y);
        if (!latest.current.reduce) {
          const aim = Math.max(-TILT_MOST, Math.min(TILT_MOST, gesture.vx * TILT_PER_SPEED));
          f.tilt += (aim - f.tilt) * 0.35;
          ghost.tilt.setValue(f.tilt);
        }
        const square = dropSquare(f.x - c.grab[0], f.y - c.grab[1], latest.current.level);
        if (square?.[0] !== f.over?.[0] || square?.[1] !== f.over?.[1]) {
          f.over = square;
          setOver(square);
          // A tick for each square it could be set down on; over something else the red says it, not the hand.
          if (square && !latest.current.taken(square[0], square[1], c.id)) haptic('select');
        }
      },
      onPanResponderRelease: (_e: GestureResponderEvent, gesture: PanResponderGestureState) => {
        const f = finger.current;
        if (latest.current.onPaint) {
          if (f.painting) latest.current.onPainting?.(false);
          else if (Math.hypot(gesture.dx, gesture.dy) <= SLOP) paintAt(f.x, f.y, true);
          f.painting = false;
          f.painted = null;
          return;
        }
        if (f.lifted) {
          [f.x, f.y] = sceneAt(gesture);
          letGo(true);
        } else if (Math.hypot(gesture.dx, gesture.dy) <= SLOP) {
          const { onSquare: chooses, onThing: opens, level: open, moving: mover, taken: full } = latest.current;
          if (chooses) {
            const square = squareAt(f.x, f.y);
            if (square && isOpen(square[0], square[1], open)) {
              if (full(square[0], square[1], mover)) refuse(mover, square[0], square[1]);
              else chooses(square[0], square[1]);
            }
          } else {
            const picked = pickAt(f.x, f.y);
            if (picked === 'visitor') latest.current.onVisitor?.();
            else if (picked && 'place' in picked) latest.current.onPlace?.(picked.place);
            else if (picked) opens?.(picked.id);
          }
        }
        stopHold();
      },
      onPanResponderTerminate: () => {
        const f = finger.current;
        if (f.painting) latest.current.onPainting?.(false);
        f.painting = false;
        f.painted = null;
        letGo(false);
        stopHold();
      },
    }),
  ).current;

  // A carried thing swings back upright once the finger is still.
  useEffect(() => {
    if (!carry || reduce) return;
    const settle = setInterval(() => {
      const f = finger.current;
      if (Math.abs(f.tilt) < 0.05) return;
      f.tilt *= 0.7;
      ghost.tilt.setValue(f.tilt);
    }, 50);
    return () => clearInterval(settle);
  }, [carry, reduce, ghost]);

  useEffect(() => {
    const f = finger.current;
    return () => void (f.timer && clearTimeout(f.timer));
  }, []);

  const carried = carry ? laid.find((p) => p.thing.id === carry.id) : undefined;
  const carriedGround = carry ? groundOf(carry.kind) : null;
  // The next step's thing is pointed at only while the garden is simply looked at.
  const pointed = pointAt && !carry && !onSquare && !onPaint ? (laid.find((p) => p.thing.id === pointAt) ?? null) : null;
  return (
    <View
      style={[styles.scene, { width, height, backgroundColor: GARDEN_THEME_KINDS[theme].sky }]}
      // Drawn only to be seen, it is one picture with its words; to be used, its buttons are found one by one.
      accessible={!onThing && !onSquare && !onPaint}
      accessibilityRole={!onThing && !onSquare && !onPaint ? 'image' : undefined}
      accessibilityLabel={label}
      testID="garden-scene"
    >
      <Image {...UNSEEN} source={pictureOf(hillPicture(level, theme))} style={placed(hillBox(level, theme))} testID={`garden-hill-${theme}`} />
      {floor.map((tile) => {
        const name = `tile-${tile.kind}`;
        if (!hasPicture(name)) return null;
        const [x, y] = squareMiddle(tile.u, tile.v);
        return <Tile key={`tile-${tile.u},${tile.v},${tile.kind}`} source={pictureOf(name)} box={placed(pictureBox(name, x, y))} />;
      })}
      {laid.map((p, i) => {
        if (!p.ground) return null;
        const box = placed(p.ground.box);
        return (
          <Glider
            key={`ground-${p.thing.id ?? i}`}
            register={keep('ground', p.thing.id)}
            source={pictureOf(p.ground.picture)}
            box={box}
            hidden={carry?.id === p.thing.id}
            origin={footOf(p, box, view, k, true)}
          />
        );
      })}
      {pointed ? <PointerRing key={`ring-${pointAt}`} id={pointAt!} u={pointed.thing.u} v={pointed.thing.v} view={view} k={k} /> : null}
      {carry ? (
        <Svg {...UNSEEN} style={StyleSheet.absoluteFill} viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`}>
          {squares.map(([u, v]) => {
            if (taken(u, v, carry.id)) return null;
            const lit = over?.[0] === u && over[1] === v;
            return (
              <Polygon
                key={`${u},${v}`}
                points={squareCorners(u, v)
                  .map(([x, y]) => `${x},${y}`)
                  .join(' ')}
                fill={lit ? 'rgba(255, 250, 215, 0.42)' : 'rgba(255, 253, 240, 0.08)'}
                stroke={lit ? '#fffbe8' : 'rgba(255, 253, 240, 0.55)'}
                strokeWidth={(lit ? 1.6 : 1) / k}
                strokeDasharray={lit ? undefined : `${4 / k} ${3 / k}`}
              />
            );
          })}
          {blocked && over ? <RedSquare u={over[0]} v={over[1]} k={k} /> : null}
        </Svg>
      ) : null}
      {refused ? <RedFlash key={refused.n} u={refused.u} v={refused.v} view={view} k={k} /> : null}
      <View {...UNSEEN} style={[StyleSheet.absoluteFill, { opacity: GARDEN_SHADOW_ALPHA }]} needsOffscreenAlphaCompositing>
        {places.map((p) => (p.shadow && hasPicture(p.shadow.picture) ? <Image key={`place-shadow-${p.place}`} source={pictureOf(p.shadow.picture)} style={placed(p.shadow.box)} /> : null))}
        {laid.map((p, i) => {
          if (!p.shadow) return null;
          const box = placed(p.shadow.box);
          const foot = footOf(p, box, view, k);
          return <Glider key={`shadow-${p.thing.id ?? i}`} register={keep('shadow', p.thing.id)} source={pictureOf(p.shadow.picture)} box={box} hidden={carry?.id === p.thing.id} origin={foot} />;
        })}
        {carry && carried?.shadow ? (
          <Animated.Image source={pictureOf(carried.shadow.picture)} style={[styles.carriedShadow, { position: 'absolute', ...ghost.shadow }]} />
        ) : null}
        {guest?.shadow ? <Guest key={`shadow-${guest.kind}`} source={pictureOf(guest.shadow.picture)} box={placed(guest.shadow.box)} arriving={guest.arriving} /> : null}
      </View>
      {tint ? <View {...UNSEEN} style={[StyleSheet.absoluteFill, { backgroundColor: tint.color }, lightOn('multiply', tint.alpha)]} testID={`garden-light-${tint.part}`} /> : null}
      {laid.map((p, i) => {
        const id = p.thing.id;
        const box = placed(p.box);
        const thing = (
          <Thing
            key={id ?? `${p.thing.u},${p.thing.v},${i}`}
            register={keep('thing', id)}
            picture={p.picture}
            box={box}
            origin={footOf(p, box, view, k)}
            chosen={id !== undefined && selected === id}
            springs={id !== undefined && grew?.has(id) === true}
            drinks={id !== undefined && rain?.has(id) === true}
            pressed={id !== undefined && pressing === id}
            nudge={refused !== null && refused.u === p.thing.u && refused.v === p.thing.v ? refused.n : 0}
            hidden={id !== undefined && carry?.id === id}
            sway={alive && !still && id !== undefined && carry?.id !== id ? gardenSway({ id, kind: p.thing.kind, stage: p.thing.stage }, p.picture) : null}
            light={tint}
          />
        );
        // The visitor is drawn among the things, in front of those behind it and behind those in front.
        if (guest && i === guestAt) return [<Guest key={`guest-${guest.kind}`} source={pictureOf(guest.picture)} box={placed(guest.box)} arriving={guest.arriving} light={tint} />, thing];
        return thing;
      })}
      {guest && guestAt === -1 ? <Guest key={`guest-${guest.kind}`} source={pictureOf(guest.picture)} box={placed(guest.box)} arriving={guest.arriving} light={tint} /> : null}
      {places.map((p) =>
        !hasPicture(p.picture) ? null : p.place === 'fire' && (fire === 1 || fire === 2) ? (
          <VillageFire key="place-fire" source={pictureOf(p.picture)} box={placed(p.box)} stage={fire} />
        ) : (
          <Lit key={`place-${p.place}`} source={pictureOf(p.picture)} style={placed(p.box)} light={tint} testID={`garden-place-${p.place}`} />
        ),
      )}
      {critters ? (
        <GardenCritters
          spots={perches}
          still={still}
          view={view}
          k={k}
          light={tint}
          quiet={quiet || carry !== null || onSquare !== undefined || onPaint !== undefined || shower || !critterHour(light?.part)}
        />
      ) : null}
      <Lit source={pictureOf(cloudsPicture(theme))} style={placed(cloudsBox(theme))} light={tint} />
      {light && light.glow > 0 ? (
        <Svg {...UNSEEN} style={[StyleSheet.absoluteFill, lightOn('screen', light.glow)]} viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`} testID="garden-lamps">
          <Defs>
            <RadialGradient id="garden-lamp">
              <Stop offset="0" stopColor="#fff1c4" stopOpacity="0.95" />
              <Stop offset="0.16" stopColor="#ffd27a" stopOpacity="0.6" />
              <Stop offset="0.5" stopColor="#ffb54d" stopOpacity="0.2" />
              <Stop offset="1" stopColor="#ff9d3d" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          {lamps.map((l, i) => (
            <Circle key={i} cx={l.x} cy={l.y} r={l.r} fill="url(#garden-lamp)" opacity={l.strength} />
          ))}
        </Svg>
      ) : null}
      {GARDEN_THEME_KINDS[theme].drift && !still ? <GardenDrift kind={GARDEN_THEME_KINDS[theme].drift!} width={width} height={height} /> : null}
      {shower && !still ? <Shower width={width} height={height} /> : null}
      {/* Every sign over everything painted, so a crop behind a tree still shows it can be picked; keyed by its square, it pops up afresh where its thing is set down. */}
      {laid.map((p) => {
        const id = p.thing.id;
        const sign = id && carry?.id !== id ? signOf(p.thing, thirsty) : null;
        if (!sign) return null;
        const at = placed(p.box);
        return <ThingSign key={`sign-${id}-${p.thing.u},${p.thing.v}`} sign={sign} x={at.left + at.width / 2} top={at.top - SIGN * SIGN_UP} bob={alive ? bob : null} />;
      })}
      {pointed ? (
        <PointerMarker
          key={`marker-${pointAt}`}
          id={pointAt!}
          x={(pointed.box.left + pointed.box.width / 2 - view.left) * k}
          tip={(pointed.box.top - view.top) * k - (signOf(pointed.thing, thirsty) ? SIGN * SIGN_UP : 0) - MARKER_GAP}
        />
      ) : null}
      {carry ? (
        <Animated.View {...UNSEEN} style={{ position: 'absolute', ...ghost.box }} testID="garden-carried">
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                transformOrigin: `${carry.hold[0]}% ${carry.hold[1]}%`,
                transform: [
                  { translateY: ghost.lift.interpolate({ inputRange: [0, 1], outputRange: [0, -carry.rise] }) },
                  { rotate: ghost.tilt.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) },
                  { scale: ghost.lift.interpolate({ inputRange: [0, 1], outputRange: [1, LIFT_SCALE] }) },
                ],
              },
            ]}
          >
            {carriedGround ? <Animated.Image source={pictureOf(carriedGround)} style={{ position: 'absolute', ...ghost.ground }} /> : null}
            {carriedGround && tint ? (
              <Animated.Image source={pictureOf(carriedGround)} style={[{ position: 'absolute', ...ghost.ground }, lightOn('multiply', tint.alpha)]} tintColor={tint.color} />
            ) : null}
            <Lit source={pictureOf(carry.picture)} style={[StyleSheet.absoluteFill, styles.fill]} light={tint} />
          </Animated.View>
          {blocked ? (
            <View style={styles.noSign} testID="garden-blocked">
              <Icon name="block" size={15} color="#ffffff" />
            </View>
          ) : null}
        </Animated.View>
      ) : null}
      {onSquare ? (
        <Svg {...UNSEEN} style={StyleSheet.absoluteFill} viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`}>
          {squares.map(([u, v]) => {
            // A square something else stands on is drawn faintly, as not on offer.
            const full = taken(u, v, moving);
            return (
              <Polygon
                key={`${u},${v}`}
                points={squareCorners(u, v)
                  .map(([x, y]) => `${x},${y}`)
                  .join(' ')}
                fill={full ? 'none' : 'rgba(255, 253, 240, 0.22)'}
                stroke={full ? 'rgba(255, 253, 240, 0.35)' : 'rgba(255, 253, 240, 0.85)'}
                strokeWidth={1.5 / k}
              />
            );
          })}
        </Svg>
      ) : null}

      {onPaint ? (
        <Svg {...UNSEEN} style={StyleSheet.absoluteFill} viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`}>
          {squares.map(([u, v]) => (
            <Polygon
              key={`${u},${v}`}
              points={squareCorners(u, v)
                .map(([x, y]) => `${x},${y}`)
                .join(' ')}
              fill="none"
              stroke="rgba(255, 253, 240, 0.6)"
              strokeWidth={1 / k}
              strokeDasharray={`${4 / k} ${3 / k}`}
            />
          ))}
        </Svg>
      ) : null}

      {/*
        For screen readers: each thing, or each open square, as a button where it stands, answering its own activation
        rather than a tap at its middle, where another thing may be painted in front. A finger meets the layer above.
      */}
      {picking
        ? laid.map((p) => {
            const id = p.thing.id;
            const box = placed(p.box);
            // The sign over it is part of its button.
            const up = signOf(p.thing, thirsty) ? SIGN * SIGN_UP : 0;
            return id ? (
              <Pressable
                key={`a11y-${id}`}
                reach="none"
                accessibilityRole="button"
                accessibilityLabel={thingLabel?.(p.thing)}
                accessibilityState={{ selected: selected === id }}
                accessibilityActions={onMove && moveLabel ? [...ACTIVATE, { name: 'move', label: moveLabel }] : ACTIVATE}
                onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'move' ? onMove?.(id) : onThing?.(id))}
                onPress={() => onThing?.(id)}
                style={{ ...box, top: box.top - up, height: box.height + up }}
                testID={`garden-thing-${id}`}
              />
            ) : null;
          })
        : null}
      {picking && guest && onVisitor ? (
        <Pressable
          reach="none"
          accessibilityRole="button"
          accessibilityLabel={visitorLabel}
          accessibilityActions={ACTIVATE}
          onAccessibilityAction={onVisitor}
          onPress={onVisitor}
          style={placed(guest.box)}
          testID="garden-visitor"
        />
      ) : null}
      {placing && !carry
        ? places.map((p) => (
            <Pressable
              key={`a11y-place-${p.place}`}
              reach="none"
              accessibilityRole="button"
              accessibilityLabel={placeLabel?.(p.place)}
              accessibilityActions={ACTIVATE}
              onAccessibilityAction={() => onPlace?.(p.place)}
              onPress={() => onPlace?.(p.place)}
              style={placed(p.box)}
              testID={`garden-open-${p.place}`}
            />
          ))
        : null}
      {onPaint
        ? squares.map(([u, v]) => {
            const [x, y] = squareMiddle(u, v);
            const side = 24 * k;
            const lay = (): void => onPaint(u, v, true);
            return (
              <Pressable
                key={`paint-${u},${v}`}
                reach="none"
                accessibilityRole="button"
                accessibilityLabel={paintLabel?.(u, v)}
                accessibilityActions={ACTIVATE}
                onAccessibilityAction={lay}
                onPress={lay}
                style={{ position: 'absolute', left: (x - view.left) * k - side / 2, top: (y - view.top) * k - side / 4, width: side, height: side / 2 }}
                testID={`garden-paint-${u}-${v}`}
              />
            );
          })
        : null}
      {onSquare
        ? squares.map(([u, v]) => {
            const [x, y] = squareMiddle(u, v);
            const side = 24 * k;
            // A square something else stands on stays in reach, to be heard, and answers with red.
            const full = taken(u, v, moving);
            const choose = (): void => (full ? refuse(moving, u, v) : onSquare(u, v));
            return (
              <Pressable
                key={`a11y-${u},${v}`}
                reach="none"
                accessibilityRole="button"
                accessibilityLabel={squareLabel?.(u, v)}
                accessibilityState={{ disabled: full }}
                accessibilityActions={ACTIVATE}
                onAccessibilityAction={choose}
                onPress={choose}
                style={{ position: 'absolute', left: (x - view.left) * k - side / 2, top: (y - view.top) * k - side / 4, width: side, height: side / 2 }}
                testID={`garden-square-${u}-${v}`}
              />
            );
          })
        : null}
      {onThing || onSquare || onPaint || onPlace ? (
        <View accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} testID="garden-touch" {...touch.panHandlers} />
      ) : null}
    </View>
  );
}

type Sign = 'gem' | 'gift' | 'water';

/** The sign a thing carries: a gem for gems to pick, a gift for a tree's crop, a drop over a full well or a friend's thirsty plant. */
function signOf(thing: SceneThing, thirsty: ReadonlySet<string> | undefined): Sign | null {
  if (thing.ready === true) return thing.kind === 'well' ? 'water' : (thing.pays ?? 0) > 0 ? 'gem' : 'gift';
  return thing.id !== undefined && thirsty?.has(thing.id) === true ? 'water' : null;
}

/**
 * The thing whose sign a point of the scene is on: the frontmost whose drawn disc is under it, else the one whose middle
 * is nearest within a fingertip's reach, so a reach never takes a tap from a neighbour's sign that shows there.
 */
function signAt(laid: ReadonlyArray<GardenPlaced<SceneThing>>, thirsty: ReadonlySet<string> | undefined, k: number, x: number, y: number): string | null {
  const reach = SIGN_REACH / 2 / k;
  let near: { id: string; d: number } | null = null;
  for (let i = laid.length - 1; i >= 0; i--) {
    const { thing, box } = laid[i]!;
    if (!thing.id || !signOf(thing, thirsty)) continue;
    // The sign's middle, a little above the top of its thing's picture.
    const middle = box.top - (SIGN * SIGN_UP - SIGN / 2) / k;
    const d = Math.hypot(x - (box.left + box.width / 2), y - middle);
    if (d <= SIGN / 2 / k) return thing.id;
    if (d <= reach && (!near || d < near.d)) near = { id: thing.id, d };
  }
  return near?.id ?? null;
}

/** Whether a point of the scene is on the pin over a thing, as `PointerMarker` draws it, within a fingertip's reach. */
function pinAt(p: GardenPlaced<SceneThing>, thirsty: ReadonlySet<string> | undefined, k: number, x: number, y: number): boolean {
  const up = signOf(p.thing, thirsty) ? SIGN * SIGN_UP : 0;
  const middle = p.box.top - (up + MARKER_GAP + MARKER / Math.SQRT2) / k;
  return Math.hypot(x - (p.box.left + p.box.width / 2), y - middle) <= SIGN_REACH / 2 / k;
}

/** A thing's sign, its middle at `x` and its top at `top` in the view: popping up when it comes, then bobbing to the scene's beat. */
function ThingSign({ sign, x, top, bob }: { sign: Sign; x: number; top: number; bob: Animated.Value | null }): React.JSX.Element {
  const reduce = useReducedMotion();
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return;
    Animated.timing(pop, { toValue: 1, duration: SIGN_POP_MS, easing: Easing.out(Easing.back(2)), useNativeDriver: true }).start();
  }, [reduce, pop]);
  return (
    <Animated.View
      {...UNSEEN}
      style={[
        styles.sign,
        {
          left: x - SIGN / 2,
          top,
          opacity: pop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [
            ...(bob ? [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -BOB] }) }] : []),
            { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          ],
        },
      ]}
      testID="garden-ready-sign"
    >
      <Icon name={sign} size={SIGN_ICON} color={SIGN_INK} />
    </Animated.View>
  );
}

/**
 * The ring on the ground under the thing the next step is done on: a cream rim with a green line outside it, so it shows
 * on the light grass and the dark alike, breathing softly; still under Reduce Motion and in a calm garden.
 */
function PointerRing({ id, u, v, view, k }: { id: string; u: number; v: number; view: GardenBox; k: number }): React.JSX.Element {
  // A calm garden keeps it still, as it keeps the wind and the critters.
  const still = useGardenStill();
  const alive = useMotionAlive() && !still;
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!alive) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: RING_MS, easing: BREATH, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: RING_MS, easing: BREATH, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [alive, pulse]);
  const rx = (RING_W * k) / 2;
  const ry = (RING_H * k) / 2;
  const [x, y] = squareMiddle(u, v);
  const wide = 2 * (rx + RING_PAD);
  const tall = 2 * (ry + RING_PAD);
  return (
    <Animated.View
      {...UNSEEN}
      style={[
        styles.ring,
        {
          left: (x - view.left) * k - wide / 2,
          top: (y - view.top) * k - tall / 2,
          width: wide,
          height: tall,
          transform: [{ scale: alive ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) : 1 }],
          opacity: alive ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) : 1,
        },
      ]}
      testID={`garden-pointer-ring-${id}`}
    >
      <Svg width={wide} height={tall}>
        <Ellipse cx={wide / 2} cy={tall / 2} rx={rx + RING_LINE + 1} ry={ry + RING_LINE + 1} fill="none" stroke={RING_GLOW} strokeWidth={2} />
        <Ellipse cx={wide / 2} cy={tall / 2} rx={rx + RING_LINE / 2} ry={ry + RING_LINE / 2} fill="none" stroke={RING_EDGE} strokeWidth={RING_LINE} />
        <Ellipse cx={wide / 2} cy={tall / 2} rx={rx - RING_RIM / 2} ry={ry - RING_RIM / 2} fill={RING_WASH} stroke={POINT_CREAM} strokeWidth={RING_RIM} />
      </Svg>
    </Animated.View>
  );
}

/** The pin pointing down at the thing the next step is done on, its tip at `x`, `tip`, bobbing gently unless the garden is calm. */
function PointerMarker({ id, x, tip }: { id: string; x: number; tip: number }): React.JSX.Element {
  const still = useGardenStill();
  const alive = useMotionAlive() && !still;
  const bounce = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!alive) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: MARKER_MS, easing: BREATH, useNativeDriver: true }),
        Animated.timing(bounce, { toValue: 0, duration: MARKER_MS, easing: BREATH, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      bounce.setValue(0);
    };
  }, [alive, bounce]);
  // A square turned on its sharp corner reaches half its diagonal below its middle.
  const middle = tip - MARKER / Math.SQRT2;
  return (
    <Animated.View
      {...UNSEEN}
      style={[
        styles.marker,
        { left: x - MARKER / 2, top: middle - MARKER / 2 },
        alive ? { transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -MARKER_BOUNCE] }) }] } : null,
      ]}
      testID={`garden-pointer-${id}`}
    >
      <View style={styles.markerDrop}>
        <View style={styles.markerDot} />
      </View>
    </Animated.View>
  );
}

/**
 * A square that says no: a red wash edged by a cream line under a deep red one, so the edge shows on the light grass
 * and the dark alike, and the red is never all there is to see. Drawn inside a scene's own view box.
 */
function RedSquare({ u, v, k }: { u: number; v: number; k: number }): React.JSX.Element {
  const points = squareCorners(u, v)
    .map(([x, y]) => `${x},${y}`)
    .join(' ');
  return (
    <>
      <Polygon points={points} fill={NO_WASH} stroke={NO_EDGE} strokeWidth={3.2 / k} strokeLinejoin="round" />
      <Polygon points={points} fill="none" stroke={NO_LINE} strokeWidth={1.6 / k} strokeLinejoin="round" />
    </>
  );
}

/** A refused square, red for a moment: one soft pulse, popping in about its middle, then fading; colour alone under Reduce Motion. */
function RedFlash({ u, v, view, k }: { u: number; v: number; view: GardenBox; k: number }): React.JSX.Element {
  const reduce = useReducedMotion();
  const seen = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(reduce ? 1 : 0.9)).current;
  useEffect(() => {
    const pulse = Animated.parallel([
      Animated.sequence([
        Animated.timing(seen, { toValue: 1, duration: REFUSE_IN_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.delay(REFUSE_HOLD_MS),
        Animated.timing(seen, { toValue: 0, duration: REFUSE_OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
      reduce ? Animated.delay(0) : Animated.spring(pop, { toValue: 1, stiffness: 600, damping: 22, mass: 1, useNativeDriver: true }),
    ]);
    pulse.start();
    return () => pulse.stop();
  }, [seen, pop, reduce]);
  const [x, y] = squareMiddle(u, v);
  return (
    <Animated.View
      {...UNSEEN}
      style={[StyleSheet.absoluteFill, { opacity: seen, transformOrigin: [(x - view.left) * k, (y - view.top) * k, 0], transform: [{ scale: pop }] }]}
      testID="garden-refused"
    >
      <Svg style={StyleSheet.absoluteFill} viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`}>
        <RedSquare u={u} v={v} k={k} />
      </Svg>
    </Animated.View>
  );
}

/** A visiting animal laid out like a thing on the grass: its picture and shadow over the middle of its square. */
interface PlacedGuest extends SceneVisitor {
  picture: GardenPictureName;
  box: GardenBox;
  shadow: { picture: GardenPictureName; box: GardenBox } | null;
}

/** Lays out a visitor, or nothing while its picture is still to come to this app. */
function guestOf(visitor: SceneVisitor | null): PlacedGuest | null {
  if (!visitor) return null;
  const picture = visitorPictureOf(visitor.kind);
  if (!hasPicture(picture)) return null;
  const [x, y] = squareMiddle(visitor.u, visitor.v);
  const foot = y + 1.5;
  const scale = depthScale(y);
  const shade = `${picture}.shadow`;
  return { ...visitor, picture, box: pictureBox(picture, x, foot, scale), shadow: hasPicture(shade) ? { picture: shade, box: pictureBox(shade, x, foot, scale) } : null };
}

/** Whether a visitor is painted at a point of the scene. */
function guestUnder(g: PlacedGuest, x: number, y: number): boolean {
  const { box, picture } = g;
  if (x < box.left || y < box.top || x >= box.left + box.width || y >= box.top + box.height) return false;
  const p = GARDEN_PICTURES[picture];
  return paintedAt(picture, ((x - box.left) / box.width) * p.w, ((y - box.top) / box.height) * p.h);
}

/** A visitor, or its shadow: still, and faded in the first time it comes. */
function Guest({ source, box, arriving, light = null }: { source: ImageSourcePropType; box: Placed; arriving: boolean; light?: GardenLight | null }): React.JSX.Element {
  const seen = useRef(new Animated.Value(arriving ? 0 : 1)).current;
  useEffect(() => {
    if (arriving) Animated.timing(seen, { toValue: 1, duration: VISIT_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [arriving, seen]);
  const guest = <Animated.Image {...UNSEEN} source={source} style={[box, { opacity: seen }]} testID="garden-guest" />;
  if (!light) return guest;
  const laid = lightOn('multiply', light.alpha);
  return (
    <>
      {guest}
      <Animated.Image {...UNSEEN} source={source} style={[box, laid, { opacity: seen.interpolate({ inputRange: [0, 1], outputRange: [0, laid.opacity] }) }]} tintColor={light.color} />
    </>
  );
}

/** How long the Newroz fire takes to breathe once while it blazes, and once it only glows. */
const FIRE_MS = { 1: 850, 2: 1600 } as const;

/**
 * The Newroz fire, breathing from its foot while it burns, slower once it only glows; still under Reduce Motion and
 * while the screen is out of sight.
 */
function VillageFire({ source, box, stage }: { source: ImageSourcePropType; box: Placed; stage: 1 | 2 }): React.JSX.Element {
  const alive = useMotionAlive();
  const still = useGardenStill();
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!alive || still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: FIRE_MS[stage], easing: BREATH, useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: FIRE_MS[stage], easing: BREATH, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      breath.setValue(0);
    };
  }, [alive, still, stage, breath]);
  // Scaled about the fire's foot, near the bottom of its picture, so it rises and settles where it stands.
  const foot = box.height * 0.38;
  const scaleY = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] });
  const shape = [box, { transform: [{ translateY: foot }, { scaleY }, { translateY: -foot }] }];
  // A burning fire gives its own light, so the hour's light is never laid over it.
  return <Animated.Image {...UNSEEN} source={source} style={shape} testID={`garden-place-fire-${stage}`} />;
}

/** A still picture with the hour's light laid over exactly what is painted, and nothing round it. */
function Lit({ source, style, light, testID }: { source: ImageSourcePropType; style: object; light: GardenLight | null; testID?: string }): React.JSX.Element {
  return (
    <>
      <Image {...UNSEEN} source={source} style={style} testID={testID} />
      {light ? <Image {...UNSEEN} source={source} style={[style, lightOn('multiply', light.alpha)]} tintColor={light.color} /> : null}
    </>
  );
}

/** A tile on the ground, fading in when laid or tried out. */
function Tile({ source, box }: { source: ImageSourcePropType; box: Placed }): React.JSX.Element {
  const seen = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(seen, { toValue: 1, duration: TILE_MS, useNativeDriver: true }).start();
  }, [seen]);
  return <Animated.Image {...UNSEEN} source={source} style={[box, { opacity: seen }]} testID="garden-tile" />;
}

/** Rain over the whole garden: thin streaks falling one after another for about two seconds, then gone. */
function Shower({ width, height }: { width: number; height: number }): React.JSX.Element {
  const drops = useRef(
    Array.from({ length: SHOWER_DROPS }, (_, i) => ({
      t: new Animated.Value(0),
      // Spread over the width and the two seconds by fixed steps, so the shower looks scattered without chance in it.
      x: ((i * 37) % 97) / 97,
      delay: (i * 223) % (SHOWER_MS - SHOWER_FALL_MS),
      long: 10 + (i % 3) * 5,
    })),
  ).current;
  useEffect(() => {
    const all = Animated.parallel(drops.map((d) => Animated.timing(d.t, { toValue: 1, duration: SHOWER_FALL_MS, delay: d.delay, easing: Easing.in(Easing.quad), useNativeDriver: true })));
    all.start();
    return () => all.stop();
  }, [drops]);
  return (
    <View {...UNSEEN} style={StyleSheet.absoluteFill} testID="garden-shower">
      {drops.map((d, i) => (
        <Animated.View
          key={i}
          style={[
            styles.streak,
            {
              left: d.x * width,
              top: -d.long,
              height: d.long,
              opacity: d.t.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 0.8, 0.8, 0] }),
              transform: [{ translateY: d.t.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.9] }) }, { rotate: '8deg' }],
            },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * Where a laid thing stands in a box of it, as a transform origin, so it grows and swings about its foot; or, for its
 * ground, about the middle of its square.
 */
function footOf(p: { thing: SceneThing }, box: Placed, view: GardenBox, k: number, middle = false): [string, string] {
  const [x, y] = squareMiddle(p.thing.u, p.thing.v);
  const foot = middle ? y : y + (groundOf(p.thing.kind) ? -0.5 : 1.5);
  const left = box.width === 0 ? 50 : (((x - view.left) * k - box.left) / box.width) * 100;
  const top = box.height === 0 ? 92 : (((foot - view.top) * k - box.top) / box.height) * 100;
  return [`${left}%`, `${top}%`];
}

interface Glide {
  tx: Animated.Value;
  ty: Animated.Value;
  r: Animated.Value;
  turn: Animated.Value;
  /** faded in when new or set down, and out while carried */
  seen: Animated.Value;
  shown: Animated.Value;
  opacity: Animated.AnimatedMultiplication<number>;
}

/** The values a piece glides with, back to where it was and forward to rest, and shows by while it is not carried. */
function useGlide(hidden: boolean): Glide {
  const g = useRef<Glide | null>(null);
  if (!g.current) {
    const seen = new Animated.Value(1);
    const shown = new Animated.Value(1);
    g.current = { tx: new Animated.Value(0), ty: new Animated.Value(0), r: new Animated.Value(1), turn: new Animated.Value(0), seen, shown, opacity: Animated.multiply(seen, shown) };
  }
  const glide = g.current;
  useLayoutEffect(() => glide.shown.setValue(hidden ? 0 : 1), [glide, hidden]);
  return glide;
}

/** Plays a glide on its values: set back to where the piece was, then out to rest. */
function glideBack(g: Glide, m: Parameters<Mover['glide']>[0], done?: () => void): void {
  g.tx.setValue(m.dx);
  g.ty.setValue(m.dy - m.rise);
  g.r.setValue(m.r);
  g.turn.setValue(m.tilt);
  const to = (value: Animated.Value, toValue: number) => Animated.timing(value, { toValue, duration: m.quick ? RETURN_MS : GLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
  Animated.parallel([to(g.tx, 0), to(g.ty, 0), to(g.r, 1), to(g.turn, 0)]).start(({ finished }) => finished && done?.());
}

/** A shadow or a ground: laid on the grass, gliding with its thing, faded in when the thing is new. */
function Glider({ register, source, box, hidden, origin }: { register: (m: Mover | null) => void; source: ImageSourcePropType; box: Placed; hidden: boolean; origin: [string, string] }): React.JSX.Element {
  const g = useGlide(hidden);
  useLayoutEffect(() => {
    const fade = (delay: number) => {
      g.seen.setValue(0);
      Animated.timing(g.seen, { toValue: 1, duration: 200, delay, useNativeDriver: true }).start();
    };
    register({ glide: (m) => glideBack(g, m), arrive: (up) => fade(up ? 0 : ARRIVE_MS * 0.4) });
    return () => register(null);
  }, [register, g]);
  return (
    <Animated.Image
      source={source}
      style={[
        box,
        {
          opacity: g.opacity,
          transformOrigin: `${origin[0]} ${origin[1]}`,
          transform: [{ translateX: g.tx }, { translateY: g.ty }, { scale: g.r }],
        },
      ]}
    />
  );
}

/**
 * One thing standing: springing up once when it has just grown, pressed into the ground while a finger holds it,
 * gliding to a new place and landing softly, dropping in when new, drinking when watered; with a soft light rim when
 * chosen. Its sign, when it has one, is drawn over the whole scene (`ThingSign`).
 */
function Thing({
  register,
  picture,
  box,
  origin,
  chosen,
  springs,
  drinks,
  pressed,
  nudge,
  hidden,
  sway,
  light,
}: {
  register: (m: Mover | null) => void;
  picture: GardenPictureName;
  box: Placed;
  origin: [string, string];
  chosen: boolean;
  springs: boolean;
  drinks: boolean;
  pressed: boolean;
  /** counts up each time something is refused its square, when it gives a small hop */
  nudge: number;
  hidden: boolean;
  /** how it leans in the wind, or none where it stands firm or nothing moves */
  sway: GardenSway | null;
  /** the hour's light, laid over the picture */
  light: GardenLight | null;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const g = useGlide(hidden);
  const grow = useRef(new Animated.Value(1)).current;
  const wide = useRef(new Animated.Value(1)).current;
  const tall = useRef(new Animated.Value(1)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const wind = useRef(new Animated.Value(0)).current;
  const lean = sway?.lean ?? 0;
  const period = sway?.period ?? 0;
  const phase = sway?.phase ?? 0;

  // It leans from one side to the other and back, starting where its own swing is, for as long as it stands there.
  useEffect(() => {
    if (lean === 0) {
      wind.setValue(0);
      return;
    }
    const half = period / 2;
    const rising = phase < 0.5;
    const along = rising ? phase * 2 : phase * 2 - 1;
    const ease = Easing.inOut(Easing.sin);
    const to = (value: number, duration: number) => Animated.timing(wind, { toValue: value, duration, easing: ease, useNativeDriver: true });
    wind.setValue(rising ? -Math.cos(Math.PI * along) : Math.cos(Math.PI * along));
    const first = rising ? 1 : -1;
    const swing = Animated.sequence([to(first, half * (1 - along)), Animated.loop(Animated.sequence([to(-first, half), to(first, half)]))]);
    swing.start();
    return () => swing.stop();
  }, [lean, period, phase, wind]);
  const skew = lean === 0 ? null : { skewX: wind.interpolate({ inputRange: [-1, 1], outputRange: [`${-lean}deg`, `${lean}deg`] }) };
  const foot = sway ? { transformOrigin: `${(sway.origin[0] * 100).toFixed(1)}% ${(sway.origin[1] * 100).toFixed(1)}%` } : null;
  const shape = { transform: [{ translateY: hop }, { scaleX: wide }, { scaleY: tall }, { scale: grow }, ...(skew ? [skew] : [])] };

  /** Pressed flat and springing back: a landing, or a drink. */
  const squash = useCallback(
    (x: number, y: number, delay = 0) =>
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          Animated.timing(wide, { toValue: x, duration: SETTLE_MS * 0.3, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(tall, { toValue: y, duration: SETTLE_MS * 0.3, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.spring(wide, { toValue: 1, speed: 18, bounciness: 10, useNativeDriver: true }),
          Animated.spring(tall, { toValue: 1, speed: 18, bounciness: 10, useNativeDriver: true }),
        ]),
      ]).start(),
    [wide, tall],
  );

  useLayoutEffect(() => {
    register({
      glide: (m) => glideBack(g, m, m.settle ? () => squash(1.07, 0.9) : undefined),
      arrive: (up) => {
        g.seen.setValue(0);
        if (up) {
          // Planted: it comes up from its foot, a little past its size, and settles.
          g.r.setValue(SPROUT_FROM);
          Animated.parallel([
            Animated.timing(g.seen, { toValue: 1, duration: ARRIVE_MS * 0.2, useNativeDriver: true }),
            Animated.timing(g.r, { toValue: 1, duration: SPROUT_MS, easing: Easing.out(Easing.back(1.8)), useNativeDriver: true }),
          ]).start();
          return;
        }
        g.ty.setValue(-box.height * 0.36);
        Animated.parallel([
          Animated.timing(g.seen, { toValue: 1, duration: ARRIVE_MS * 0.12, useNativeDriver: true }),
          Animated.timing(g.ty, { toValue: 0, duration: ARRIVE_MS * 0.45, delay: ARRIVE_MS * 0.1, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]).start(({ finished }) => finished && squash(1.1, 0.88));
      },
    });
    return () => register(null);
  }, [register, g, squash, box.height]);

  useEffect(() => {
    if (!springs || reduce) return;
    grow.setValue(0.82);
    Animated.timing(grow, { toValue: 1, duration: SPRING_MS, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }).start();
  }, [springs, reduce, grow]);

  // Held down, it presses into the ground the longer the finger stays, and springs back when let go.
  useEffect(() => {
    if (reduce) return;
    if (pressed) {
      Animated.parallel([
        Animated.timing(wide, { toValue: 1.04, duration: HOLD_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(tall, { toValue: 0.94, duration: HOLD_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
      return;
    }
    Animated.parallel([
      Animated.spring(wide, { toValue: 1, speed: 20, bounciness: 8, useNativeDriver: true }),
      Animated.spring(tall, { toValue: 1, speed: 20, bounciness: 8, useNativeDriver: true }),
    ]).start();
  }, [pressed, reduce, wide, tall]);

  useEffect(() => {
    if (drinks && !reduce && !springs) squash(0.97, 1.05, 460);
  }, [drinks, reduce, springs, squash]);

  // Something refused its square: a small hop and a settle, as if to say the square is its own.
  useEffect(() => {
    if (nudge === 0 || reduce) return;
    Animated.sequence([
      Animated.timing(hop, { toValue: -box.height * 0.03, duration: 100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(hop, { toValue: 0, duration: 110, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => finished && squash(1.03, 0.97));
  }, [nudge, reduce, hop, box.height, squash]);

  return (
    <Animated.View
      {...UNSEEN}
      style={[
        box,
        {
          opacity: g.opacity,
          transformOrigin: `${origin[0]} ${origin[1]}`,
          transform: [
            { translateX: g.tx },
            { translateY: g.ty },
            { rotate: g.turn.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) },
            { scale: g.r },
          ],
        },
      ]}
    >
      {/* The picture's own outline in a pale light, a little larger behind it, rims it without a box. */}
      {chosen ? (
        <Animated.Image
          source={pictureOf(picture)}
          style={[StyleSheet.absoluteFill, styles.rim, foot, skew ? { transform: [{ scale: 1.05 }, skew] } : null]}
          tintColor="#fffbe8"
        />
      ) : null}
      <Animated.Image source={pictureOf(picture)} style={[StyleSheet.absoluteFill, styles.picture, foot, shape]} />
      {light ? (
        <Animated.Image source={pictureOf(picture)} style={[StyleSheet.absoluteFill, styles.picture, foot, shape, lightOn('multiply', light.alpha)]} tintColor={light.color} />
      ) : null}
      {drinks && !reduce ? <Rain width={box.width} height={box.height} /> : null}
    </Animated.View>
  );
}

/** Three drops falling one after another onto a thing just watered. */
function Rain({ width, height }: { width: number; height: number }): React.JSX.Element {
  const drops = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.stagger(
      110,
      drops.map((d) => Animated.timing(d, { toValue: 1, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: true })),
    ).start();
  }, [drops]);
  const fall = height * 0.5;
  return (
    <>
      {drops.map((d, i) => (
        <Animated.View
          key={i}
          style={[
            styles.drop,
            {
              left: width * [0.3, 0.52, 0.7][i]! - 5,
              top: -height * 0.1,
              opacity: d.interpolate({ inputRange: [0, 0.2, 0.88, 1], outputRange: [0, 1, 1, 0] }),
              transform: [{ translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, fall] }) }],
            },
          ]}
        >
          <Icon name="water" size={12} />
        </Animated.View>
      ))}
    </>
  );
}

/** A picked thing's sign bursting up from the top middle of its picture, `width` wide, and a few gems flying out of it. */
export function PickBurst({ kind, width }: { kind: 'gem' | 'gift'; width: number }): React.JSX.Element {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [t]);
  return (
    <>
      <Animated.View
        style={[
          styles.sign,
          {
            left: width / 2 - SIGN / 2,
            top: -SIGN * SIGN_UP,
            opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, -SIGN * 0.4, -SIGN * 1.8] }) },
              { scale: t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1.3, 0.7] }) },
            ],
          },
        ]}
      >
        <Icon name={kind} size={SIGN_ICON} color={SIGN_INK} />
      </Animated.View>
      {kind === 'gem'
        ? [-1, 0, 1].map((n) => (
            <Animated.View
              key={n}
              style={[
                styles.spark,
                {
                  left: width / 2 - 5,
                  top: -SIGN * 0.5,
                  opacity: t.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0] }),
                  transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, n * 14] }) }, { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -SIGN * 2.2] }) }],
                },
              ]}
            >
              <Icon name="gem" size={10} />
            </Animated.View>
          ))
        : null}
    </>
  );
}

const styles = StyleSheet.create({
  scene: { overflow: 'hidden', alignSelf: 'center' },
  // Sized to the box outright: a picture's own size would otherwise win over filling it, on phones and on the web alike.
  picture: { width: '100%', height: '100%', transformOrigin: '50% 92%' },
  rim: { width: '100%', height: '100%', opacity: 0.9, transform: [{ scale: 1.05 }], transformOrigin: '50% 92%' },
  fill: { width: '100%', height: '100%' },
  carriedShadow: { opacity: 0.65, transform: [{ scale: 0.88 }] },
  noSign: {
    position: 'absolute',
    top: '2%',
    right: '2%',
    width: NO_SIGN,
    height: NO_SIGN,
    borderRadius: NO_SIGN / 2,
    borderWidth: 1.5,
    borderColor: NO_EDGE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: NO_RED,
  },
  drop: { position: 'absolute' },
  streak: { position: 'absolute', width: 1.5, borderRadius: radii.pill, backgroundColor: 'rgba(236, 244, 255, 0.9)' },
  spark: { position: 'absolute' },
  ring: { position: 'absolute' },
  marker: { position: 'absolute', width: MARKER, height: MARKER },
  // Half its side rounds three corners; the fourth, turned to point down, stays sharp.
  markerDrop: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: MARKER / 2,
    borderTopRightRadius: MARKER / 2,
    borderBottomLeftRadius: MARKER / 2,
    borderWidth: MARKER_RIM,
    borderColor: POINT_CREAM,
    backgroundColor: POINT_GREEN,
    transform: [{ rotate: '45deg' }],
    shadowColor: '#12281e',
    shadowOpacity: 0.35,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  markerDot: { width: MARKER_HOLE, height: MARKER_HOLE, borderRadius: radii.pill, backgroundColor: POINT_CREAM },
  sign: {
    position: 'absolute',
    width: SIGN,
    height: SIGN,
    borderRadius: SIGN / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fffdf5',
    shadowColor: '#12281e',
    shadowOpacity: 0.28,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
