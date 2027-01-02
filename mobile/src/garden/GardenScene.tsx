import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { cancelAnimation, Easing as Ease, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, Defs, Ellipse, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import {
  GARDEN_CART_LAID,
  GARDEN_MAIL_LAID,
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
  gardenLampLight,
  gardenLamps,
  hillBox,
  groundOf,
  hillPicture,
  isOpen,
  layOutGarden,
  paintedUnder,
  pictureBox,
  gardenBuildOver,
  gardenBuildsLaid,
  gardenCartOver,
  gardenPlacesLaid,
  squareAt,
  squareCorners,
  squareMiddle,
  thingAt,
  WAITING_PLACE,
  visitorBox,
  visitorPictureOf,
  type GardenAsk,
  type GardenAsking,
  type GardenBox,
  type GardenBuild,
  type GardenCart,
  type GardenPlaced,
  type GardenPlaceLaid,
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
  type WaitingVisitor,
} from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { Icon } from '../theme/Icon';
import { spring } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { glide, letGo, settle } from '../theme/settle';
import { Text } from '../theme/Text';
import { fitted, fontScaleCap, radii, typography } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { useGardenStill } from './calm';
import { ALONE_MS, ANIMAL_MOVES, moveOf, type AnimalMove } from './animalMoves';
import { AskBubble, WishBubble } from './AskBubble';
import { GardenBuilding } from './GardenBuilding';
import { GardenCritters } from './GardenCritters';
import { GardenDrift } from './GardenDrift';
import { lightOn, seenIn } from './light';
import { Lit, UNSEEN } from './Lit';
import { MailPigeon } from './MailPigeon';
import { GARDEN_PICTURE_FILES } from './pictureFiles';
import { VillageCart } from './VillageCart';
import { shareOrigin, type Origin } from '../theme/turnPoint';
import { useAnimated } from '../theme/useAnimated';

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

/** A place on the meadow a tap opens: the hut, the stall, the apple tree and the fire, what the stones build, the pigeon with a card, and the village's cart. */
export type MeadowPlace = GardenMeadowSpot | GardenBuild | 'mail' | 'cart';

/** Nothing being made and nothing ready, for a garden seen by somebody else. */
const IDLE = { waiting: [], making: {}, goods: {} };

/** What of the oven and the mill is drawn, back to front: from his first ask on in one's own garden, from the first stone in somebody else's. */
const buildsOf = (asking: GardenAsking | null, stones: number): ReadonlyArray<GardenPlaceLaid<GardenBuild>> =>
  (asking ? asking.stones > 0 || asking.waiting.length > 0 : stones > 0) ? gardenBuildsLaid(asking?.stones ?? stones) : [];

/** Where a building of the meadow stands in a scene `width` points wide: its middle, for what flies to it. */
export function buildPoint(level: GardenLevel, width: number, stones: number, build: GardenBuild): { x: number; y: number } | null {
  const box = gardenBuildsLaid(stones).find((p) => p.place === build)?.box;
  if (!box) return null;
  const view = gardenCamera(level);
  const k = width / view.width;
  return { x: (box.left + box.width / 2 - view.left) * k, y: (box.top + box.height / 2 - view.top) * k };
}

/** Where something stands in the village's cart in a scene `width` points wide: the middle of its picture, for what flies in or out. */
export function cartPoint(level: GardenLevel, width: number, cart: GardenCart, picture: GardenPictureName): { x: number; y: number } | null {
  const box = gardenCartOver(cart).find((o) => o.picture === picture)?.box;
  if (!box) return null;
  const view = gardenCamera(level);
  const k = width / view.width;
  return { x: (box.left + box.width / 2 - view.left) * k, y: (box.top + box.height / 2 - view.top) * k };
}

/** An animal of the garden, on the square it stands on; `arriving` fades it in, the first time it comes, and it moves a little each time `touched` counts up. */
export interface SceneVisitor {
  kind: GardenVisitorKey;
  u: number;
  v: number;
  arriving?: boolean;
  touched?: number;
}

/** How a thing that has just grown springs up, as on the website (garden.css `garden-grow`). */
const SPRING_MS = 520;

/** The round sign over a thing ready to pick, over a full well or a friend's thirsty plant: big enough to aim at. */
const SIGN = 30;
const SIGN_ICON = 18;
/** How far above its thing's picture a sign stands, in its own sizes. */
const SIGN_UP = 0.7;
/** The hut's sign: as tall as the others, as wide as a parcel and two figures, and how far over the roof it hangs. */
const HUT_SIGN = 52;
const HUT_SIGN_UP = 0.6;
const HUT_COUNT_FIT = 0.88;
/** How much lower each further row of clouds lies than the one before it, in the scene's units, and the most rows a page needs. */
const CLOUD_ROW = 34;
const CLOUD_ROWS_MOST = 12;
/** How far down the painted sky the page's own runs out over it, in the scene's units: above the highest cloud. */
const SKY_EDGE = 44;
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

/** As on the website (web/src/garden/GardenScene.tsx): a finger holds still this long to lift a thing. */
const HOLD_MS = 280;
/** A finger that moves further than this is no tap: it scrolls the page, or draws a path. */
const SLOP = 8;
/** However long a finger rests on something it cannot lift, letting go is still a tap. */
const TAP_MS = 60_000;
/** How a carried thing rides above the ground: risen a little, a little larger, over a smaller, paler shadow. */
const LIFT_RISE = 0.12;
const LIFT_SCALE = 1.08;
const LIFT_SHADOW = { scale: 0.88, opacity: 0.65 };
/** Up off the grass with a little overshoot, most of the way in a tenth of a second. */
const LIFT_SPRING = { stiffness: 600, damping: 29, mass: 1 };
/** It swings with the finger's speed, in degrees for each point a second, and hangs straight again once that is still. */
const TILT_PER_SPEED = 0.009;
const TILT_MOST = 7;
const TILT_MS = 48;
/** The share of a spring's energy left when what it moves has come to rest to the eye. */
const AT_REST = 1e-5;
/** How long a thing takes to its new place, or down to the ground, how it lands, and how something new drops in. */
const GLIDE_MS = 240;
const SETTLE_MS = 300;
const ARRIVE_MS = 520;
/** How a planted thing rises out of the ground: from this share of its size, over this long. */
const SPROUT_FROM = 0.15;
const SPROUT_MS = 640;
/** Poured over the whole garden, the water reaches each row this long after the one before. */
const WAVE_ROW_MS = 55;
/** How long after its drops set off a plant drinks. */
const DRINK_MS = 460;
/** How far a plant bends from a finger, in degrees, and how soon. */
const BEND = 5;
const BEND_MS = 90;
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

/** How one drawn piece of a thing (the thing, its shadow, its ground) gets to where it now stands. */
interface Mover {
  /** from `dx`, `dy` points away, `r` times its size */
  glide: (m: { dx: number; dy: number; r: number; settle: boolean }) => void;
  /** come in new: dropped in from above, or with `up` risen out of the ground */
  arrive: (up?: boolean) => void;
  /** set down where it stands by a finger */
  land?: () => void;
}

/** A thing in a finger's hold: how it stood when it was touched, and the point held, in shares of its picture, which it swings from. */
interface Grip {
  id: string;
  p: GardenPlaced<SceneThing>;
  hold: [number, number];
}

/** One lifted: `held` by the finger, let go and `landing`, then `down`, when what stands there shows again. */
interface Carry extends Grip {
  stage: 'held' | 'landing' | 'down';
}

/**
 * A thing in the air. The finger moves these on the phone's own thread, and only the carried picture, its shadow and the
 * square under it wear them, so nothing is drawn again while it moves.
 */
interface Flight {
  id: SharedValue<string | null>;
  /** the point of the ground it is over, in scene units */
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** how far it is lifted, from 0 on the ground to 1 */
  up: SharedValue<number>;
  /** how it swings, in degrees */
  tilt: SharedValue<number>;
  /** the open square it is over, numbered row by row, or -1 over none, and whether something else stands there */
  over: SharedValue<number>;
  blocked: SharedValue<boolean>;
}

function useFlight(): Flight {
  const id = useSharedValue<string | null>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const up = useSharedValue(0);
  const tilt = useSharedValue(0);
  const over = useSharedValue(-1);
  const blocked = useSharedValue(false);
  return useMemo(() => ({ id, x, y, up, tilt, over, blocked }), [id, x, y, up, tilt, over, blocked]);
}

/** What a finger can meet, laid out plainly for the phone's own thread, where it is worked out what is under it. */
interface Ground {
  view: GardenBox;
  /** points to a scene unit */
  k: number;
  level: GardenLevel;
  reduce: boolean;
  /** the things, back to front */
  stood: ReadonlyArray<Pick<GardenPlaced<{ id?: string; u: number; v: number }>, 'thing' | 'picture' | 'box'>>;
  /** the ids that carry a sign, and the one under the pin */
  signed: readonly string[];
  pinned: string | null;
  places: ReadonlyArray<GardenPlaceLaid<MeadowPlace>>;
  /** the mill, which stands behind the garden */
  behind: ReadonlyArray<GardenPlaceLaid<MeadowPlace>>;
  /** the place under the pin */
  pinnedPlace: MeadowPlace | null;
  /** the animals, back to front, when they answer a touch */
  guests: ReadonlyArray<Pick<PlacedGuest, 'kind' | 'u' | 'v' | 'picture' | 'box'>>;
  /** whether the things answer, and the places */
  picking: boolean;
  placing: boolean;
}

/**
 * The garden on its hill above the clouds, as on the website (web/src/garden/GardenScene.tsx): the hill with the land
 * open, the tiles laid on it, the grounds, every shadow in one layer at one alpha (so overlapping shadows do not
 * darken), the things and any visiting animal from the back to the front, and the clouds in front, seen close while the
 * garden is young (shared `gardenCamera`). A thing that can be picked carries a sign that bobs gently and is part of
 * its button; `pointAt` marks the thing the next step is done on with a ring on the ground and a marker over it. Given
 * `onThing`, a tap picks the thing painted under the finger, so a tree behind another can still be tapped where it
 * shows, and a screen reader finds each thing as a button; given `onSquare`, the open squares are drawn out and a tap
 * chooses one, for moving a thing. `waiting` is something still on its way in, bought or out of the shed: it stands on
 * the square suggested for it, pointed at, and glides to the one chosen. Given `onDrop`, a finger held still on a thing
 * lifts it, to be carried to another free square; `onCarry` says when one is lifted and set down, so the page can stop
 * scrolling meanwhile. A square something else stands on shows red and refuses it: the square flashes and the thing
 * goes straight home (`onRefuse`). Whatever moves glides to its new place and lands softly; something new drops in.
 * Given `onPaint`, the squares are drawn out for laying paths: a tap or a finger drawn across them changes each in turn,
 * and one begun on land not yet open says so (`onPaintClosed`). The places beside the garden stand on the grass below
 * it, in front of everything in it; given `onPlace`, a tap where one is painted is for it, and each is a button for a
 * screen reader; `inHut` hangs the number of things put away over the hut. The stones Hevalo's asks lay stand there as an
 * oven and a mill (`asking`, or `stones` in somebody else's garden), and what he asks for now shows in a bubble over him
 * (`ask`). While `mail` waits, the pigeon stands before the garden with a postcard, one more place to tap. Given `beyond`,
 * the scene is a page's whole background: its hill and clouds are not cut at the view's edges, and the sea of clouds runs
 * on to the page's bottom.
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
  waiting = null,
  onMove,
  moveLabel,
  thingLabel,
  squareLabel,
  tiles,
  visitors = NOBODY,
  awaited = null,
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
  pointAtPlace = null,
  asking = null,
  stones = 0,
  ask = null,
  onAsk,
  askLabel = '',
  mail = false,
  critters = false,
  quiet = false,
  sprout,
  inHut = null,
  beyond = null,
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
  /** something on its way in, by its id, standing where it is suggested until a square is chosen for it */
  waiting?: (SceneThing & { id: string }) | null;
  /** a screen reader's own action on a thing, `moveLabel` by name, to move it by choosing a square */
  onMove?: (id: string) => void;
  moveLabel?: string;
  thingLabel?: (thing: SceneThing) => string;
  squareLabel?: (u: number, v: number) => string;
  /** the floor laid, drawn under everything that stands */
  tiles?: readonly GardenTile[];
  /** the garden's animals there today, and the one still to come, at the edge of the hill under a bubble with what it waits for; a tap on either is `onVisitor` */
  visitors?: readonly SceneVisitor[];
  awaited?: Pick<WaitingVisitor, 'kind' | 'likes'> | null;
  onVisitor?: (kind: GardenVisitorKey) => void;
  visitorLabel?: (kind: GardenVisitorKey) => string;
  /** a shower of rain falls over the whole garden while this is true */
  shower?: boolean;
  /** laying paths: a square tapped (`tap`) or a finger drawn over it; `onPainting` says when a drawn stroke starts and ends */
  onPaint?: (u: number, v: number, tap: boolean) => void;
  onPainting?: (on: boolean) => void;
  /** a tap or stroke begun on a square of the hill not yet open, where no tile can go */
  onPaintClosed?: () => void;
  paintLabel?: (u: number, v: number) => string;
  /** one of the places beside the garden tapped: the hut, the stall, the apple tree, the oven or the mill */
  onPlace?: (place: MeadowPlace) => void;
  placeLabel?: (place: MeadowPlace) => string;
  /** the Newroz fire on the meadow while the festival lasts, at its stage */
  fire?: NewrozStage | null;
  /** the light of the learner's hour over the painting, or none for the plain light of day */
  light?: GardenLight | null;
  /** the thing the next step is done on, pointed at while nothing is moved, carried or laid */
  pointAt?: string | null;
  /** the place the next step is done at, where it is one of these rather than a thing */
  pointAtPlace?: MeadowPlace | null;
  /** what Hevalo's asks have built so far, what is being made there and what is ready, in one's own garden */
  asking?: GardenAsking | null;
  /** the stones laid in somebody else's garden, which stand there as built */
  stones?: number;
  /** what he or one of the animals asks for now, shown in a bubble over whoever asks; a tap on it is `onAsk` */
  ask?: GardenAsk | null;
  onAsk?: () => void;
  askLabel?: string;
  /** whether the pigeon stands there with a postcard; it flies off when this ends */
  mail?: boolean;
  /** a bee or a sparrow now and then, over what calls it */
  critters?: boolean;
  /** the learner is busy elsewhere on the screen, so no critter comes and one here leaves */
  quiet?: boolean;
  /** ids that rise out of the ground when they first appear, as something planted does, rather than drop in */
  sprout?: ReadonlySet<string>;
  /** how many things wait in the hut, over its roof as a sign, or none */
  inHut?: string | null;
  /** how far the page runs on above and below the view, in points, for the scene to fill */
  beyond?: { above: number; below: number } | null;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const still = useGardenStill();
  const alive = useMotionAlive();
  const [pressed, setPressed] = useState<Grip | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);
  const held = carry?.stage === 'held' ? carry : null;
  /** The thing whose place stands empty, since it is in the air. */
  const away = carry && carry.stage !== 'down' ? carry.id : null;
  const flight = useFlight();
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
  const greets = onVisitor !== undefined;

  // What was on its way in is gone from here the moment the garden has it standing there.
  const coming = waiting && !things.some((x) => x.u === waiting.u && x.v === waiting.v) ? waiting : null;
  const laid = useMemo(() => layOutGarden(coming ? [...things, coming] : things), [things, coming]);
  // A critter keeps off what carries a sign or the marker for the next step, which would hide it once it settled.
  const perches = useMemo(
    () =>
      laid.flatMap(({ thing, picture, box }) =>
        thing.id && signOf(thing, thirsty) === null && thing.id !== pointAt ? [{ thing: { id: thing.id, kind: thing.kind, stage: thing.stage }, picture, box }] : [],
      ),
    [laid, thirsty, pointAt],
  );
  const builds = useMemo(() => buildsOf(asking, stones), [asking, stones]);
  const cart = asking?.cart ?? null;
  const carted = cart !== null && cart.at !== 'away';
  const [cartMoves, setCartMoves] = useState(false);
  // The oven stands on the meadow just behind the apple tree, the cart in front of it; the mill at the back, behind all that grows.
  const places = useMemo(
    () => [
      ...gardenPlacesLaid(fire).flatMap<GardenPlaceLaid<MeadowPlace>>((p) => (p.place === 'orchard' ? [...builds.filter((b) => b.place === 'oven'), ...(mail ? [GARDEN_MAIL_LAID] : []), p] : [p])),
      ...(carted ? [GARDEN_CART_LAID] : []),
    ],
    [fire, builds, mail, carted],
  );
  const behind = useMemo(() => builds.filter((b) => b.place === 'mill'), [builds]);
  const baking = asking?.making.oven !== undefined;
  const lamps = useMemo(() => gardenLamps(fire, baking), [fire, baking]);
  const lit = useMemo(() => gardenLampLight(lamps), [lamps]);
  // The light tints each picture on its own, so the signs over things keep their colours.
  const tint = light && light.alpha > 0 ? light : null;
  // Every sign bobs to one slow beat, while there is one and the screen is in front.
  const signed = laid.some((p) => signOf(p.thing, thirsty) !== null);
  const bob = useAnimated(0);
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
  const next = awaited?.kind ?? null;
  const guests = useMemo(() => [...visitors, ...(next ? [{ kind: next, u: WAITING_PLACE[0], v: WAITING_PLACE[1], waits: true }] : [])].map(guestOf).sort((a, b) => a.u + a.v - (b.u + b.v)), [visitors, next]);
  /** Each animal among the things, before the first one in front of it. */
  const guestsAt = useMemo(() => {
    const rows = new Map<number, PlacedGuest[]>();
    for (const g of guests) {
      const at = laid.findIndex((p) => p.thing.u + p.thing.v > g.u + g.v || (p.thing.u + p.thing.v === g.u + g.v && p.thing.u > g.u));
      rows.set(at, [...(rows.get(at) ?? []), g]);
    }
    return rows;
  }, [guests, laid]);
  const view = useMemo(() => gardenCamera(level), [level]);
  const k = width / view.width;
  const height = view.height * k;
  // The air the weather falls through: the view, and the page's sky over it and clouds under it where it runs on.
  const above = beyond?.above ?? 0;
  const air = height + above + (beyond?.below ?? 0);
  const ground = useMemo<Ground>(
    () => ({
      view,
      k,
      level,
      reduce,
      stood: laid.map(({ thing: { id, u, v }, picture, box }) => ({ thing: { id, u, v }, picture, box })),
      signed: laid.flatMap(({ thing }) => (thing.id && signOf(thing, thirsty) ? [thing.id] : [])),
      pinned: pointAt ?? null,
      places,
      behind,
      pinnedPlace: pointAtPlace,
      guests: greets ? guests.map(({ kind, u, v, picture, box }) => ({ kind, u, v, picture, box })) : [],
      picking,
      placing,
    }),
    [view, k, level, reduce, laid, thirsty, pointAt, places, behind, pointAtPlace, guests, greets, picking, placing],
  );
  /** A box in scene units as a place in the view, in points. */
  const placed = useCallback(
    (box: GardenBox): Placed => ({
      position: 'absolute',
      left: (box.left - view.left) * k,
      top: (box.top - view.top) * k,
      width: box.width * k,
      height: box.height * k,
    }),
    [view, k],
  );
  // Where each thing and animal stands, kept while none of them moves: a touch or the page coming to the front then
  // draws only what it changes.
  const stands = useMemo(
    () =>
      laid.map((p) => {
        const at = (box: GardenBox, middle = false): Stand => {
          const there = placed(box);
          return { box: there, origin: footOf(p, there, view, k, middle) };
        };
        const { id, kind, stage } = p.thing;
        return { thing: at(p.box), ground: p.ground ? at(p.ground.box, true) : null, shadow: p.shadow ? at(p.shadow.box) : null, sway: id !== undefined ? gardenSway({ id, kind, stage }, p.picture) : null };
      }),
    [laid, placed, view, k],
  );
  const perched = useMemo(() => new Map(guests.map((g) => [g.kind, { box: placed(g.box), shadow: g.shadow ? placed(g.shadow.box) : null }])), [guests, placed]);
  const animal = (g: PlacedGuest): React.JSX.Element => (
    <Guest key={`guest-${g.kind}`} source={pictureOf(g.picture)} box={perched.get(g.kind)!.box} at={`${g.u},${g.v}`} arriving={g.arriving} move={reduce ? null : ANIMAL_MOVES[g.kind]} touched={g.touched} lively={alive && !still} light={tint} testID={g.waits ? 'garden-next' : 'garden-guest'} />
  );
  const mover = coming?.id ?? moving;
  const taken = (u: number, v: number, id: string | null | undefined): boolean => standsThere(ground.stood, u, v, id ?? undefined);
  const squares = useMemo(() => {
    const out: Array<[number, number]> = [];
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) if (isOpen(u, v, level)) out.push([u, v]);
    return out;
  }, [level]);

  const [movers, keep] = useMovers();
  /** The middle of the square each thing stood on when last drawn. */
  const spots = useRef<Map<string, { x: number; y: number }> | null>(null);
  /** The id something on its way in was last drawn by, until the garden's own id takes its square. */
  const cameAs = useRef<string | null>(null);
  // Each time the things are drawn, whatever stands somewhere new glides there from where it was, and lands softly
  // unless it is only stepping aside for something still carried; whatever was not there before drops in, or rises if
  // it was planted. The one in the air comes down by itself.
  useLayoutEffect(() => {
    const known = spots.current;
    const now = new Map<string, { x: number; y: number }>();
    for (const p of laid) {
      const [x, y] = squareMiddle(p.thing.u, p.thing.v);
      if (p.thing.id) now.set(p.thing.id, { x, y });
    }
    spots.current = now;
    const was = cameAs.current;
    cameAs.current = coming?.id ?? null;
    if (!known || reduce) return;
    const left = was !== null && !now.has(was) ? known.get(was) : undefined;
    for (const p of laid) {
      const id = p.thing.id;
      if (!id || id === away) continue;
      const to = now.get(id)!;
      const from = known.get(id);
      // Set down where it already stood waiting, it only settles into the ground.
      if (!from && left && left.x === to.x && left.y === to.y) {
        movers.current.get(`thing:${id}`)?.land?.();
        continue;
      }
      if (!from) {
        for (const part of ['thing', 'shadow', 'ground']) movers.current.get(`${part}:${id}`)?.arrive(sprout?.has(id));
        continue;
      }
      if (from.x === to.x && from.y === to.y) continue;
      const move = { dx: (from.x - to.x) * k, dy: (from.y - to.y) * k, r: depthScale(from.y) / depthScale(to.y), settle: !held };
      movers.current.get(`thing:${id}`)?.glide(move);
      movers.current.get(`shadow:${id}`)?.glide(move);
      // The ground keeps its size, filling its square.
      movers.current.get(`ground:${id}`)?.glide({ ...move, r: 1 });
    }
  }, [laid, held, away, k, reduce, sprout, coming, movers]);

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
    if (id) onRefuse?.(id, u, v);
  };

  /** A finger lifted where it came down, at a point of the scene. */
  const tapped = (x: number, y: number): void => {
    if (onPaint) {
      const square = dropSquare(x, y, level);
      if (square) onPaint(square[0], square[1], true);
      else if (squareAt(x, y)) onPaintClosed?.();
      return;
    }
    if (onSquare) {
      // A tap on what is waiting sets it down where it stands, however far over the square behind it is painted.
      const own = coming ? laid.find((p) => p.thing.id === coming.id) : undefined;
      if (own && paintedUnder(own, x, y)) return onSquare(own.thing.u, own.thing.v);
      const square = dropSquare(x, y, level);
      if (!square) return;
      if (taken(square[0], square[1], mover)) refuse(mover, square[0], square[1]);
      else onSquare(square[0], square[1]);
      return;
    }
    const picked = pickAt(ground, x, y);
    if (picked && 'guest' in picked) onVisitor?.(picked.guest);
    else if (picked && 'place' in picked) onPlace?.(picked.place);
    else if (picked) onThing?.(picked.id);
  };

  const gripOf = (id: string, x: number, y: number): Grip | null => {
    const p = laid.find((one) => one.thing.id === id);
    return p ? { id, p, hold: [(x - p.box.left) / p.box.width, (y - p.box.top) / p.box.height] } : null;
  };

  /**
   * What a finger did, told by the layer it touches (`GardenTouch`), which already follows it. A lifted thing is set down
   * on the square under it when that is open and free, else it goes back where it came from; let go over something else,
   * or over land not yet open, that square flashes red as the thing goes home.
   */
  const heard = useSteady((e: Did) => {
    switch (e.did) {
      case 'tap':
        return tapped(e.x, e.y);
      case 'press':
        return setPressed(gripOf(e.id, e.x, e.y));
      case 'release':
        return setPressed(null);
      case 'lift': {
        const grip = gripOf(e.id, e.x, e.y);
        setPressed(null);
        if (!grip) return setCarry(null);
        // Caught while still coming down, it keeps the picture it is already flying in.
        setCarry((c) => ({ ...(c?.id === e.id ? c : grip), stage: 'held' }));
        haptic('hold');
        return onCarry?.(e.id);
      }
      case 'over':
        // A tick for each square it could be set down on; over something else the red says it, not the hand.
        return haptic('select');
      case 'drop':
        setCarry((c) => (c?.id === e.id ? { ...c, stage: 'landing' } : c));
        onCarry?.(null);
        if (e.on === 'taken') refuse(e.id, e.u, e.v);
        else if (e.on === 'closed') {
          refuse(null, e.u, e.v);
          onDropClosed?.(e.id);
        } else if (e.on === 'free') onDrop?.(e.id, e.u, e.v);
        return;
      case 'land':
        // Should the garden have it elsewhere after all, it glides there from here.
        spots.current?.set(e.id, { x: e.x, y: e.y });
        if (!reduce) movers.current.get(`thing:${e.id}`)?.land?.();
        return setCarry((c) => (c?.id === e.id && c.stage === 'landing' ? { ...c, stage: 'down' } : c));
      case 'draw':
        return onPainting?.(e.on);
      case 'lay':
        return onPaint?.(e.u, e.v, false);
      case 'closed':
        return onPaintClosed?.();
    }
  });

  // The carried picture leaves a moment after what stands there shows again, so the place is never empty between them.
  const down = carry?.stage === 'down';
  useEffect(() => {
    if (!down) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setCarry((c) => (c?.stage === 'down' ? null : c)));
    });
    return () => cancelAnimationFrame(frame);
  }, [down]);

  /** Ready, unseen, from the moment a finger is on something it can lift, so it is there to follow even while the app is busy. */
  const ghost = carry ?? pressed;
  // While a square is chosen, the thing it is for is pointed at; else the one the next step is done on.
  const aim = onSquare ? mover : onPaint ? null : pointAt;
  /** Watered together, the water runs over the garden from the well, a row after a row. */
  const source = rain && rain.size > 1 ? laid.find((p) => p.thing.kind === 'well') : undefined;
  const drinkWait = (u: number, v: number): number => (source ? Math.max(Math.abs(u - source.thing.u), Math.abs(v - source.thing.v)) * WAVE_ROW_MS : 0);
  /** While squares are chosen the signs are put away: nothing is picked then, and they would cover the grass. */
  const choosing = onSquare !== undefined || onPaint !== undefined;
  const pointed = aim && !away ? (laid.find((p) => p.thing.id === aim) ?? null) : null;
  // Over a cart still on its way the pin would stand over bare grass.
  const pointedPlace = pointAtPlace && placing && !away && !(pointAtPlace === 'cart' && cartMoves) ? ([...behind, ...places].find((p) => p.place === pointAtPlace) ?? null) : null;
  /** The oven or the mill, with what is made there over it. */
  const building = (p: GardenPlaceLaid<GardenBuild>): React.JSX.Element => (
    <GardenBuilding
      key={`place-${p.place}`}
      picture={p.picture}
      box={placed(p.box)}
      over={gardenBuildOver(p.place, asking ?? { ...IDLE, stones }).map((o) => ({ picture: o.picture, box: placed(o.box) }))}
      light={tint}
      testID={`garden-place-${p.place}`}
    />
  );
  return (
    <View
      style={[styles.scene, { width, height }, beyond ? null : [styles.cut, { backgroundColor: GARDEN_THEME_KINDS[theme].sky }]]}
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
        const at = stands[i]!.ground;
        if (!p.ground || !at) return null;
        return (
          <Glider
            key={`ground-${p.thing.id ?? i}`}
            register={keep('ground', p.thing.id)}
            source={pictureOf(p.ground.picture)}
            box={at.box}
            hidden={away !== null && away === p.thing.id}
            origin={at.origin}
          />
        );
      })}
      {/* The squares on offer lie on the grass, under all that stands: the free ones for a thing, every one for paths. */}
      {held || onSquare || onPaint ? (
        <Svg {...UNSEEN} style={StyleSheet.absoluteFill} viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`} testID="garden-squares">
          {squares.map(([u, v]) =>
            !onPaint && taken(u, v, held ? held.id : mover) ? null : (
              <Polygon
                key={`${u},${v}`}
                points={cornersOf(u, v)}
                fill={onSquare ? 'rgba(255, 253, 240, 0.3)' : onPaint ? 'none' : 'rgba(255, 253, 240, 0.08)'}
                stroke={onSquare ? 'rgba(255, 253, 240, 0.9)' : 'rgba(255, 253, 240, 0.6)'}
                strokeWidth={(onSquare ? 1.4 : 1) / k}
                strokeDasharray={onSquare ? undefined : `${4 / k} ${3 / k}`}
              />
            ),
          )}
        </Svg>
      ) : null}
      {pointed ? <PointerRing key={`ring-${aim}`} id={aim!} u={pointed.thing.u} v={pointed.thing.v} view={view} k={k} /> : null}
      {held ? (
        <>
          <SquareUnder flight={flight} view={view} k={k} when={false}>
            <Polygon points={cornersOf(0, 0)} fill="rgba(255, 250, 215, 0.42)" stroke="#fffbe8" strokeWidth={1.6 / k} />
          </SquareUnder>
          <SquareUnder flight={flight} view={view} k={k} when>
            <RedSquare u={0} v={0} k={k} />
          </SquareUnder>
        </>
      ) : null}
      {refused ? <RedFlash key={refused.n} u={refused.u} v={refused.v} view={view} k={k} /> : null}
      <View {...UNSEEN} style={[StyleSheet.absoluteFill, { opacity: GARDEN_SHADOW_ALPHA }]} needsOffscreenAlphaCompositing>
        {[...behind, ...places].map((p) => (p.shadow && p.place !== 'cart' && hasPicture(p.shadow.picture) ? <Image key={`place-shadow-${p.place}`} source={pictureOf(p.shadow.picture)} style={placed(p.shadow.box)} /> : null))}
        {laid.map((p, i) => {
          const at = stands[i]!.shadow;
          if (!p.shadow || !at) return null;
          return <Glider key={`shadow-${p.thing.id ?? i}`} register={keep('shadow', p.thing.id)} source={pictureOf(p.shadow.picture)} box={at.box} hidden={away !== null && away === p.thing.id} origin={at.origin} />;
        })}
        {ghost?.p.shadow ? (
          <CarriedShadow key={`shadow-${ghost.id}`} grip={ghost} lifted={carry !== null} flight={flight} source={pictureOf(ghost.p.shadow.picture)} box={placed(ghost.p.shadow.box)} view={view} k={k} />
        ) : null}
        {guests.map((g) => (g.shadow ? <Guest key={`shadow-${g.kind}`} source={pictureOf(g.shadow.picture)} box={perched.get(g.kind)!.shadow!} at={`${g.u},${g.v}`} arriving={g.arriving} /> : null))}
      </View>
      {tint ? (
        <View
          {...UNSEEN}
          style={[beyond ? placed(hillBox(level, theme)) : StyleSheet.absoluteFill, { backgroundColor: tint.color }, lightOn('multiply', tint.alpha)]}
          testID={`garden-light-${tint.part}`}
        />
      ) : null}
      {beyond ? <SkyEdge sky={seenIn(GARDEN_THEME_KINDS[theme].sky, light)} box={placed(hillBox(level, theme))} tall={SKY_EDGE * k} /> : null}
      {builds.filter((b) => b.place === 'mill').map(building)}
      {laid.map((p, i) => {
        const id = p.thing.id;
        const at = stands[i]!;
        const thing = (
          <Thing
            key={id ?? `${p.thing.u},${p.thing.v},${i}`}
            register={keep('thing', id)}
            picture={p.picture}
            box={at.thing.box}
            origin={at.thing.origin}
            chosen={id !== undefined && selected === id}
            springs={id !== undefined && grew?.has(id) === true}
            drinks={id !== undefined && rain?.has(id) === true ? drinkWait(p.thing.u, p.thing.v) : null}
            pressed={id !== undefined && pressed?.id === id ? pressed.hold[0] : null}
            nudge={refused !== null && refused.u === p.thing.u && refused.v === p.thing.v ? refused.n : 0}
            hidden={id !== undefined && away === id}
            sway={at.sway}
            windy={alive && !still && away !== id}
            light={tint}
          />
        );
        // The animals are drawn among the things, in front of those behind them and behind those in front.
        const before = guestsAt.get(i);
        return before ? [...before.map(animal), thing] : thing;
      })}
      {guestsAt.get(-1)?.map(animal)}
      <MailPigeon here={mail} placed={placed} light={tint} lively={alive} />
      {places.map((p) =>
        p.place === 'oven' ? (
          builds.filter((b) => b.place === 'oven').map(building)
        ) : p.place === 'mail' || p.place === 'cart' || !hasPicture(p.picture) ? null : p.place === 'fire' && (fire === 1 || fire === 2) ? (
          <VillageFire key="place-fire" source={pictureOf(p.picture)} box={placed(p.box)} stage={fire} />
        ) : (
          <Lit key={`place-${p.place}`} source={pictureOf(p.picture)} style={placed(p.box)} light={tint} testID={`garden-place-${p.place}`} />
        ),
      )}
      {cart ? <VillageCart cart={cart} placed={placed} light={tint} onWay={setCartMoves} /> : null}
      {critters ? (
        <GardenCritters
          spots={perches}
          still={still}
          view={view}
          k={k}
          light={tint}
          quiet={quiet || away !== null || onSquare !== undefined || onPaint !== undefined || shower || !critterHour(light?.part)}
        />
      ) : null}
      <Lit source={pictureOf(cloudsPicture(theme))} style={placed(cloudsBox(theme))} light={tint} />
      {Array.from({ length: beyond ? cloudRows(k, beyond.below) : 0 }, (_, i) => (
        <Lit key={`clouds-${i}`} source={pictureOf(cloudsPicture(theme))} style={[placed(lower(cloudsBox(theme), CLOUD_ROW * (i + 1))), i % 2 === 0 ? styles.mirrored : null]} light={tint} />
      ))}
      {light && light.glow > 0 && lit ? (
        // No larger than the lamps' light reaches, since a drawing is kept as large as its box.
        <Svg {...UNSEEN} style={[placed(lit), lightOn('screen', light.glow)]} viewBox={`${lit.left} ${lit.top} ${lit.width} ${lit.height}`} testID="garden-lamps">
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
      {(GARDEN_THEME_KINDS[theme].drift || shower) && !still ? (
        <View {...UNSEEN} style={{ position: 'absolute', left: 0, top: -above, width, height: air }}>
          {GARDEN_THEME_KINDS[theme].drift ? <GardenDrift kind={GARDEN_THEME_KINDS[theme].drift!} width={width} height={air} /> : null}
          {shower ? <Shower width={width} height={air} /> : null}
        </View>
      ) : null}
      {/* Every sign over everything painted, so a crop behind a tree still shows it can be picked; keyed by its square, it pops up afresh where its thing is set down. */}
      <Animated.View {...UNSEEN} style={[StyleSheet.absoluteFill, { transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -BOB] }) }] }]}>
        {laid.map((p) => {
          const id = p.thing.id;
          const sign = id && away !== id && !choosing ? signOf(p.thing, thirsty) : null;
          if (!sign) return null;
          const at = placed(p.box);
          return <ThingSign key={`sign-${id}-${p.thing.u},${p.thing.v}`} sign={sign} x={at.left + at.width / 2} top={at.top - SIGN * SIGN_UP} />;
        })}
      </Animated.View>
      {placing && inHut !== null
        ? places.map((p) => {
            if (p.place !== 'hut') return null;
            const at = placed(p.box);
            return <HutSign key="hut-sign" count={inHut} x={at.left + at.width / 2} top={at.top - SIGN * HUT_SIGN_UP} />;
          })
        : null}
      {pointed ? (
        <PointerMarker
          key={`marker-${aim}`}
          id={aim!}
          x={(pointed.box.left + pointed.box.width / 2 - view.left) * k}
          tip={(pointed.box.top - view.top) * k - (!choosing && signOf(pointed.thing, thirsty) ? SIGN * SIGN_UP : 0) - MARKER_GAP}
        />
      ) : null}
      {ghost ? (
        <Carried
          key={ghost.id}
          grip={ghost}
          lifted={carry !== null}
          flight={flight}
          view={view}
          k={k}
          box={placed(ghost.p.box)}
          ground={ghost.p.ground ? placed(ghost.p.ground.box) : null}
          light={tint}
          testID={held ? 'garden-carried' : undefined}
        />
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
      {picking && onVisitor
        ? guests.map((g) => (
            <Pressable
              key={`a11y-${g.kind}`}
              reach="none"
              accessibilityRole="button"
              accessibilityLabel={visitorLabel?.(g.kind)}
              accessibilityActions={ACTIVATE}
              onAccessibilityAction={() => onVisitor(g.kind)}
              onPress={() => onVisitor(g.kind)}
              style={placed(g.box)}
              testID={g.waits ? 'garden-awaited' : `garden-visitor-${g.kind}`}
            />
          ))
        : null}
      {placing && !away
        ? [...behind, ...places].map((p) => (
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
            const full = taken(u, v, mover);
            const choose = (): void => (full ? refuse(mover, u, v) : onSquare(u, v));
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
        <GardenTouch ground={ground} flight={flight} lifts={picking && onDrop !== undefined} draws={onPaint !== undefined} onDid={heard} />
      ) : null}
      {/* Over the layer a finger meets, so the bubble answers it itself; put away while a square is chosen or something is carried. */}
      {onAsk ? <AskBubble ask={placing && !away ? ask : null} animals={visitors} level={level} width={width} label={askLabel} onPress={onAsk} /> : null}
      {awaited && onVisitor && greets && !away ? <WishBubble waiting={awaited} level={level} width={width} onPress={() => onVisitor(awaited.kind)} /> : null}
      {pointedPlace ? (
        <PointerMarker
          key={`marker-${pointedPlace.place}`}
          id={pointedPlace.place}
          x={(pointedPlace.box.left + pointedPlace.box.width / 2 - view.left) * k}
          tip={(pointedPlace.box.top - view.top) * k - MARKER_GAP}
        />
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
function signAt({ stood, signed, k }: Ground, x: number, y: number): string | null {
  'worklet';
  const reach = SIGN_REACH / 2 / k;
  let near: { id: string; d: number } | null = null;
  for (let i = stood.length - 1; i >= 0; i--) {
    const { thing, box } = stood[i]!;
    if (!thing.id || !signed.includes(thing.id)) continue;
    // The sign's middle, a little above the top of its thing's picture.
    const middle = box.top - (SIGN * SIGN_UP - SIGN / 2) / k;
    const d = Math.hypot(x - (box.left + box.width / 2), y - middle);
    if (d <= SIGN / 2 / k) return thing.id;
    if (d <= reach && (!near || d < near.d)) near = { id: thing.id, d };
  }
  return near?.id ?? null;
}

/** Whether a point of the scene is on the pin over the next step's thing, as `PointerMarker` draws it, within a fingertip's reach. */
function onPin({ stood, signed, pinned, k }: Ground, x: number, y: number): boolean {
  'worklet';
  const box = stood.find((p) => p.thing.id !== undefined && p.thing.id === pinned)?.box;
  if (!box || pinned === null) return false;
  const middle = box.top - ((signed.includes(pinned) ? SIGN * SIGN_UP : 0) + MARKER_GAP + MARKER / Math.SQRT2) / k;
  return Math.hypot(x - (box.left + box.width / 2), y - middle) <= SIGN_REACH / 2 / k;
}

/** Whether a point of the scene is on the pin over the place the next step is done at. */
function onPlacePin({ places, behind, pinnedPlace, k }: Ground, x: number, y: number): boolean {
  'worklet';
  if (pinnedPlace === null) return false;
  const box = (places.find((p) => p.place === pinnedPlace) ?? behind.find((p) => p.place === pinnedPlace))?.box;
  if (!box) return false;
  return Math.hypot(x - (box.left + box.width / 2), y - box.top + (MARKER_GAP + MARKER / Math.SQRT2) / k) <= SIGN_REACH / 2 / k;
}

/** How far round the pigeon a finger still means it, in units of the scene: it is small, and nothing else stands so near. */
const MAIL_ROOM = 12;

/** The place under a point, the front-most first: where it is painted, for one still being built and for the cart anywhere they stand, and for the pigeon close by it too. */
function meadowUnder(spots: Ground['places'], x: number, y: number): MeadowPlace | null {
  'worklet';
  for (let i = spots.length - 1; i >= 0; i--) {
    const { place, box, picture } = spots[i]!;
    const room = place === 'mail' ? MAIL_ROOM : 0;
    const whole = place === 'oven' || place === 'mill' || place === 'mail' || place === 'cart';
    if (whole ? x >= box.left - room && x < box.left + box.width + room && y >= box.top - room && y < box.top + box.height + room : paintedUnder({ box, picture }, x, y)) return place;
  }
  return null;
}

/**
 * What a finger at a point of the scene picks: a thing's sign or the pin over the next step, which are drawn over
 * everything; else a place below the garden where it is painted, in front of the garden; else an animal where one is
 * painted in front, else the thing there, else an animal within a fingertip's reach, as they are small, else the mill behind them.
 */
function pickAt(g: Ground, x: number, y: number): { id: string } | { place: MeadowPlace } | { guest: GardenVisitorKey } | null {
  'worklet';
  if (g.picking) {
    const sign = signAt(g, x, y);
    if (sign) return { id: sign };
    if (g.pinned !== null && onPin(g, x, y)) return { id: g.pinned };
  }
  if (g.placing && g.pinnedPlace !== null && onPlacePin(g, x, y)) return { place: g.pinnedPlace };
  const place = meadowUnder(g.places, x, y);
  if (place) return g.placing ? { place } : null;
  const hit = thingAt(g.stood, x, y);
  for (let i = g.guests.length - 1; i >= 0; i--) {
    const guest = g.guests[i]!;
    if (paintedUnder(guest, x, y) && (!hit || hit.u + hit.v <= guest.u + guest.v)) return { guest: guest.kind };
  }
  if (hit?.id) return { id: hit.id };
  for (let i = g.guests.length - 1; i >= 0; i--) {
    const { box, kind } = g.guests[i]!;
    if (Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2)) <= SIGN_REACH / 2 / g.k) return { guest: kind };
  }
  const far = g.placing ? meadowUnder(g.behind, x, y) : null;
  return far ? { place: far } : null;
}

/** Whether something other than `id` stands on a square. */
function standsThere(stood: Ground['stood'], u: number, v: number, id: string | undefined): boolean {
  'worklet';
  return stood.some(({ thing }) => thing.u === u && thing.v === v && thing.id !== id);
}

/** Down to where it will stand, at the speed it was let go of, over once the eye sees it there. */
function comeDown(to: number, speed: number, done: (finished?: boolean) => void): number {
  'worklet';
  return withSpring(to, { ...spring.chrome, velocity: speed, energyThreshold: AT_REST }, done);
}

/** What a finger did on the garden, at points of the scene and on its squares. */
type Did =
  | { did: 'tap'; x: number; y: number }
  /** on a thing it can lift, which it then lifts, or lets go of */
  | { did: 'press' | 'lift'; id: string; x: number; y: number }
  | { did: 'release' }
  /** a lifted thing over another free square; let go on a square, or on none; standing again */
  | { did: 'over' }
  | { did: 'drop'; id: string; on: 'free' | 'taken' | 'closed' | 'none'; u: number; v: number }
  | { did: 'land'; id: string; x: number; y: number }
  /** a path begun or ended, a square it passes over, and one begun on land not yet open */
  | { did: 'draw'; on: boolean }
  | { did: 'lay'; u: number; v: number }
  | { did: 'closed' };

/**
 * The finger on the garden: a tap; a thing held still until it lifts, then carried; or, with `draws`, a path drawn over
 * the squares. All of it is followed on the phone's own thread, which works out what is under the finger and moves the
 * `flight`, so the thing stays under the finger while the app is busy. The app hears only of what happened (`onDid`).
 * Until something is lifted or drawn the page may still take the finger to scroll.
 */
function GardenTouch({ ground, flight, lifts, draws, onDid }: { ground: Ground; flight: Flight; lifts: boolean; draws: boolean; onDid: (e: Did) => void }): React.JSX.Element {
  const tell = useSteady(onDid);
  const live = useSharedValue(ground);
  useLayoutEffect(() => live.set(ground), [live, ground]);
  /** Where the finger came down, in points of the layer. */
  const start = useSharedValue({ x: 0, y: 0 });
  /** What the finger may lift, from the touch until it lets go, and whether it has. */
  const grip = useSharedValue<{ id: string; u: number; v: number; x: number; y: number } | null>(null);
  const lifted = useSharedValue(false);
  /** Where a drag is measured from: a carried thing's ground in scene units, or a drawing finger in points. */
  const from = useSharedValue({ x: 0, y: 0 });
  const movedAt = useSharedValue(0);
  /** How many of a landing's moves are still under way. */
  const falling = useSharedValue(0);
  /** While a path is drawn: whether it is, the square last changed, and whether closed land has been told of. */
  const drawing = useSharedValue(false);
  const last = useSharedValue(-1);
  const told = useSharedValue(false);

  const touch = useMemo(() => {
    /** The point of the scene under a point of the layer. */
    const sceneAt = (x: number, y: number): { x: number; y: number } => {
      'worklet';
      const { view, k } = live.get();
      return { x: view.left + x / k, y: view.top + y / k };
    };

    const tap = Gesture.Tap()
      .maxDuration(TAP_MS)
      .maxDistance(SLOP)
      .onBegin((e) => start.set({ x: e.x, y: e.y }))
      .onEnd((_e, done) => {
        if (done) scheduleOnRN(tell, { did: 'tap', ...sceneAt(start.get().x, start.get().y) });
      });

    const carry = Gesture.Pan()
      .enabled(lifts)
      .activateAfterLongPress(HOLD_MS)
      .onTouchesDown((e, state) => {
        // A thing already lifted stays with its finger; before that, a second one is a pinch and no pick-up.
        if (lifted.get()) return;
        const finger = e.changedTouches[0];
        if (e.numberOfTouches === 1 && finger) {
          const g = live.get();
          const at = sceneAt(finger.x, finger.y);
          const picked = pickAt(g, at.x, at.y);
          const thing = picked !== null && 'id' in picked ? g.stood.find((p) => p.thing.id === picked.id)?.thing : undefined;
          if (thing?.id) {
            grip.set({ id: thing.id, u: thing.u, v: thing.v, ...at });
            scheduleOnRN(tell, { did: 'press', id: thing.id, ...at });
            return;
          }
        }
        state.fail();
      })
      .onStart((e) => {
        const g = grip.get();
        if (!g) return;
        const { k } = live.get();
        // Still coming down from the last time, it is caught where it is.
        const caught = falling.get() > 0 && flight.id.get() === g.id;
        for (const value of [flight.x, flight.y, flight.up, flight.tilt]) cancelAnimation(value);
        falling.set(0);
        if (!caught) {
          const [x, y] = squareMiddle(g.u, g.v);
          flight.id.set(g.id);
          flight.x.set(x);
          flight.y.set(y);
          flight.up.set(0);
          flight.tilt.set(0);
        }
        from.set({ x: flight.x.get() - e.translationX / k, y: flight.y.get() - e.translationY / k });
        flight.over.set(g.u * GARDEN_SIDE + g.v);
        flight.blocked.set(false);
        flight.up.set(withSpring(1, LIFT_SPRING));
        lifted.set(true);
        scheduleOnRN(tell, { did: 'lift', id: g.id, x: g.x, y: g.y });
      })
      .onUpdate((e) => {
        const g = grip.get();
        if (!g || !lifted.get()) return;
        const { k, level, stood, reduce } = live.get();
        const x = from.get().x + e.translationX / k;
        const y = from.get().y + e.translationY / k;
        flight.x.set(x);
        flight.y.set(y);
        movedAt.set(Date.now());
        if (!reduce) {
          const aim = Math.max(-TILT_MOST, Math.min(TILT_MOST, e.velocityX * TILT_PER_SPEED));
          flight.tilt.set(withSequence(withTiming(aim, { duration: TILT_MS, easing: Ease.linear }), settle(0, 0, 'arrive')));
        }
        const square = dropSquare(x, y, level);
        const over = square ? square[0] * GARDEN_SIDE + square[1] : -1;
        if (over === flight.over.get()) return;
        const blocked = square !== null && standsThere(stood, square[0], square[1], g.id);
        flight.over.set(over);
        flight.blocked.set(blocked);
        if (square && !blocked) scheduleOnRN(tell, { did: 'over' });
      })
      .onEnd((e, done) => {
        const g = grip.get();
        if (!g || !lifted.get()) return;
        const { k, level, stood } = live.get();
        const x = flight.x.get();
        const y = flight.y.get();
        const open = done ? dropSquare(x, y, level) : null;
        const square = open ?? (done ? squareAt(x, y) : null) ?? [g.u, g.v];
        const elsewhere = square[0] !== g.u || square[1] !== g.v;
        const on = !elsewhere ? 'none' : !open ? 'closed' : standsThere(stood, square[0], square[1], g.id) ? 'taken' : 'free';
        const [toX, toY] = on === 'free' ? squareMiddle(square[0], square[1]) : squareMiddle(g.u, g.v);
        lifted.set(false);
        flight.over.set(-1);
        flight.blocked.set(false);
        scheduleOnRN(tell, { did: 'drop', id: g.id, on, u: square[0], v: square[1] });
        const id = g.id;
        const landed = (finished?: boolean): void => {
          'worklet';
          if (!finished) return;
          falling.set(falling.get() - 1);
          if (falling.get() === 0) scheduleOnRN(tell, { did: 'land', id, x: toX, y: toY });
        };
        falling.set(3);
        flight.x.set(comeDown(toX, letGo(e.velocityX, movedAt.get()) / k, landed));
        flight.y.set(comeDown(toY, letGo(e.velocityY, movedAt.get()) / k, landed));
        flight.up.set(glide(0, GLIDE_MS, landed));
        flight.tilt.set(settle(0, 0, 'chrome'));
      })
      .onFinalize(() => {
        if (!grip.get()) return;
        grip.set(null);
        scheduleOnRN(tell, { did: 'release' });
      });

    /** Lays the square under a point of the layer, when it is open and not the one just laid. */
    const lay = (px: number, py: number): void => {
      'worklet';
      const { x, y } = sceneAt(px, py);
      const square = dropSquare(x, y, live.get().level);
      if (!square) {
        // Only a path begun on closed land says why nothing changed; one wandering off the open land stays quiet.
        if (last.get() >= 0 || told.get() || !squareAt(x, y)) return;
        told.set(true);
        scheduleOnRN(tell, { did: 'closed' });
        return;
      }
      const at = square[0] * GARDEN_SIDE + square[1];
      if (at === last.get()) return;
      last.set(at);
      scheduleOnRN(tell, { did: 'lay', u: square[0], v: square[1] });
    };
    const draw = Gesture.Pan()
      .enabled(draws)
      .minDistance(SLOP)
      .onTouchesDown((e, state) => {
        if (e.numberOfTouches > 1 && !drawing.get()) state.fail();
      })
      .onStart((e) => {
        drawing.set(true);
        last.set(-1);
        told.set(false);
        from.set({ x: e.x - e.translationX, y: e.y - e.translationY });
        scheduleOnRN(tell, { did: 'draw', on: true });
        // The square it came down on is laid first, then each it passes over.
        lay(start.get().x, start.get().y);
      })
      .onUpdate((e) => lay(from.get().x + e.translationX, from.get().y + e.translationY))
      .onEnd(() => {
        drawing.set(false);
        scheduleOnRN(tell, { did: 'draw', on: false });
      });
    return Gesture.Race(tap, carry, draw);
  }, [tell, live, start, grip, lifted, from, movedAt, falling, drawing, last, told, flight, lifts, draws]);

  return (
    <GestureDetector gesture={touch}>
      <View accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} testID="garden-touch" />
    </GestureDetector>
  );
}

/**
 * The carried thing with the ground it stands on, drawn over everything as it stood and moved from there as one picture:
 * under the finger, risen and swinging from the point held. A sign by it says when it cannot be set down where it is.
 */
function Carried({
  grip: { id, p, hold },
  lifted,
  flight,
  view,
  k,
  box,
  ground,
  light,
  testID,
}: {
  grip: Grip;
  /** the app knows it is up; before that it shows itself as it leaves the ground */
  lifted: boolean;
  flight: Flight;
  view: GardenBox;
  k: number;
  box: Placed;
  ground: Placed | null;
  light: GardenLight | null;
  testID?: string;
}): React.JSX.Element {
  const [homeX, homeY] = squareMiddle(p.thing.u, p.thing.v);
  const rise = LIFT_RISE * box.height;
  const ride = useAnimatedStyle(() => {
    const up = flight.up.get();
    return {
      opacity: flight.id.get() === id && (lifted || up > 0) ? 1 : 0,
      transform: [
        { translateX: (flight.x.get() - homeX) * k },
        { translateY: (flight.y.get() - homeY) * k - up * rise },
        { rotate: `${flight.tilt.get()}deg` },
        { scale: 1 + (LIFT_SCALE - 1) * up },
      ],
    };
  });
  // The thing grows as it comes nearer; its ground keeps its size, filling a square.
  const near = useAnimatedStyle(() => ({ transform: [{ scale: depthScale(flight.y.get()) / depthScale(homeY) }] }));
  const no = useAnimatedStyle(() => ({
    opacity: flight.blocked.get() ? 1 : 0,
    transform: [{ translateX: (flight.x.get() - homeX) * k }, { translateY: (flight.y.get() - homeY) * k }],
  }));
  const bed = ground ? { ...ground, left: ground.left - box.left, top: ground.top - box.top } : null;
  return (
    <>
      <Moving.View {...UNSEEN} style={[box, { transformOrigin: shareOrigin(hold[0], hold[1]) }, ride]} testID={testID}>
        {bed ? <Lit source={pictureOf(p.ground!.picture)} style={bed} light={light} /> : null}
        <Moving.View style={[StyleSheet.absoluteFill, { transformOrigin: footOf(p, box, view, k) }, near]}>
          <Lit source={pictureOf(p.picture)} style={[StyleSheet.absoluteFill, styles.fill]} light={light} />
        </Moving.View>
      </Moving.View>
      <Moving.View {...UNSEEN} style={[styles.noSign, { left: box.left + box.width * 0.98 - NO_SIGN, top: box.top + box.height * 0.02 }, no]} testID="garden-blocked">
        <Icon name="block" size={15} color="#ffffff" />
      </Moving.View>
    </>
  );
}

/** The carried thing's shadow, staying on the grass under it, smaller and paler while it is up. */
function CarriedShadow({
  grip: { id, p },
  lifted,
  flight,
  source,
  box,
  view,
  k,
}: {
  grip: Grip;
  lifted: boolean;
  flight: Flight;
  source: ImageSourcePropType;
  box: Placed;
  view: GardenBox;
  k: number;
}): React.JSX.Element {
  const [homeX, homeY] = squareMiddle(p.thing.u, p.thing.v);
  // How far its middle is from the thing's foot, which grows with it as it comes nearer.
  const offX = box.left + box.width / 2 - (homeX - view.left) * k;
  const offY = box.top + box.height / 2 - (footY(p.thing) - view.top) * k;
  const ride = useAnimatedStyle(() => {
    const up = flight.up.get();
    const r = depthScale(flight.y.get()) / depthScale(homeY);
    return {
      opacity: flight.id.get() === id && (lifted || up > 0) ? 1 + (LIFT_SHADOW.opacity - 1) * up : 0,
      transform: [
        { translateX: (flight.x.get() - homeX) * k + (r - 1) * offX },
        { translateY: (flight.y.get() - homeY) * k + (r - 1) * offY },
        { scale: r * (1 + (LIFT_SHADOW.scale - 1) * up) },
      ],
    };
  });
  return <Moving.Image source={source} style={[box, ride]} />;
}

/** The far corner's square, with room round it for its lines: what is drawn over it is moved to the square a finger is over. */
const EDGE = 3;
const [CORNER_TOP, CORNER_RIGHT, CORNER_BOTTOM, CORNER_LEFT] = squareCorners(0, 0) as [[number, number], [number, number], [number, number], [number, number]];
const CORNER_BOX: GardenBox = {
  left: CORNER_LEFT[0] - EDGE,
  top: CORNER_TOP[1] - EDGE,
  width: CORNER_RIGHT[0] - CORNER_LEFT[0] + 2 * EDGE,
  height: CORNER_BOTTOM[1] - CORNER_TOP[1] + 2 * EDGE,
};
const CORNER_MIDDLE = squareMiddle(0, 0);

/** Marks the square a carried thing is over, `when` something else stands there or when it is free: drawn once, and moved there. */
function SquareUnder({ flight, view, k, when, children }: { flight: Flight; view: GardenBox; k: number; when: boolean; children: ReactNode }): React.JSX.Element {
  const there = useAnimatedStyle(() => {
    const over = flight.over.get();
    const [x, y] = squareMiddle(Math.floor(over / GARDEN_SIDE), over % GARDEN_SIDE);
    return {
      opacity: over >= 0 && flight.blocked.get() === when ? 1 : 0,
      transform: [{ translateX: (x - CORNER_MIDDLE[0]) * k }, { translateY: (y - CORNER_MIDDLE[1]) * k }],
    };
  });
  const { left, top, width, height } = CORNER_BOX;
  return (
    <Moving.View
      {...UNSEEN}
      style={[{ position: 'absolute', left: (left - view.left) * k, top: (top - view.top) * k, width: width * k, height: height * k }, there]}
      testID={when ? 'garden-square-taken' : 'garden-square-free'}
    >
      <Svg style={StyleSheet.absoluteFill} viewBox={`${left} ${top} ${width} ${height}`}>
        {children}
      </Svg>
    </Moving.View>
  );
}

/** A thing's sign, its middle at `x` and its top at `top` in the view, popping up when it comes. All of them bob as one. */
const ThingSign = memo(function ThingSign({ sign, x, top }: { sign: Sign; x: number; top: number }): React.JSX.Element {
  const reduce = useReducedMotion();
  const pop = useAnimated(reduce ? 1 : 0);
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
          transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        },
      ]}
      testID="garden-ready-sign"
    >
      <Icon name={sign} size={SIGN_ICON} color={SIGN_INK} />
    </Animated.View>
  );
});

/** What waits in the hut, over its roof: a parcel and how many, on the same white as the signs over the garden. */
function HutSign({ count, x, top }: { count: string; x: number; top: number }): React.JSX.Element {
  return (
    <View {...UNSEEN} style={[styles.hutSign, { left: x - HUT_SIGN / 2, top }]} testID="garden-hut-sign">
      <Icon name="package" size={SIGN_ICON} color={SIGN_INK} />
      <Text style={[styles.hutCount, { color: SIGN_INK }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
        {count}
      </Text>
    </View>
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
  const pulse = useAnimated(0);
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
  const bounce = useAnimated(0);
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

/** A square's outline, for drawing it. */
const cornersOf = (u: number, v: number): string =>
  squareCorners(u, v)
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

/**
 * A square that says no: a red wash edged by a cream line under a deep red one, so the edge shows on the light grass
 * and the dark alike, and the red is never all there is to see. Drawn inside a scene's own view box.
 */
function RedSquare({ u, v, k }: { u: number; v: number; k: number }): React.JSX.Element {
  const points = cornersOf(u, v);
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
  const seen = useAnimated(0);
  const pop = useAnimated(reduce ? 1 : 0.9);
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

/** An animal laid out like a thing on the grass: its picture and shadow over the middle of its square. `waits` is the one still to come. */
interface PlacedGuest extends SceneVisitor {
  waits?: boolean;
  picture: GardenPictureName;
  box: GardenBox;
  shadow: { picture: GardenPictureName; box: GardenBox } | null;
}
const NOBODY: readonly SceneVisitor[] = [];

function guestOf(visitor: SceneVisitor & { waits?: boolean }): PlacedGuest {
  const picture = visitorPictureOf(visitor.kind);
  const shade = `${picture}.shadow`;
  return { ...visitor, picture, box: visitorBox(visitor), shadow: hasPicture(shade) ? { picture: shade, box: visitorBox(visitor, shade) } : null };
}

/**
 * An animal, or its shadow: faded in the first time it comes and wherever it is found again on another square. It makes
 * its own small move when it is touched, and now and then by itself while `lively`.
 */
const Guest = memo(function Guest({
  source,
  box,
  at,
  arriving = false,
  move = null,
  touched = 0,
  lively = false,
  light = null,
  testID,
}: {
  source: ImageSourcePropType;
  box: Placed;
  /** the square it stands on */
  at: string;
  arriving?: boolean;
  move?: AnimalMove | null;
  touched?: number;
  lively?: boolean;
  light?: GardenLight | null;
  testID?: string;
}): React.JSX.Element {
  const seen = useAnimated(arriving ? 0 : 1);
  const go = useAnimated(0);
  const stood = useRef(arriving ? '' : at);
  useLayoutEffect(() => {
    if (stood.current === at) return;
    stood.current = at;
    seen.setValue(0);
    Animated.timing(seen, { toValue: 1, duration: VISIT_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [at, seen]);
  const ms = move?.ms ?? 0;
  useEffect(() => {
    if (touched === 0 || ms === 0) return;
    go.setValue(0);
    Animated.timing(go, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }).start();
  }, [touched, ms, go]);
  useEffect(() => {
    if (!lively || ms === 0) return;
    let turn = 0;
    let timer: ReturnType<typeof setTimeout>;
    // Each waits its own while, so that no two move together.
    const next = (): void => {
      timer = setTimeout(() => {
        turn += 1;
        go.setValue(0);
        Animated.timing(go, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }).start();
        next();
      }, ALONE_MS.least + ((ms * 13 + turn * 3700) % ALONE_MS.over));
    };
    next();
    return () => clearTimeout(timer);
  }, [lively, ms, go]);
  const shape = [box, move ? { transformOrigin: [box.width / 2, box.height, 0], transform: moveOf(move, go, box.height) } : null];
  const guest = <Animated.Image {...UNSEEN} source={source} style={[...shape, { opacity: seen }]} testID={testID} />;
  if (!light) return guest;
  const laid = lightOn('multiply', light.alpha);
  return (
    <>
      {guest}
      <Animated.Image {...UNSEEN} source={source} style={[...shape, laid, { opacity: seen.interpolate({ inputRange: [0, 1], outputRange: [0, laid.opacity] }) }]} tintColor={light.color} />
    </>
  );
});

/** How long the Newroz fire takes to breathe once while it blazes, and once it only glows. */
const FIRE_MS = { 1: 850, 2: 1600 } as const;

/**
 * The Newroz fire, breathing from its foot while it burns, slower once it only glows; still under Reduce Motion and
 * while the screen is out of sight.
 */
function VillageFire({ source, box, stage }: { source: ImageSourcePropType; box: Placed; stage: 1 | 2 }): React.JSX.Element {
  const alive = useMotionAlive();
  const still = useGardenStill();
  const breath = useAnimated(0);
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

/** The page's plain sky running out softly over the top of the painted one, whose brush strokes would else begin in a line. */
function SkyEdge({ sky, box, tall }: { sky: string; box: Placed; tall: number }): React.JSX.Element {
  return <LinearGradient {...UNSEEN} colors={[sky, `${sky}00`]} style={{ position: 'absolute', left: box.left, top: box.top - 1, width: box.width, height: tall }} />;
}

/** The rows of clouds that carry the sea on for `below` points under the view, and a box moved down by `by`. */
const cloudRows = (k: number, below: number): number => Math.min(CLOUD_ROWS_MOST, Math.max(0, Math.ceil(below / (CLOUD_ROW * k))));
const lower = (box: GardenBox, by: number): GardenBox => ({ ...box, top: box.top + by });

/** A tile on the ground, fading in when laid or tried out. */
const Tile = memo(function Tile({ source, box }: { source: ImageSourcePropType; box: Placed }): React.JSX.Element {
  const seen = useAnimated(0);
  useEffect(() => {
    Animated.timing(seen, { toValue: 1, duration: TILE_MS, useNativeDriver: true }).start();
  }, [seen]);
  return <Animated.Image {...UNSEEN} source={source} style={[box, { opacity: seen }]} testID="garden-tile" />;
});

/** Rain over the whole garden: thin streaks falling one after another for about two seconds, then gone. */
function Shower({ width, height }: { width: number; height: number }): React.JSX.Element {
  const [drops] = useState(() =>
    Array.from({ length: SHOWER_DROPS }, (_, i) => ({
      t: new Animated.Value(0),
      // Spread over the width and the two seconds by fixed steps, so the shower looks scattered without chance in it.
      x: ((i * 37) % 97) / 97,
      delay: (i * 223) % (SHOWER_MS - SHOWER_FALL_MS),
      long: 10 + (i % 3) * 5,
    })),
  );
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

/** The line a thing's foot stands on: a little up on a ground, a little down into the grass, as shared `standingAt` lays it. */
const footY = ({ u, v, kind }: SceneThing): number => squareMiddle(u, v)[1] + (groundOf(kind) ? -0.5 : 1.5);

/**
 * Where a laid thing stands in a box of it, as a transform origin, so it grows and swings about its foot; or, for its
 * ground, about the middle of its square.
 */
function footOf(p: { thing: SceneThing }, box: Placed, view: GardenBox, k: number, middle = false): Origin {
  const [x, y] = squareMiddle(p.thing.u, p.thing.v);
  const foot = middle ? y : footY(p.thing);
  const left = box.width === 0 ? 0.5 : ((x - view.left) * k - box.left) / box.width;
  const top = box.height === 0 ? 0.92 : ((foot - view.top) * k - box.top) / box.height;
  return shareOrigin(left, top);
}

interface Glide {
  tx: Animated.Value;
  ty: Animated.Value;
  r: Animated.Value;
  /** faded in when new or set down, and out while carried */
  seen: Animated.Value;
  shown: Animated.Value;
  opacity: Animated.AnimatedMultiplication<number>;
}

/** Where something stands in the view, and the point of it that is on the ground. */
interface Stand {
  box: Placed;
  origin: Origin;
}

/** The parts of the garden that can be moved, by name, and what puts each on the list: one function a part for as long as the garden is drawn. */
function useMovers(): [RefObject<Map<string, Mover>>, (part: string, id: string | undefined) => (m: Mover | null) => void] {
  const movers = useRef(new Map<string, Mover>());
  const [keep] = useState(() => {
    const known = new Map<string, (m: Mover | null) => void>();
    return (part: string, id: string | undefined) => {
      const name = `${part}:${id}`;
      const same = known.get(name);
      if (same) return same;
      const put = (m: Mover | null): void => {
        if (!id) return;
        if (m) movers.current.set(name, m);
        else movers.current.delete(name);
      };
      known.set(name, put);
      return put;
    };
  });
  return [movers, keep];
}

/** The values a piece glides with, back to where it was and forward to rest, and shows by while it is not carried. */
function useGlide(hidden: boolean): Glide {
  const [glide] = useState((): Glide => {
    const seen = new Animated.Value(1);
    const shown = new Animated.Value(1);
    return { tx: new Animated.Value(0), ty: new Animated.Value(0), r: new Animated.Value(1), seen, shown, opacity: Animated.multiply(seen, shown) };
  });
  useLayoutEffect(() => glide.shown.setValue(hidden ? 0 : 1), [glide, hidden]);
  return glide;
}

/** Plays a glide on its values: set back to where the piece was, then out to rest. */
function glideBack(g: Glide, m: Parameters<Mover['glide']>[0], done?: () => void): void {
  g.tx.setValue(m.dx);
  g.ty.setValue(m.dy);
  g.r.setValue(m.r);
  const to = (value: Animated.Value, toValue: number) => Animated.timing(value, { toValue, duration: GLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
  Animated.parallel([to(g.tx, 0), to(g.ty, 0), to(g.r, 1)]).start(({ finished }) => finished && done?.());
}

/** A shadow or a ground: laid on the grass, gliding with its thing, faded in when the thing is new. */
const Glider = memo(function Glider({ register, source, box, hidden, origin }: { register: (m: Mover | null) => void; source: ImageSourcePropType; box: Placed; hidden: boolean; origin: Origin }): React.JSX.Element {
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
          transformOrigin: origin,
          transform: [{ translateX: g.tx }, { translateY: g.ty }, { scale: g.r }],
        },
      ]}
    />
  );
});

/**
 * One thing standing: springing up once when it has just grown, pressed into the ground while a finger holds it,
 * gliding to a new place and landing softly, dropping in when new, drinking when watered; with a soft light rim when
 * chosen. Its sign, when it has one, is drawn over the whole scene (`ThingSign`).
 */
const Thing = memo(function Thing({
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
  windy,
  light,
}: {
  register: (m: Mover | null) => void;
  picture: GardenPictureName;
  box: Placed;
  origin: Origin;
  chosen: boolean;
  springs: boolean;
  /** how long after the others its water reaches it, in milliseconds, or null while it is not watered */
  drinks: number | null;
  /** where across it a finger holds it, 0 at its left edge and 1 at its right, or null while none does */
  pressed: number | null;
  /** counts up each time something is refused its square, when it gives a small hop */
  nudge: number;
  hidden: boolean;
  /** how it leans, or none where it stands firm */
  sway: GardenSway | null;
  /** the wind moves it now */
  windy: boolean;
  /** the hour's light, laid over the picture */
  light: GardenLight | null;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const g = useGlide(hidden);
  const grow = useAnimated(1);
  const wide = useAnimated(1);
  const tall = useAnimated(1);
  const hop = useAnimated(0);
  const wind = useAnimated(0);
  const bend = useAnimated(0);
  const plant = sway !== null;
  const lean = windy ? (sway?.lean ?? 0) : 0;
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
  const leans = [
    ...(lean === 0 ? [] : [{ skewX: wind.interpolate({ inputRange: [-1, 1], outputRange: [`${-lean}deg`, `${lean}deg`] }) }]),
    ...(plant && !reduce ? [{ skewX: bend.interpolate({ inputRange: [-1, 1], outputRange: [`${-BEND}deg`, `${BEND}deg`] }) }] : []),
  ];
  const foot = sway ? { transformOrigin: shareOrigin(sway.origin[0], sway.origin[1]) } : null;
  const shape = { transform: [{ translateY: hop }, { scaleX: wide }, { scaleY: tall }, { scale: grow }, ...leans] };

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
    const land = (): void => squash(1.07, 0.9);
    register({
      glide: (m) => glideBack(g, m, m.settle ? land : undefined),
      land,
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
  const held = pressed !== null;
  useEffect(() => {
    if (reduce) return;
    if (held) {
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
  }, [held, reduce, wide, tall]);

  // A plant bends away from the finger as it lands, and swings back past upright when it is let go.
  const away = pressed === null ? 0 : pressed < 0.5 ? -1 : 1;
  useEffect(() => {
    if (!plant || reduce) return;
    if (away !== 0) Animated.timing(bend, { toValue: away, duration: BEND_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    else Animated.spring(bend, { toValue: 0, speed: 9, bounciness: 16, useNativeDriver: true }).start();
  }, [away, plant, reduce, bend]);

  useEffect(() => {
    if (drinks !== null && !reduce && !springs) squash(0.97, 1.05, drinks + DRINK_MS);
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
          transformOrigin: origin,
          transform: [{ translateX: g.tx }, { translateY: g.ty }, { scale: g.r }],
        },
      ]}
    >
      {/* The picture's own outline in a pale light, a little larger behind it, rims it without a box. */}
      {chosen ? (
        <Animated.Image
          source={pictureOf(picture)}
          style={[StyleSheet.absoluteFill, styles.rim, foot, { transform: [{ scale: 1.05 }, ...leans] }]}
          tintColor="#fffbe8"
        />
      ) : null}
      {/* The light lies on the picture and sways with it as one: each part that moves costs the phone work at every frame. */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.picture, foot, shape]}>
        <Lit source={pictureOf(picture)} style={styles.whole} light={light} />
      </Animated.View>
      {drinks !== null && !reduce ? <Rain width={box.width} height={box.height} wait={drinks} /> : null}
    </Animated.View>
  );
});

/** Three drops falling one after another onto a thing just watered, `wait` milliseconds from now. */
function Rain({ width, height, wait }: { width: number; height: number; wait: number }): React.JSX.Element {
  const [drops] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  useEffect(() => {
    Animated.parallel(drops.map((d, i) => Animated.timing(d, { toValue: 1, duration: 520, delay: wait + i * 110, easing: Easing.in(Easing.quad), useNativeDriver: true }))).start();
  }, [drops, wait]);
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
  const t = useAnimated(0);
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
  scene: { alignSelf: 'center' },
  cut: { overflow: 'hidden' },
  mirrored: { transform: [{ scaleX: -1 }] },
  // Sized to the box outright: a picture's own size would otherwise win over filling it, on phones and on the web alike.
  picture: { width: '100%', height: '100%', transformOrigin: '50% 92%' },
  // A picture keeps its file's own size unless it is given one, so the box alone does not fit it.
  whole: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  rim: { width: '100%', height: '100%', opacity: 0.9, transform: [{ scale: 1.05 }], transformOrigin: '50% 92%' },
  fill: { width: '100%', height: '100%' },
  noSign: {
    position: 'absolute',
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
  hutSign: {
    position: 'absolute',
    width: HUT_SIGN,
    height: SIGN,
    borderRadius: SIGN / 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: '#fffdf5',
  },
  hutCount: { fontSize: fitted(typography.sizes.text, HUT_COUNT_FIT), fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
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
