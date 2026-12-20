import { Fragment, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  GARDEN_SCENE_HEIGHT,
  GARDEN_SCENE_WIDTH,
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
  gardenPlacesLaid,
  hillBox,
  groundOf,
  hillPicture,
  isOpen,
  layOutGarden,
  litColor,
  pictureBox,
  placeAt,
  squareAt,
  squareCorners,
  squareMiddle,
  standingAt,
  standsOn,
  thingAt,
  visitorPictureOf,
  type GardenBox,
  type GardenGround,
  type GardenKey,
  type GardenLevel,
  type GardenLight,
  type GardenPictureName,
  type GardenMeadowSpot,
  type GardenSpot,
  type GardenThemeKey,
  type GardenTile,
  type GardenVisitorKey,
  type NewrozStage,
} from '@kurda/shared';
import { BlockIcon, GemIcon, GiftIcon, WaterIcon } from '../components/icons';
import { prefersReducedMotion } from '../lib/motion';
import { GardenCritters } from './GardenCritters';
import { GardenDrift } from './GardenDrift';
import { isPainted, pictureUrl } from './pictures';
import { useGardenStill } from './calm';

/** A thing the scene draws: where it stands and how it has grown, and its id when it can be tapped. */
export type SceneThing = GardenSpot & { id?: string; pays?: number };

// The pictures' addresses live beside the scene, for the parts of the garden drawn apart from it.
export { isPainted, pictureUrl } from './pictures';

/** A mouse carries a thing once it has dragged this far; a finger holds still this long, within `SLOP`, to lift one. */
const DRAG_PX = 5;
const HOLD_MS = 280;
const SLOP_PX = 8;
/** How a carried thing rides above the ground, as in garden.css `.garden-carried`: risen a twelfth, a little larger. */
const LIFT_RISE = 0.12;
const LIFT_SCALE = 1.08;
/** How far a carried thing swings with the speed it is carried at, and how far at most. */
const TILT_PER_SPEED = 18;
const TILT_MOST = 7;
/** How long a thing glides to its new place, and how it lands. */
const GLIDE_MS = 240;
const SETTLE_MS = 300;
const ARRIVE_MS = 520;
/** How long a refused thing takes to go home, quicker than a move so the no reads at once. */
const RETURN_MS = 200;
/** How long a square something else stands on shows red after a thing was refused there. */
const REFUSE_MS = 560;
const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/** A soft landing: pressed into the ground, springing back up, still. */
const SETTLE: Keyframe[] = [{ transform: 'none' }, { transform: 'scale(1.07, 0.9)', offset: 0.3 }, { transform: 'scale(0.97, 1.04)', offset: 0.65 }, { transform: 'none' }];

/** Something new set down: it drops in from a little above, lands pressed flat, and stands. */
const ARRIVE: Keyframe[] = [
  { transform: 'translateY(-36%) scale(0.92, 1.08)', opacity: 0 },
  { transform: 'translateY(-36%) scale(0.92, 1.08)', opacity: 1, offset: 0.12, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' },
  { transform: 'scale(1.1, 0.88)', offset: 0.56 },
  { transform: 'scale(0.97, 1.04)', offset: 0.78 },
  { transform: 'none' },
];

/** A box in scene units as a place on the scene, in hundredths of its width and height, so it scales with it. */
function placed(box: GardenBox): { left: string; top: string; width: string; height: string } {
  return {
    left: `${(box.left / GARDEN_SCENE_WIDTH) * 100}%`,
    top: `${(box.top / GARDEN_SCENE_HEIGHT) * 100}%`,
    width: `${(box.width / GARDEN_SCENE_WIDTH) * 100}%`,
    height: `${(box.height / GARDEN_SCENE_HEIGHT) * 100}%`,
  };
}

/** A carried thing's ground, under a point of the scene, as a place within the carried picture's box, to ride with it. */
function groundWithin(box: GardenBox, ground: GardenGround, x: number, y: number): { left: string; top: string; width: string; height: string } {
  const g = pictureBox(ground, x, y);
  return {
    left: `${((g.left - box.left) / box.width) * 100}%`,
    top: `${((g.top - box.top) / box.height) * 100}%`,
    width: `${(g.width / box.width) * 100}%`,
    height: `${(g.height / box.height) * 100}%`,
  };
}

/** The view of the scene as a move and a scale of the whole painting, so the view can glide when land opens. */
function framed(level: GardenLevel): React.CSSProperties {
  const view = gardenCamera(level);
  const zoom = GARDEN_SCENE_WIDTH / view.width;
  return { transform: `scale(${zoom}) translate(${(-view.left / GARDEN_SCENE_WIDTH) * 100}%, ${(-view.top / GARDEN_SCENE_HEIGHT) * 100}%)` };
}

/** Plays an animation where the browser has them, which a test page does not. */
function play(el: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions): void {
  if (el && typeof el.animate === 'function') el.animate(frames, options);
}

/** Where a thing stood when last drawn: the middle of its square, or where it was let go, still in the air. */
interface Spot {
  x: number;
  y: number;
  /** the swing it was let go with, while it was carried */
  tilt?: number;
  /** let go where it could not stay, so it hurries home */
  back?: boolean;
}

/**
 * A square that says no: a red wash edged by a cream line under a deep red one, so the edge shows on the light grass
 * and the dark alike, and the red is never all there is to see.
 */
function RedSquare({ u, v }: { u: number; v: number }): React.JSX.Element {
  const points = squareCorners(u, v)
    .map(([x, y]) => `${x},${y}`)
    .join(' ');
  return (
    <>
      <polygon className="garden-red-halo" points={points} />
      <polygon className="garden-red" points={points} />
    </>
  );
}

/** A thing picked up: what it shows, the square it came from, and where on it the pointer holds it. */
interface Carry {
  id: string;
  picture: GardenPictureName;
  kind: GardenKey;
  from: [number, number];
  /** the pointer less the ground under the thing, in scene units, kept while it is carried */
  grab: [number, number];
  /** the point held, in hundredths of the picture, which it swings from */
  hold: [number, number];
}

/** A pointer come down on a thing, not yet carrying it. */
interface Press {
  id: string;
  pointer: number;
  mouse: boolean;
  x: number;
  y: number;
  timer: number;
}

/** An animal visiting today, on the free square it stands on; tapping it says who it is. */
export interface SceneVisitor {
  kind: GardenVisitorKey;
  u: number;
  v: number;
  label: string;
  /** come for the first time, so it fades in */
  arriving: boolean;
}

/** How many drops a welcome-back shower lets fall, spread across the scene. */
const SHOWER_DROPS = 36;

/** What a page may ask of the scene: where a thing is on the screen, for rewards to fly from it. */
export interface GardenSceneHandle {
  thingRect: (id: string) => DOMRect | null;
}

/** The ring that marks the ground under the thing the next step is done on: a little wider than its square's diamond. */
const RING_W = 46;
const RING_H = 24;

/** The floor's tiles as drawn: on open land only, back to front, each filling its square's diamond like a ground. */
function laidTiles(tiles: readonly GardenTile[], level: GardenLevel): Array<{ tile: GardenTile; picture: GardenPictureName; box: GardenBox }> {
  return tiles
    .filter((x) => isOpen(x.u, x.v, level) && isPainted(`tile-${x.kind}`))
    .sort((a, b) => a.u + a.v - (b.u + b.v) || a.u - b.u)
    .map((tile) => {
      const picture = `tile-${tile.kind}` as GardenPictureName;
      return { tile, picture, box: pictureBox(picture, ...squareMiddle(tile.u, tile.v)) };
    });
}

/**
 * A visitor's picture and box, with its shadow's, standing on its square's grass as a thing on the grass does; null
 * while it is not painted.
 */
function visitorAt(visitor: SceneVisitor): { picture: GardenPictureName; box: GardenBox; shadow: { picture: GardenPictureName; box: GardenBox } | null } | null {
  const picture = visitorPictureOf(visitor.kind);
  if (!isPainted(picture)) return null;
  const [x, y] = squareMiddle(visitor.u, visitor.v);
  const shade = `${picture}.shadow`;
  return {
    picture,
    box: pictureBox(picture, x, y + 1.5, depthScale(y)),
    shadow: isPainted(shade) ? { picture: shade, box: pictureBox(shade, x, y + 1.5, depthScale(y)) } : null,
  };
}

/**
 * The garden on its hill above the clouds, drawn in the painting's layers: the hill with the land open, the grounds,
 * every shadow at once (one layer at one alpha, so overlapping shadows do not darken), the things from the back to the
 * front, and the clouds in front, seen close while the garden is young. A thing that can be picked carries a small sign
 * with what it pays. Given `onThing`, each thing is a button for the keyboard and screen readers, while a pointer picks
 * the thing painted under it, so a tree behind another can still be tapped where it shows; given `onSquare`, the open
 * squares are drawn out to be chosen, for moving a thing. Given `onDrop`, a thing can be picked up (dragged with a
 * mouse, held still under a finger) and carried to another free square. A square something else stands on shows red
 * and refuses it: the square flashes and the thing goes straight home. Whatever moves glides to its new place and lands
 * softly; something new drops in. The floor's tiles lie on the open land under the grounds and shadows. Given `onPaint`,
 * the open squares are drawn out to be laid with tiles, tapped one by one or swept over in one stroke, and each is a
 * button for the keyboard; a press on the land not yet open calls `onPaintClosed`, so the page can say why. Today's
 * visitor stands among the things, and a welcome-back shower can fall over it all. Given `critters`, a bee or a
 * sparrow comes by now and then, never while anything is being done.
 * The places beside the garden stand on the grass below it, in front of everything in it; given `onPlace`, each is
 * tapped where it is painted, before anything behind it, and is a button for the keyboard. The hill, its sky and its
 * clouds wear the garden's look, which may set something drifting over it all. Given `pointAt`, the thing the next step
 * is done on gets a ring on the ground and a marker bobbing over it, unless something is being carried, moved or laid.
 */
export function GardenScene({
  level,
  theme = 'default',
  things,
  label,
  selected,
  grew,
  rain,
  thirsty,
  onThing,
  onSquare,
  onLift,
  onDrop,
  onOver,
  onRefuse,
  onDropClosed,
  moving,
  thingLabel,
  squareLabel,
  tiles,
  onPaint,
  onPaintClosed,
  paintLabel,
  visitor,
  onVisitor,
  onPlace,
  placeLabel,
  fire = null,
  light = null,
  shower = false,
  pointAt,
  critters = false,
  quiet = false,
  handle,
  className,
}: {
  level: GardenLevel;
  /** the look the hill wears */
  theme?: GardenThemeKey;
  things: readonly SceneThing[];
  label: string;
  selected?: string | null;
  /** ids that have just grown, which spring up once */
  grew?: ReadonlySet<string>;
  /** ids just watered, which drops fall on */
  rain?: ReadonlySet<string>;
  /** ids that wait for water, which carry a drop */
  thirsty?: ReadonlySet<string>;
  onThing?: (id: string) => void;
  onSquare?: (u: number, v: number) => void;
  onLift?: (id: string) => void;
  onDrop?: (id: string, u: number, v: number) => void;
  /** a carried thing come over another square it could be set down on */
  onOver?: (u: number, v: number) => void;
  /** a thing carried or chosen for a square something else stands on, which stays where it was */
  onRefuse?: (id: string, u: number, v: number) => void;
  /** a carried thing let go over land not yet open, which goes back where it was */
  onDropClosed?: (id: string) => void;
  /** the thing being moved by choosing a square, whose own square is free to it */
  moving?: string | null;
  thingLabel?: (thing: SceneThing) => string;
  squareLabel?: (u: number, v: number) => string;
  /** the floor to draw, with any change being made already on it */
  tiles?: readonly GardenTile[];
  /** a square tapped, swept over or chosen with the keyboard while laying tiles; `again` for a tap, which may undo */
  onPaint?: (u: number, v: number, again: boolean) => void;
  /** a press while laying tiles on a square of the hill that is not open yet */
  onPaintClosed?: () => void;
  paintLabel?: (u: number, v: number) => string;
  visitor?: SceneVisitor | null;
  onVisitor?: () => void;
  /** one of the places beside the garden tapped: the hut, the stall, the apple tree or the Newroz fire */
  onPlace?: (place: GardenMeadowSpot) => void;
  placeLabel?: (place: GardenMeadowSpot) => string;
  /** the Newroz fire on the meadow while the festival lasts, at its stage */
  fire?: NewrozStage | null;
  /** the light of the learner's hour over the painting, or none for the plain light of day */
  light?: GardenLight | null;
  /** a welcome-back shower is falling */
  shower?: boolean;
  /** the thing the next step is done on, to point at */
  pointAt?: string | null;
  /** a bee and a sparrow come and go over the garden now and then */
  critters?: boolean;
  /** the learner is busy elsewhere on the page, so no critter comes and one here leaves */
  quiet?: boolean;
  /** where the page asks where a thing is drawn, for rewards to fly from it */
  handle?: React.Ref<GardenSceneHandle>;
  className?: string;
}): React.JSX.Element {
  // The look the scene opened in appears at once; a look put on later fades in.
  const firstLook = useRef(theme).current;
  const newLook = theme !== firstLook ? ' is-new-look' : '';
  const [hover, setHover] = useState<string | null>(null);
  const [hoverPlace, setHoverPlace] = useState<GardenMeadowSpot | null>(null);
  const [pressing, setPressing] = useState<string | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);
  const [over, setOver] = useState<[number, number] | null>(null);
  const [refused, setRefused] = useState<{ u: number; v: number; n: number } | null>(null);
  const painting = onPaint !== undefined;
  const picking = onThing && !onSquare && !painting;
  const carries = picking && onDrop !== undefined;
  // The places answer whenever nothing is being moved or laid.
  const placing = onPlace !== undefined && !onSquare && !painting;

  const laid = useMemo(() => layOutGarden(things), [things]);
  const calm = useGardenStill();
  // A critter keeps off what carries a sign or the marker for the next step, which would hide it once it settled.
  const perches = useMemo(
    () =>
      critters
        ? laid.filter((p): p is typeof p & { thing: { id: string } } => p.thing.id !== undefined && !p.thing.ready && !thirsty?.has(p.thing.id) && p.thing.id !== pointAt)
        : [],
    [critters, laid, thirsty, pointAt],
  );
  const places = useMemo(() => gardenPlacesLaid(fire), [fire]);
  const lamps = useMemo(() => gardenLamps(fire), [fire]);
  const lit = light !== null && light.alpha > 0;
  const litFilter = `garden-lit-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const floor = useMemo(() => laidTiles(tiles ?? [], level), [tiles, level]);
  const guest = visitor ? visitorAt(visitor) : null;
  const drops = useMemo(() => (shower && !calm ? Array.from({ length: SHOWER_DROPS }, (_, i) => i) : []), [shower, calm]);
  /** Whether something other than `id` stands on a square. */
  const taken = (u: number, v: number, id: string | null | undefined): boolean => standsOn(things as Array<SceneThing & { id: string }>, u, v, id ?? undefined) !== null;
  const blocked = carry !== null && over !== null && taken(over[0], over[1], carry.id);
  const carriedGround = carry && groundOf(carry.kind);
  const squares = useMemo(() => {
    const out: Array<[number, number]> = [];
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) if (isOpen(u, v, level)) out.push([u, v]);
    return out;
  }, [level]);

  const scene = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const ghostShadow = useRef<HTMLImageElement>(null);
  const ghostGround = useRef<HTMLImageElement>(null);
  const els = useRef({ thing: new Map<string, HTMLElement>(), shadow: new Map<string, HTMLElement>(), ground: new Map<string, HTMLElement>() });
  const spots = useRef<Map<string, Spot> | null>(null);
  const press = useRef<Press | null>(null);
  const carried = useRef<Carry | null>(null);
  const pointer = useRef({ x: 0, y: 0, t: 0, speed: 0, tilt: 0 });
  const overRef = useRef<[number, number] | null>(null);
  const swallow = useRef(false);
  const refusing = useRef(0);
  /** A stroke laying tiles: the pointer making it and the last square it set. */
  const stroke = useRef<{ pointer: number; last: string } | null>(null);
  // What the pointer's handlers and the carry's frames need of this drawing, read when they run.
  const latest = useRef({ laid, level, onDrop, onDropClosed, onLift, onOver, taken, letGo: (_drop: boolean): void => undefined });
  useImperativeHandle(handle, () => ({ thingRect: (id) => els.current.thing.get(id)?.getBoundingClientRect() ?? null }), []);

  /** Keeps each thing's element, its shadow's and its ground's, to move them as one. */
  const keep = (map: Map<string, HTMLElement>, id: string | undefined) => (el: HTMLElement | null) => {
    if (!id) return;
    if (el) map.set(id, el);
    else map.delete(id);
  };

  /** A point of the window as a point of the scene. */
  const toScene = (clientX: number, clientY: number): [number, number] | null => {
    const r = camera.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    return [((clientX - r.left) / r.width) * GARDEN_SCENE_WIDTH, ((clientY - r.top) / r.height) * GARDEN_SCENE_HEIGHT];
  };
  /** The place under a pointer, painted in front of the garden. */
  const placeUnder = (e: React.MouseEvent): GardenMeadowSpot | null => {
    const at = toScene(e.clientX, e.clientY);
    return at ? placeAt(at[0], at[1], fire) : null;
  };
  /**
   * The thing whose sign a pointer's click is on: the frontmost whose drawn disc is under it, else the nearest, so a
   * sign's wider reach never takes the click from a neighbour's sign that shows there. A key press keeps its own thing.
   */
  const signUnder = (e: React.MouseEvent): string | null => {
    if (e.detail === 0 || !(e.target as Element).closest('.garden-ready')) return null;
    let near: { id: string; d: number } | null = null;
    for (const sign of [...(camera.current?.querySelectorAll<HTMLElement>('.garden-ready[data-thing]') ?? [])].reverse()) {
      const r = sign.getBoundingClientRect();
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      if (d <= r.width / 2) return sign.dataset.thing ?? null;
      if (!near || d < near.d) near = { id: sign.dataset.thing ?? '', d };
    }
    return near?.id || null;
  };
  /** The thing under a pointer, from where it is on the painting, unless a place stands in front of it there. */
  const under = (e: React.MouseEvent): string | null => {
    const at = toScene(e.clientX, e.clientY);
    return at && !placeAt(at[0], at[1], fire) ? (thingAt(laid, at[0], at[1])?.id ?? null) : null;
  };

  // Each time the things are drawn, whatever stands somewhere new glides there from where it was, and lands softly
  // unless it is only stepping aside for something still carried; whatever was not there before drops in.
  useLayoutEffect(() => {
    const known = spots.current;
    const now = new Map<string, Spot>();
    for (const p of laid) {
      const [x, y] = squareMiddle(p.thing.u, p.thing.v);
      if (p.thing.id) now.set(p.thing.id, { x, y });
    }
    spots.current = now;
    if (!known || prefersReducedMotion()) return;
    const unit = (camera.current?.offsetWidth ?? 0) / GARDEN_SCENE_WIDTH;
    if (unit === 0) return;
    for (const p of laid) {
      const id = p.thing.id;
      if (!id || id === carry?.id) continue;
      const to = now.get(id)!;
      const from = known.get(id);
      const el = els.current.thing.get(id);
      const picture = el?.querySelector('.garden-picture');
      if (!from) {
        play(picture, ARRIVE, { duration: ARRIVE_MS, easing: 'linear' });
        play(els.current.shadow.get(id), [{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: ARRIVE_MS * 0.7 });
        play(els.current.ground.get(id), [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
        continue;
      }
      const air = from.tilt !== undefined;
      if (from.x === to.x && from.y === to.y && !air) continue;
      const dx = (from.x - to.x) * unit;
      const dy = (from.y - to.y) * unit;
      const r = depthScale(from.y) / depthScale(to.y);
      const foot = to.y + (groundOf(p.thing.kind) ? -0.5 : 1.5);
      /**
       * The move back to where it was, which then plays forward to here: about the thing's foot, growing with depth,
       * or for its ground about the square's middle at its own size. What was carried starts where it rode, risen.
       */
      const glide = (target: HTMLElement | undefined, box: GardenBox, lifted: boolean, ground = false) => {
        const origin = `${(to.x - box.left) * unit}px ${((ground ? to.y : foot) - box.top) * unit}px`;
        const rise = lifted ? LIFT_RISE * p.box.height * unit : 0;
        const turn = lifted ? `rotate(${from.tilt ?? 0}deg) ` : '';
        const start = `translate(${dx}px, ${dy - rise}px) ${turn}scale(${(ground ? 1 : r) * (lifted ? LIFT_SCALE : 1)})`;
        play(target, [{ transform: start, transformOrigin: origin }, { transform: 'none', transformOrigin: origin }], { duration: from.back ? RETURN_MS : GLIDE_MS, easing: EASE_OUT });
      };
      glide(el, p.box, air);
      if (p.shadow) glide(els.current.shadow.get(id), p.shadow.box, false);
      if (p.ground) glide(els.current.ground.get(id), p.ground.box, air, true);
      if (!carry) play(picture, SETTLE, { duration: SETTLE_MS, delay: GLIDE_MS - 40, easing: 'ease-out' });
    }
  }, [laid, carry]);

  // A carried thing follows the pointer each frame, swinging from where it is held with the speed it is carried at.
  useEffect(() => {
    if (!carry) return;
    let frame = 0;
    const still = prefersReducedMotion();
    const step = (): void => {
      const c = carried.current;
      if (!c) return;
      const p = pointer.current;
      const aim = still ? 0 : Math.max(-TILT_MOST, Math.min(TILT_MOST, p.speed * TILT_PER_SPEED));
      p.tilt += (aim - p.tilt) * 0.25;
      p.speed *= 0.82;
      const held: [number, number] = [p.x - c.grab[0], p.y - c.grab[1]];
      const at = standingAt(c.picture, c.kind, ...held);
      if (ghost.current) {
        Object.assign(ghost.current.style, placed(at.box));
        ghost.current.style.setProperty('--tilt', `${p.tilt.toFixed(2)}deg`);
      }
      const ground = groundOf(c.kind);
      if (ghostGround.current && ground) Object.assign(ghostGround.current.style, groundWithin(at.box, ground, ...held));
      if (ghostShadow.current && at.shadow) Object.assign(ghostShadow.current.style, placed(at.shadow.box));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const escape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') latest.current.letGo(false);
    };
    // Leaving the window or the tab mid-carry is no choice of square: the thing just goes home.
    const away = (): void => latest.current.letGo(false);
    const hidden = (): void => {
      if (document.visibilityState === 'hidden') away();
    };
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', away);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [carry]);

  // A finger carrying a thing or laying tiles must not scroll the page; the listener is there from the start so the browser lets it.
  useEffect(() => {
    const el = scene.current;
    if (!el || (!carries && !painting)) return;
    const hold = (e: TouchEvent): void => {
      if ((carried.current || stroke.current) && e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchmove', hold, { passive: false });
    return () => el.removeEventListener('touchmove', hold);
  }, [carries, painting]);

  useEffect(() => () => window.clearTimeout(press.current?.timer), []);
  useEffect(() => () => window.clearTimeout(refusing.current), []);

  /** Shows a square red for a moment, where something else stands. */
  const refuse = (u: number, v: number): void => {
    window.clearTimeout(refusing.current);
    setRefused((was) => ({ u, v, n: (was?.n ?? 0) + 1 }));
    refusing.current = window.setTimeout(() => setRefused(null), REFUSE_MS);
  };

  /** Picks the pressed thing up where the pointer is. */
  const lift = (clientX: number, clientY: number): void => {
    const p = press.current;
    const at = toScene(clientX, clientY);
    const spot = p && latest.current.laid.find((x) => x.thing.id === p.id);
    if (!p || !at || !spot) return;
    const [gx, gy] = squareMiddle(spot.thing.u, spot.thing.v);
    const c: Carry = {
      id: p.id,
      picture: spot.picture,
      kind: spot.thing.kind,
      from: [spot.thing.u, spot.thing.v],
      grab: [at[0] - gx, at[1] - gy],
      hold: [((at[0] - spot.box.left) / spot.box.width) * 100, ((at[1] - spot.box.top) / spot.box.height) * 100],
    };
    pointer.current = { x: at[0], y: at[1], t: performance.now(), speed: 0, tilt: 0 };
    carried.current = c;
    overRef.current = c.from;
    setCarry(c);
    setOver(c.from);
    setPressing(null);
    setHover(null);
    try {
      camera.current?.setPointerCapture?.(p.pointer);
    } catch {
      // A pointer already gone cannot be held; the carry ends with it.
    }
    latest.current.onLift?.(c.id);
  };

  /**
   * Sets a carried thing down: on the square under it when `drop` and that is open and free, else back where it came
   * from. Let go over something else, or over land not yet open, that square flashes red as the thing goes home.
   */
  const letGo = (drop: boolean): void => {
    const c = carried.current;
    if (!c) return;
    const p = pointer.current;
    const gx = p.x - c.grab[0];
    const gy = p.y - c.grab[1];
    const to = drop ? dropSquare(gx, gy, latest.current.level) : null;
    const closedAt = drop && !to ? squareAt(gx, gy) : null;
    carried.current = null;
    overRef.current = null;
    const refusedAt = to && (to[0] !== c.from[0] || to[1] !== c.from[1]) && latest.current.taken(to[0], to[1], c.id) ? to : null;
    // It lands from where it was let go, still in the air.
    spots.current?.set(c.id, { x: gx, y: gy, tilt: p.tilt, back: refusedAt !== null || closedAt !== null });
    setCarry(null);
    setOver(null);
    if (refusedAt) {
      refuse(refusedAt[0], refusedAt[1]);
      onRefuse?.(c.id, refusedAt[0], refusedAt[1]);
    } else if (closedAt) {
      refuse(closedAt[0], closedAt[1]);
      latest.current.onDropClosed?.(c.id);
    } else if (to && (to[0] !== c.from[0] || to[1] !== c.from[1])) latest.current.onDrop?.(c.id, to[0], to[1]);
  };

  latest.current = { laid, level, onDrop, onDropClosed, onLift, onOver, taken, letGo };

  const endPress = (): void => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setPressing(null);
  };

  /** The square of the hill under a pointer, and whether it is open for laying tiles. */
  const hillSquare = (e: React.PointerEvent): { square: [number, number]; open: boolean } | null => {
    const at = toScene(e.clientX, e.clientY);
    const square = at && squareAt(at[0], at[1]);
    return square ? { square, open: isOpen(square[0], square[1], level) } : null;
  };

  /** The open square under a pointer, for laying tiles. */
  const paintSquare = (e: React.PointerEvent): [number, number] | null => {
    const under = hillSquare(e);
    return under?.open ? under.square : null;
  };

  const paintHandlers = painting
    ? {
        onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
          if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
          const under = hillSquare(e);
          if (under && !under.open) onPaintClosed?.();
          const square = under?.open ? under.square : null;
          if (!square) return;
          stroke.current = { pointer: e.pointerId, last: `${square[0]},${square[1]}` };
          try {
            camera.current?.setPointerCapture?.(e.pointerId);
          } catch {
            // A pointer already gone cannot be held; the stroke ends with it.
          }
          onPaint(square[0], square[1], true);
        },
        onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
          const s = stroke.current;
          if (!s || s.pointer !== e.pointerId) return;
          const square = paintSquare(e);
          if (!square || `${square[0]},${square[1]}` === s.last) return;
          s.last = `${square[0]},${square[1]}`;
          onPaint(square[0], square[1], false);
        },
        onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
          if (stroke.current?.pointer === e.pointerId) stroke.current = null;
        },
        onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
          if (stroke.current?.pointer === e.pointerId) stroke.current = null;
        },
      }
    : {};

  const pointerHandlers = carries
    ? {
        onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
          swallow.current = false;
          // A second finger come down during the hold is a pinch, not a pick-up.
          if (!e.isPrimary && press.current && !carried.current) endPress();
          if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || carried.current) return;
          const id = under(e);
          if (!id) return;
          const mouse = e.pointerType === 'mouse';
          const { clientX, clientY } = e;
          press.current = { id, pointer: e.pointerId, mouse, x: clientX, y: clientY, timer: mouse ? 0 : window.setTimeout(() => lift(clientX, clientY), HOLD_MS) };
          setPressing(id);
        },
        onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
          const p = press.current;
          if (!p || e.pointerId !== p.pointer) return;
          if (!carried.current) {
            const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
            if (p.mouse && far > DRAG_PX) lift(p.x, p.y);
            else if (!p.mouse && far > SLOP_PX) endPress();
            if (!carried.current) return;
          }
          const at = toScene(e.clientX, e.clientY);
          if (!at) return;
          const now = pointer.current;
          const t = performance.now();
          now.speed = now.speed * 0.5 + ((at[0] - now.x) / Math.max(8, t - now.t)) * 0.5;
          now.x = at[0];
          now.y = at[1];
          now.t = t;
          const c = carried.current!;
          const square = dropSquare(at[0] - c.grab[0], at[1] - c.grab[1], latest.current.level);
          const was = overRef.current;
          if (square?.[0] !== was?.[0] || square?.[1] !== was?.[1]) {
            overRef.current = square;
            setOver(square);
            if (square && !latest.current.taken(square[0], square[1], c.id)) latest.current.onOver?.(square[0], square[1]);
          }
        },
        onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
          if (press.current?.pointer !== e.pointerId) return;
          if (carried.current) {
            swallow.current = true;
            letGo(true);
          }
          endPress();
        },
        onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
          if (press.current?.pointer !== e.pointerId) return;
          letGo(false);
          endPress();
        },
        onContextMenu: (e: React.MouseEvent) => {
          // Holding a finger still lifts a thing here, rather than opening the browser's menu.
          if (press.current || carried.current) e.preventDefault();
        },
      }
    : {};

  // Where today's visitor goes among the things, drawn back to front: before the first thing in front of its square.
  const guestAt = !visitor || !guest ? -1 : (() => {
    const i = laid.findIndex((p) => p.thing.u + p.thing.v > visitor.u + visitor.v || (p.thing.u + p.thing.v === visitor.u + visitor.v && p.thing.u > visitor.u));
    return i === -1 ? laid.length : i;
  })();
  const guestPicture = guest && <img className="garden-picture" src={pictureUrl(guest.picture)} alt="" draggable={false} />;
  // The pointer steps aside while a thing is carried, moved by choosing a square, or tiles are laid.
  const pointed = pointAt && !carry && !onSquare && !painting ? laid.find((p) => p.thing.id === pointAt) : undefined;
  const pointedAt = pointed && squareMiddle(pointed.thing.u, pointed.thing.v);
  // A visitor is tapped on its own picture to say who it is; while tiles are laid or a thing is moved it only stands there.
  const guestElement =
    visitor && guest ? (
      onVisitor && !painting && !onSquare ? (
        <button
          key="visitor"
          type="button"
          className={`garden-thing garden-visitor${visitor.arriving ? ' is-arriving' : ''}`}
          style={placed(guest.box)}
          aria-label={visitor.label}
          onClick={onVisitor}
        >
          {guestPicture}
        </button>
      ) : (
        <span key="visitor" className={`garden-thing garden-visitor is-still${visitor.arriving ? ' is-arriving' : ''}`} style={placed(guest.box)} aria-hidden="true">
          {guestPicture}
        </span>
      )
    ) : null;

  return (
    <div
      ref={scene}
      className={`garden-scene${carries ? ' can-carry' : ''}${calm ? ' is-calm' : ''}${className ? ` ${className}` : ''}`}
      style={{ background: litColor(GARDEN_THEME_KINDS[theme].sky, light) }}
      role="group"
      aria-label={label}
    >
      <div
        ref={camera}
        className={`garden-camera${(picking && hover) || (placing && hoverPlace) ? ' is-pointing' : ''}${carry ? ' is-carrying' : ''}${blocked ? ' is-blocked' : ''}${painting ? ' is-painting' : ''}`}
        style={framed(level)}
        {...pointerHandlers}
        {...paintHandlers}
        onClick={
          picking || placing
            ? (e) => {
                // A thing just set down was carried, not tapped.
                if (swallow.current) {
                  swallow.current = false;
                  return;
                }
                // A click from the keyboard or on a sign comes from a thing's own button, which answers it.
                if ((e.target as Element).closest('button')) return;
                const place = placing ? placeUnder(e) : null;
                if (place) {
                  onPlace?.(place);
                  return;
                }
                const id = picking ? under(e) : null;
                if (id) onThing?.(id);
              }
            : undefined
        }
        onMouseMove={
          picking || placing
            ? (e) => {
                if (carried.current) return;
                const place = placing ? placeUnder(e) : null;
                if (place !== hoverPlace) setHoverPlace(place);
                const id = picking ? under(e) : null;
                if (id !== hover) setHover(id);
              }
            : undefined
        }
        onMouseLeave={
          picking || placing
            ? () => {
                setHover(null);
                setHoverPlace(null);
              }
            : undefined
        }
      >
        {/* A new look fades in over the sky it brings. */}
        <img key={`hill-${theme}`} className={`garden-layer garden-hill${newLook}`} src={pictureUrl(hillPicture(level, theme))} alt="" style={placed(hillBox(level, theme))} draggable={false} />
        {floor.map((p) => (
          <img
            key={`tile-${p.tile.u},${p.tile.v},${p.tile.kind}`}
            className="garden-layer garden-tile"
            src={pictureUrl(p.picture)}
            alt=""
            style={placed(p.box)}
            draggable={false}
          />
        ))}
        {laid.map(
          (p, i) =>
            p.ground && (
              <img
                key={`ground-${p.thing.id ?? i}`}
                ref={keep(els.current.ground, p.thing.id)}
                className={`garden-layer${carry?.id === p.thing.id ? ' is-carried' : ''}`}
                src={pictureUrl(p.ground.picture)}
                alt=""
                style={placed(p.ground.box)}
                draggable={false}
              />
            ),
        )}
        {carry && (
          <svg className="garden-targets" viewBox={`0 0 ${GARDEN_SCENE_WIDTH} ${GARDEN_SCENE_HEIGHT}`} aria-hidden="true">
            {squares.map(([u, v]) => (
              <polygon
                key={`${u},${v}`}
                className={`garden-target${taken(u, v, carry.id) ? ' is-taken' : ''}${over?.[0] === u && over[1] === v ? ' is-over' : ''}`}
                points={squareCorners(u, v)
                  .map(([x, y]) => `${x},${y}`)
                  .join(' ')}
              />
            ))}
            {blocked && over && <RedSquare u={over[0]} v={over[1]} />}
          </svg>
        )}
        {refused && (
          <svg key={refused.n} className="garden-refusal" viewBox={`0 0 ${GARDEN_SCENE_WIDTH} ${GARDEN_SCENE_HEIGHT}`} aria-hidden="true">
            <g className="garden-refused">
              <RedSquare u={refused.u} v={refused.v} />
            </g>
          </svg>
        )}
        <div className="garden-shadows" style={{ opacity: GARDEN_SHADOW_ALPHA }} aria-hidden="true">
          {places.map(
            (p) =>
              p.shadow && (
                <img key={`place-shadow-${p.place}`} className="garden-layer" src={pictureUrl(p.shadow.picture)} alt="" style={placed(p.shadow.box)} draggable={false} />
              ),
          )}
          {laid.map(
            (p, i) =>
              p.shadow && (
                <img
                  key={`shadow-${p.thing.id ?? i}`}
                  ref={keep(els.current.shadow, p.thing.id)}
                  className={`garden-layer${carry?.id === p.thing.id ? ' is-carried' : ''}`}
                  src={pictureUrl(p.shadow.picture)}
                  alt=""
                  style={placed(p.shadow.box)}
                  draggable={false}
                />
              ),
          )}
          {visitor && guest?.shadow && (
            <img
              className={`garden-layer garden-visitor-shadow${visitor.arriving ? ' is-arriving' : ''}`}
              src={pictureUrl(guest.shadow.picture)}
              alt=""
              style={placed(guest.shadow.box)}
              draggable={false}
            />
          )}
          {carry && laid.find((p) => p.thing.id === carry.id)?.shadow && (
            <img
              ref={ghostShadow}
              className="garden-layer garden-carried-shadow"
              src={pictureUrl(laid.find((p) => p.thing.id === carry.id)!.shadow!.picture)}
              alt=""
              style={placed(standingAt(carry.picture, carry.kind, ...squareMiddle(...carry.from)).shadow!.box)}
              draggable={false}
            />
          )}
        </div>
        {pointedAt && (
          <span
            className="garden-point-ring"
            style={placed({ left: pointedAt[0] - RING_W / 2, top: pointedAt[1] - RING_H / 2, width: RING_W, height: RING_H })}
            aria-hidden="true"
          />
        )}
        {laid.map((p, i) => {
          // Today's visitor stands in its place among the things, so whatever stands in front of it hides it.
          const before = i === guestAt ? guestElement : null;
          const id = p.thing.id;
          const key = id ?? `${p.thing.u},${p.thing.v},${i}`;
          const springs = id !== undefined && grew?.has(id);
          const drinks = id !== undefined && rain?.has(id) === true;
          const sway = !calm && id !== undefined && !springs && !drinks ? gardenSway({ id, kind: p.thing.kind, stage: p.thing.stage }, p.picture) : null;
          const leans = sway && {
            '--sway-a': `${sway.lean}deg`,
            '--sway-t': `${sway.period / 2}ms`,
            '--sway-d': `${-Math.round(sway.phase * sway.period)}ms`,
            '--sway-o': `${(sway.origin[0] * 100).toFixed(1)}% ${(sway.origin[1] * 100).toFixed(1)}%`,
          };
          const picture = (
            <img
              className={`garden-picture${springs ? ' is-growing' : drinks ? ' is-drinking' : sway ? ' is-swaying' : ''}`}
              src={pictureUrl(p.picture)}
              alt=""
              style={leans ? (leans as React.CSSProperties) : undefined}
              draggable={false}
            />
          );
          const tappable = onThing !== undefined && id !== undefined && !onSquare && !painting;
          // A sign that answers a tap is drawn larger, as a target for a finger.
          const glyph = tappable ? 18 : 14;
          // Gems to pick show a gem, a tree's crop with none the gift it may bring, a full well a drop to fetch, and a
          // thirsty thing in a friend's garden a drop to give it.
          const sign = p.thing.ready ? (
            <span className="garden-ready" data-thing={id} aria-hidden="true">
              {p.thing.kind === 'well' ? <WaterIcon size={glyph} /> : (p.thing.pays ?? 0) > 0 ? <GemIcon size={glyph} /> : <GiftIcon size={glyph} />}
            </span>
          ) : (
            id !== undefined &&
            thirsty?.has(id) === true && (
              <span className="garden-ready is-thirsty" data-thing={id} aria-hidden="true">
                <WaterIcon size={glyph} />
              </span>
            )
          );
          const extras = (
            <>
              {drinks && (
                <span className="garden-rain" aria-hidden="true">
                  {[0, 1, 2].map((n) => (
                    <span key={n} className="garden-drop">
                      <WaterIcon size={11} />
                    </span>
                  ))}
                </span>
              )}
            </>
          );
          const hops = refused !== null && refused.u === p.thing.u && refused.v === p.thing.v;
          const state = `${id && carry?.id === id ? ' is-carried' : ''}${id && pressing === id ? ' is-pressing' : ''}${hops ? ' is-hopping' : ''}`;
          if (!onThing || !id || onSquare || painting)
            return (
              <Fragment key={key}>
                {before}
                <span ref={keep(els.current.thing, id)} className={`garden-thing${state}`} style={placed(p.box)} aria-hidden="true">
                  {picture}
                  {sign}
                  {extras}
                </span>
              </Fragment>
            );
          return (
            <Fragment key={key}>
              {before}
              <button
                ref={keep(els.current.thing, id)}
                type="button"
                className={`garden-thing is-tappable${selected === id ? ' is-selected' : ''}${hover === id ? ' is-hover' : ''}${state}`}
                style={placed(p.box)}
                aria-label={thingLabel?.(p.thing)}
                aria-pressed={selected === id}
                onClick={(e) => onThing(signUnder(e) ?? id)}
              >
                {picture}
                {sign}
                {extras}
              </button>
            </Fragment>
          );
        })}
        {guestAt === laid.length && guestElement}
        {places.map((p) => {
          const picture = <img className="garden-picture" src={pictureUrl(p.picture)} alt="" draggable={false} />;
          // The fire flickers while it burns and glows; its gathered wood stands still.
          const lit = p.place === 'fire' && fire !== null && fire > 0 ? ` is-fire is-stage-${fire}` : '';
          return placing && !carry ? (
            <button
              key={p.place}
              type="button"
              className={`garden-thing garden-place is-tappable${lit}${hoverPlace === p.place ? ' is-hover' : ''}`}
              style={placed(p.box)}
              aria-label={placeLabel?.(p.place)}
              onClick={() => onPlace?.(p.place)}
            >
              {picture}
            </button>
          ) : (
            <span key={p.place} className={`garden-thing garden-place${lit}`} style={placed(p.box)} aria-hidden="true">
              {picture}
            </span>
          );
        })}
        {drops.length > 0 && (
          <span className="garden-shower" aria-hidden="true">
            {drops.map((n) => (
              <span key={n} className="garden-shower-drop" style={{ '--x': `${((n * 37) % 100) + 0.5}%`, '--d': `${(n * 53) % 1400}ms` } as React.CSSProperties} />
            ))}
          </span>
        )}
        {critters && (
          <GardenCritters spots={perches} still={calm} quiet={quiet || carry !== null || painting || onSquare !== undefined || shower || !critterHour(light?.part)} />
        )}
        <img key={`clouds-${theme}`} className={`garden-layer garden-clouds${newLook}`} src={pictureUrl(cloudsPicture(theme))} alt="" style={placed(cloudsBox(theme))} draggable={false} />
        {/* The hour's light over the whole painting, under the signs and marks, which keep their own colours to be read. */}
        {lit && (
          <>
            <span className={`garden-light is-${light.part}`} style={{ background: light.color, opacity: light.alpha }} aria-hidden="true" />
            {/* The same light laid over a carried thing alone, which rides above the signs it passes. */}
            <svg className="garden-light-filter" aria-hidden="true">
              <filter id={litFilter} colorInterpolationFilters="sRGB">
                <feFlood floodColor={light.color} floodOpacity={light.alpha} />
                <feComposite in2="SourceAlpha" operator="in" />
                <feBlend in2="SourceGraphic" mode="multiply" />
              </filter>
            </svg>
          </>
        )}
        {light && light.glow > 0 && (
          <svg className="garden-lamps" viewBox={`0 0 ${GARDEN_SCENE_WIDTH} ${GARDEN_SCENE_HEIGHT}`} preserveAspectRatio="none" style={{ opacity: light.glow }} aria-hidden="true">
            <defs>
              <radialGradient id="garden-lamp">
                <stop offset="0" stopColor="#fff1c4" stopOpacity="0.95" />
                <stop offset="0.16" stopColor="#ffd27a" stopOpacity="0.6" />
                <stop offset="0.5" stopColor="#ffb54d" stopOpacity="0.2" />
                <stop offset="1" stopColor="#ff9d3d" stopOpacity="0" />
              </radialGradient>
            </defs>
            {lamps.map((l, i) => (
              <circle key={i} cx={l.x} cy={l.y} r={l.r} fill="url(#garden-lamp)" opacity={l.strength} />
            ))}
          </svg>
        )}
        {/* Over the clouds and whatever stands in front, so it is never hidden; over a ready thing it waits above the sign. */}
        {pointed && pointedAt && (
          <span
            className={`garden-point-mark${pointed.thing.ready ? ' is-over-sign' : ''}`}
            style={{ left: `${(pointedAt[0] / GARDEN_SCENE_WIDTH) * 100}%`, top: `${(pointed.box.top / GARDEN_SCENE_HEIGHT) * 100}%` }}
            aria-hidden="true"
          >
            <span className="garden-point-pin" />
          </span>
        )}
        {carry && (
          <div
            ref={ghost}
            className={`garden-carried${blocked ? ' is-blocked' : ''}`}
            style={placed(standingAt(carry.picture, carry.kind, ...squareMiddle(...carry.from)).box)}
            aria-hidden="true"
          >
            <span className="garden-lifted" style={{ transformOrigin: `${carry.hold[0]}% ${carry.hold[1]}%`, filter: lit ? `url(#${litFilter})` : undefined }}>
              {carriedGround && (
                <img
                  ref={ghostGround}
                  className="garden-carried-ground"
                  src={pictureUrl(carriedGround)}
                  alt=""
                  draggable={false}
                  style={groundWithin(standingAt(carry.picture, carry.kind, ...squareMiddle(...carry.from)).box, carriedGround, ...squareMiddle(...carry.from))}
                />
              )}
              <img className="garden-picture" src={pictureUrl(carry.picture)} alt="" draggable={false} />
            </span>
            {blocked && (
              <span className="garden-blocked">
                <BlockIcon size={16} />
              </span>
            )}
          </div>
        )}
        {onSquare && (
          <svg className="garden-squares" viewBox={`0 0 ${GARDEN_SCENE_WIDTH} ${GARDEN_SCENE_HEIGHT}`} role="group">
            {squares.map(([u, v]) => {
              const full = taken(u, v, moving);
              // A square something else stands on stays in reach, to be heard, and answers with red.
              const choose = (): void => {
                if (!full) onSquare(u, v);
                else {
                  refuse(u, v);
                  if (moving) onRefuse?.(moving, u, v);
                }
              };
              return (
                <polygon
                  key={`${u},${v}`}
                  className={`garden-square${full ? ' is-taken' : ''}`}
                  points={squareCorners(u, v)
                    .map(([x, y]) => `${x},${y}`)
                    .join(' ')}
                  role="button"
                  tabIndex={0}
                  aria-disabled={full || undefined}
                  aria-label={squareLabel?.(u, v)}
                  onClick={choose}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    choose();
                  }}
                />
              );
            })}
          </svg>
        )}
        {painting && (
          <svg className="garden-squares is-painting" viewBox={`0 0 ${GARDEN_SCENE_WIDTH} ${GARDEN_SCENE_HEIGHT}`} role="group">
            {squares.map(([u, v]) => (
              <polygon
                key={`${u},${v}`}
                className="garden-square is-paint"
                points={squareCorners(u, v)
                  .map(([x, y]) => `${x},${y}`)
                  .join(' ')}
                role="button"
                tabIndex={0}
                aria-label={paintLabel?.(u, v)}
                // A pointer lays tiles through the stroke on the camera; a click with no pointer behind it is a screen reader's.
                onClick={(e) => {
                  if (e.detail === 0) onPaint(u, v, true);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  onPaint(u, v, true);
                }}
              />
            ))}
          </svg>
        )}
      </div>
      {GARDEN_THEME_KINDS[theme].drift && <GardenDrift kind={GARDEN_THEME_KINDS[theme].drift!} />}
    </div>
  );
}
