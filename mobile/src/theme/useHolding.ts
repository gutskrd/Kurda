import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Gesture, type LegacyPanGesture as PanGesture, type LegacyPinchGesture as PinchGesture, type LegacyRotationGesture as RotationGesture, type LegacySimultaneousGesture as SimultaneousGesture, type LegacyTapGesture as TapGesture } from 'react-native-gesture-handler';
import { useAnimatedProps, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import type { HitSlop } from '../a11y/a11y';
import { carried, rested, shortWay, takenAt, type Fingers, type Grip, type Limits, type Pose } from './holding';
import { letGo, settle } from './settle';
import { useSteady } from './useSteady';

/**
 * Things lying loose on a surface and held by fingers: stickers on a sheet or a picture, words on a day (holding.ts has
 * the numbers). One finger drags a thing, two enlarge it and turn it round the point between them. The phone's own thread
 * follows them and moves the thing, so it stays under the fingers while the app is busy; the app hears when a thing is
 * taken, when it first moves, and once where it was put.
 *
 * The gestures are on the view round all the things (`useHolding`), since a second finger seldom fits on a small thing: it
 * counts wherever on that view it lands. What each thing answers itself is only which one is touched (`useHeld`).
 */

export interface Held {
  key: number;
  limits: Limits;
  /** Where it is seen now, for the view that shows it. */
  x: SharedValue<number>;
  y: SharedValue<number>;
  size: SharedValue<number>;
  turn: SharedValue<number>;
  /** Over the bin, where letting go removes it. */
  over: SharedValue<boolean>;
  /** Where it rests when no finger has it. */
  rest: SharedValue<Pose>;
  /** How many times it was put down, so a place the app gives it from before the last is not taken for news. */
  puts: SharedValue<number>;
}

export interface Surface {
  /** Points to one of the surface's units, and where its corner is on the view. */
  scale: number;
  left?: number;
  top?: number;
  /** A finger that moved less than this meant to tap; none, and a thing goes with it at once. */
  tapReach?: number;
  /** Where a thing let go of is removed, on the view, and how near a finger comes to it before it takes what it holds. */
  bin?: { x: number; y: number; reach: number };
  /** How far past the view a thing can still be touched. */
  overhang?: HitSlop;
}

export interface HoldingNews {
  /** A finger is on it. */
  onTake?: (key: number) => void;
  /** It has started to move. */
  onMove?: (key: number) => void;
  /** It came over the bin, or left it. */
  onOver?: (over: boolean) => void;
  /** Turned, it stands straight now. */
  onStraight?: () => void;
  /** The last finger lifted; told before what came of it. */
  onLetGo?: (key: number) => void;
  onPut: (key: number, pose: Pose) => void;
  /** Its handle began to change it, or was let go of. */
  onPull?: (key: number, on: boolean) => void;
  onBin?: (key: number) => void;
}

export interface Holding {
  /** For the view round the things. */
  fingers: SimultaneousGesture;
  /** That view's `animatedProps`: a touch between the things goes through it, until one is held and a second finger may land anywhere. */
  net: ReturnType<typeof useAnimatedProps<{ pointerEvents: 'auto' | 'box-none' }>>;
  /** For a view of controls over the things: they are out of a second finger's way while one is held. */
  aside: ReturnType<typeof useAnimatedProps<{ pointerEvents: 'none' | 'box-none' }>>;
  held: SharedValue<Held | null>;
  /** One is being pulled by its handle. */
  pulled: SharedValue<boolean>;
  /** The one last touched, and whether it has moved since. */
  taken: SharedValue<number | null>;
  moved: SharedValue<boolean>;
  each: readonly [PanGesture, PinchGesture, RotationGesture];
  /** How many times the app has heard each was put down. */
  heard: RefObject<Map<number, number>>;
  take: (key: number) => void;
  put: (key: number, pose: Pose | null, nth: number) => void;
  pull: (key: number, on: boolean) => void;
}

/** A touch this short that did not move is a tap. */
const TAP_MS = 350;
const STILL: Fingers = { x: 0, y: 0, scale: 1, turn: 0 };

function seenAt(thing: Held): Pose {
  'worklet';
  return { x: thing.x.get(), y: thing.y.get(), size: thing.size.get(), turn: thing.turn.get() };
}

function show(thing: Held, at: Pose): void {
  'worklet';
  thing.x.set(at.x);
  thing.y.set(at.y);
  thing.size.set(at.size);
  thing.turn.set(at.turn);
}

/** Lets go of a thing at a speed in units a second. Where it is put is its rest; one that did not move goes back to it. */
function release(thing: Held, moved: boolean, speedX: number, speedY: number): Pose | null {
  'worklet';
  const seen = seenAt(thing);
  const to = moved ? rested(seen, thing.limits) : thing.rest.get();
  // Only what was pulled past its limit has anywhere to go.
  if (to.x !== seen.x) thing.x.set(settle(to.x, speedX));
  if (to.y !== seen.y) thing.y.set(settle(to.y, speedY));
  if (to.size !== seen.size) thing.size.set(settle(to.size));
  if (to.turn !== seen.turn) thing.turn.set(settle(shortWay(to.turn, seen.turn)));
  if (!moved) return null;
  thing.rest.set(to);
  thing.puts.set(thing.puts.get() + 1);
  return to;
}

export function useHolding({ scale, left = 0, top = 0, tapReach = 0, bin, overhang }: Surface, news: HoldingNews): Holding {
  const held = useSharedValue<Held | null>(null);
  const pulled = useSharedValue(false);
  const taken = useSharedValue<number | null>(null);
  const moved = useSharedValue(false);
  const grip = useSharedValue<Grip | null>(null);
  const by = useSharedValue<Fingers>(STILL);
  /** How many fingers the grip was taken with. */
  const count = useSharedValue(0);
  const movedAt = useSharedValue(0);
  const heard = useRef(new Map<number, number>());

  const take = useSteady((key: number) => news.onTake?.(key));
  const move = useSteady((key: number) => news.onMove?.(key));
  const pull = useSteady((key: number, on: boolean) => news.onPull?.(key, on));
  const over = useSteady((is: boolean) => news.onOver?.(is));
  const straight = useSteady(() => news.onStraight?.());
  const away = useSteady((key: number) => {
    news.onLetGo?.(key);
    news.onBin?.(key);
  });
  const put = useSteady((key: number, pose: Pose | null, nth: number) => {
    news.onLetGo?.(key);
    if (!pose) return;
    heard.current.set(key, nth);
    news.onPut(key, pose);
  });

  const [binX, binY, binReach] = [bin?.x ?? 0, bin?.y ?? 0, bin?.reach ?? 0];
  const { fingers, each } = useMemo(() => {
    /** Takes hold afresh from where the thing is, so nothing jumps as a finger comes or goes or two start to spread. */
    const grasp = (thing: Held, x: number, y: number, touching: number): void => {
      'worklet';
      const [px, py] = [(x - left) / scale, (y - top) / scale];
      const before = grip.get();
      grip.set(before ? { ...carried(before, by.get(), thing.limits), by: by.get(), x: px, y: py } : takenAt(seenAt(thing), thing.limits, by.get(), px, py));
      count.set(touching);
    };
    const follow = (thing: Held): void => {
      'worklet';
      const from = grip.get();
      if (!from) return;
      if (!moved.get()) {
        moved.set(true);
        scheduleOnRN(move, thing.key);
      }
      const { seen } = carried(from, by.get(), thing.limits);
      if (!thing.limits.turn && seen.turn !== thing.turn.get() && seen.turn % 90 === 0) scheduleOnRN(straight);
      show(thing, seen);
    };

    const pan = Gesture.Pan()
      .minDistance(0)
      .averageTouches(true)
      .onUpdate((e) => {
        const thing = held.get();
        if (!thing) return;
        movedAt.set(Date.now());
        if (!grip.get()) grasp(thing, e.x - e.translationX, e.y - e.translationY, e.numberOfPointers);
        by.set({ ...by.get(), x: e.translationX / scale, y: e.translationY / scale });
        if (moved.get() || e.numberOfPointers > 1 || Math.hypot(e.translationX, e.translationY) >= tapReach) follow(thing);
        if (count.get() !== e.numberOfPointers) grasp(thing, e.x, e.y, e.numberOfPointers);
        // Only one finger can put a thing in the bin: two are at work on its size.
        const binned = moved.get() && e.numberOfPointers === 1 && Math.hypot(e.x - binX, e.y - binY) < binReach;
        if (binned === thing.over.get()) return;
        thing.over.set(binned);
        scheduleOnRN(over, binned);
      })
      .onFinalize((e) => {
        const thing = held.get();
        if (!thing) return;
        held.set(null);
        grip.set(null);
        by.set(STILL);
        // It stays as it is over the bin until the app has taken it away.
        if (thing.over.get()) {
          scheduleOnRN(away, thing.key);
          return;
        }
        const to = release(thing, moved.get(), letGo(e.velocityX, movedAt.get()) / scale, letGo(e.velocityY, movedAt.get()) / scale);
        scheduleOnRN(put, thing.key, to, thing.puts.get());
      });

    // Each counts from where its fingers are when it starts, also a second time in one touch.
    const pinch = Gesture.Pinch()
      .onStart((e) => {
        const thing = held.get();
        if (!thing) return;
        grasp(thing, e.focalX, e.focalY, 2);
        by.set({ ...by.get(), scale: 1 });
        grip.set({ ...grip.get()!, by: by.get() });
      })
      .onUpdate((e) => {
        const thing = held.get();
        if (!thing) return;
        by.set({ ...by.get(), scale: e.scale });
        follow(thing);
      });
    const rotation = Gesture.Rotation()
      .onStart((e) => {
        const thing = held.get();
        if (!thing) return;
        grasp(thing, e.anchorX, e.anchorY, 2);
        by.set({ ...by.get(), turn: 0 });
        grip.set({ ...grip.get()!, by: by.get() });
      })
      .onUpdate((e) => {
        const thing = held.get();
        if (!thing) return;
        by.set({ ...by.get(), turn: (e.rotation * 180) / Math.PI });
        follow(thing);
      });
    if (overhang) for (const one of [pan, pinch, rotation]) one.hitSlop(overhang);
    return { fingers: Gesture.Simultaneous(pan, pinch, rotation), each: [pan, pinch, rotation] as const };
  }, [scale, left, top, tapReach, binX, binY, binReach, overhang, held, moved, grip, by, count, movedAt, move, over, straight, away, put]);

  const net = useAnimatedProps(() => ({ pointerEvents: held.get() ? ('auto' as const) : ('box-none' as const) }));
  const aside = useAnimatedProps(() => ({ pointerEvents: held.get() ? ('none' as const) : ('box-none' as const) }));
  return { fingers, net, aside, held, pulled, taken, moved, each, heard, take, put, pull };
}

/**
 * One thing on a surface (`holding`): where it is seen, and what tells that a finger landed on it, for the view that shows
 * it. It goes where the app puts it (`pose`) unless a finger has it. `onTap` is a touch for a moment that did not move.
 * `limits` and `reach` are the same ones for as long as they say the same.
 */
export function useHeld(
  { held, pulled, taken, moved, each, heard, take }: Holding,
  { key, pose, limits, tapReach, reach, onTap }: { key: number; pose: Pose; limits: Limits; tapReach?: number; reach?: HitSlop; onTap?: () => void },
): { thing: Held; touch: TapGesture; from: number } {
  const { x: toX, y: toY, size: toSize, turn: toTurn } = pose;
  /** The size it is moved at from start to end, whatever size it is drawn at. */
  const [from] = useState(toSize);
  const x = useSharedValue(toX);
  const y = useSharedValue(toY);
  const size = useSharedValue(toSize);
  const turn = useSharedValue(toTurn);
  const over = useSharedValue(false);
  const rest = useSharedValue<Pose>(pose);
  const puts = useSharedValue(0);
  const thing = useMemo<Held>(() => ({ key, limits, x, y, size, turn, over, rest, puts }), [key, limits, x, y, size, turn, over, rest, puts]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      heard.current.delete(key);
      return;
    }
    const told = heard.current.get(key) ?? 0;
    scheduleOnUI(() => {
      'worklet';
      if (puts.get() !== told) return;
      rest.set({ x: toX, y: toY, size: toSize, turn: toTurn });
      if (held.get()?.key === key) return;
      x.set(settle(toX));
      y.set(settle(toY));
      size.set(settle(toSize));
      turn.set(settle(shortWay(toTurn, turn.get())));
    });
  }, [key, toX, toY, toSize, toTurn, held, heard, x, y, size, turn, rest, puts]);

  const tap = useSteady(() => onTap?.());
  const touch = useMemo(() => {
    const one = Gesture.Tap()
      .maxDuration(TAP_MS)
      .simultaneousWithExternalGesture(...each)
      .onBegin(() => {
        // A second finger belongs to the thing already held.
        if (held.get() || pulled.get()) return;
        show(thing, seenAt(thing));
        moved.set(false);
        taken.set(key);
        held.set(thing);
        scheduleOnRN(take, key);
      })
      .onEnd(() => {
        if (taken.get() === key && !moved.get()) scheduleOnRN(tap);
      });
    if (tapReach) one.maxDistance(tapReach);
    if (reach) one.hitSlop(reach);
    return one;
  }, [key, thing, tapReach, reach, each, held, pulled, taken, moved, take, tap]);

  return { thing, touch, from };
}

/**
 * A handle at a thing's lower corner, on the side `across` says (1 right, -1 left): one finger pulls it to enlarge the thing
 * and turn it round its middle, as two would.
 */
export function useHandle({ held, pulled, take, put, pull: told }: Holding, thing: Held, { scale, across, reach }: { scale: number; across: 1 | -1; reach?: HitSlop }): PanGesture {
  const grip = useSharedValue<Grip | null>(null);
  /** Where the corner was from the thing's middle, in points. */
  const corner = useSharedValue({ x: 0, y: 0 });
  return useMemo(() => {
    const pull = Gesture.Pan()
      .minDistance(0)
      .averageTouches(true)
      .onBegin(() => {
        if (held.get()) return;
        pulled.set(true);
        scheduleOnRN(take, thing.key);
      })
      .onUpdate((e) => {
        if (!pulled.get()) return;
        if (!grip.get()) {
          const seen = seenAt(thing);
          show(thing, seen);
          grip.set(takenAt(seen, thing.limits, STILL, seen.x, seen.y));
          scheduleOnRN(told, thing.key, true);
          const half = (seen.size * scale) / 2;
          const round = (seen.turn * Math.PI) / 180;
          corner.set({ x: half * (across * Math.cos(round) - Math.sin(round)), y: half * (across * Math.sin(round) + Math.cos(round)) });
        }
        const at = corner.get();
        const [px, py] = [at.x + e.translationX, at.y + e.translationY];
        const round = ((Math.atan2(py, px) - Math.atan2(at.y, at.x)) * 180) / Math.PI;
        const by = { ...STILL, scale: Math.hypot(px, py) / Math.hypot(at.x, at.y), turn: shortWay(round, 0) };
        show(thing, carried(grip.get()!, by, thing.limits).seen);
      })
      .onFinalize(() => {
        if (!pulled.get()) return;
        pulled.set(false);
        const to = release(thing, grip.get() !== null, 0, 0);
        grip.set(null);
        scheduleOnRN(told, thing.key, false);
        scheduleOnRN(put, thing.key, to, thing.puts.get());
      });
    if (reach) pull.hitSlop(reach);
    return pull;
  }, [thing, scale, across, reach, held, pulled, grip, corner, take, put, told]);
}
