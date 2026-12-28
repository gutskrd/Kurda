/**
 * The phone's motion engine for component tests, which have no second thread to run it on. A shared value is a plain
 * box that tells every moving view when it changes, and an animation is over at once: the value is where it was going
 * and its callback has run. What the app decides on a drag is the same code as on the phone. Every test gets this in
 * place of the engine (setup.ts).
 */
import { createElement, forwardRef, useEffect, useReducer, useRef, useState, type ComponentType } from 'react';
import { Image, View } from 'react-native';
import { project } from '@kurda/shared';
import { ScrollView } from '../theme/Scroll';

type Done = (finished?: boolean, current?: unknown) => void;
/** Where an animation ends, and what is told then. */
class Move {
  constructor(
    readonly to: (from: number) => unknown,
    readonly done?: Done,
  ) {}
}

const watching = new Set<() => void>();
const changed = (): void => {
  for (const tell of [...watching]) tell();
};

export class Shared<T> {
  constructor(private now: T) {}
  get value(): T {
    return this.now;
  }
  set value(next: T) {
    this.set(next);
  }
  get(): T {
    return this.now;
  }
  set(next: T | ((now: T) => T)): void {
    const to: unknown = typeof next === 'function' ? (next as (now: T) => T)(this.now) : next;
    if (to instanceof Move) {
      this.now = to.to(this.now as number) as T;
      changed();
      to.done?.(true);
      return;
    }
    if (Object.is(this.now, to)) return;
    this.now = to as T;
    changed();
  }
  modify(change: (now: T) => T): void {
    this.now = change(this.now);
    changed();
  }
}

export const makeMutable = <T,>(first: T): Shared<T> => new Shared(first);
export const useSharedValue = <T,>(first: T): Shared<T> => useState(() => new Shared(first))[0];
export const isSharedValue = (v: unknown): boolean => v instanceof Shared;

/** Worked out again each time it is asked for. */
export function useDerivedValue<T>(work: () => T): { readonly value: T; get: () => T } {
  const latest = useRef(work);
  latest.current = work;
  return useState(() => ({
    get value() {
      return latest.current();
    },
    get: () => latest.current(),
  }))[0];
}

/** There are no frames here: what flows on the phone is where it was going at once. */
export const useFrameCallback = (): { setActive: (on: boolean) => void; isActive: boolean } => useState(() => ({ setActive: () => undefined, isActive: false }))[0];

/** Renders again whenever any shared value changes, for a stand-in that shows them itself. */
export function useSharedChanges(): void {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    watching.add(again);
    return () => void watching.delete(again);
  }, []);
}

export function useAnimatedReaction<T>(prepare: () => T, react: (now: T, before: T | null) => void): void {
  const latest = useRef({ prepare, react });
  latest.current = { prepare, react };
  useEffect(() => {
    let before: T | null = null;
    const look = (): void => {
      const now = latest.current.prepare();
      if (Object.is(now, before)) return;
      const was = before;
      before = now;
      latest.current.react(now, was);
    };
    look();
    watching.add(look);
    return () => void watching.delete(look);
  }, []);
}

/** A page scrolls where it is told to; how far a finger has it is not followed. */
export const useAnimatedRef = <T,>(): { current: T | null } => useRef<T | null>(null);
export const useScrollOffset = (): Shared<number> => useSharedValue(0);
export const scrollTo = (ref: { current: { scrollTo?: (to: { x: number; y: number; animated: boolean }) => void } | null }, x: number, y: number, animated: boolean): void =>
  ref.current?.scrollTo?.({ x, y, animated });

class Live {
  constructor(readonly work: () => Record<string, unknown>) {}
}
export const useAnimatedStyle = (work: () => Record<string, unknown>): Live => new Live(work);
export const useAnimatedProps = useAnimatedStyle;

const isLive = (style: unknown): boolean => style instanceof Live || (Array.isArray(style) && style.some(isLive));
const drawn = (style: unknown): unknown => (style instanceof Live ? style.work() : Array.isArray(style) ? style.map(drawn) : style);

type Props = { style?: unknown; animatedProps?: unknown; [prop: string]: unknown };

export function createAnimatedComponent(Component: ComponentType<Props>): ComponentType<Props> {
  return forwardRef<unknown, Props>(function Moving({ style, animatedProps, ...rest }, ref) {
    const [, again] = useReducer((n: number) => n + 1, 0);
    const moves = isLive(style) || isLive(animatedProps);
    useEffect(() => {
      if (!moves) return;
      watching.add(again);
      return () => void watching.delete(again);
    }, [moves]);
    return createElement(Component, { ...rest, ...(drawn(animatedProps) as object | undefined), style: drawn(style), ref });
  }) as unknown as ComponentType<Props>;
}

const Animated = {
  View: createAnimatedComponent(View as unknown as ComponentType<Props>),
  Image: createAnimatedComponent(Image as unknown as ComponentType<Props>),
  ScrollView: createAnimatedComponent(ScrollView as unknown as ComponentType<Props>),
  createAnimatedComponent,
};
export default Animated;

const end = (to: unknown, from: number): unknown => (to instanceof Move ? to.to(from) : to);

export const withTiming = (to: unknown, _config?: unknown, done?: Done): unknown => new Move(() => to, done);
export const withSpring = withTiming;
export const withDelay = (_ms: number, move: unknown): unknown => move;
export const withSequence = (...moves: unknown[]): unknown =>
  new Move(
    (from) => moves.reduce<unknown>((at, move) => end(move, at as number), from),
    () => moves.forEach((move) => move instanceof Move && move.done?.(true)),
  );
/** Once round, then still: a test looks at where it rests. */
export const withRepeat = (move: unknown): unknown => move;
export function withDecay({ velocity = 0, deceleration, clamp }: { velocity?: number; deceleration?: number; clamp?: [number, number] }, done?: Done): unknown {
  return new Move((from) => {
    const to = from + project(velocity, deceleration);
    return clamp ? Math.min(clamp[1], Math.max(clamp[0], to)) : to;
  }, done);
}
export const cancelAnimation = (): void => undefined;

export const Extrapolation = { IDENTITY: 'identity', CLAMP: 'clamp', EXTEND: 'extend' } as const;
export const ReduceMotion = { System: 'system', Always: 'always', Never: 'never' } as const;

/** Between two colours a test sees only where the movement ends. */
export const interpolateColor = (x: number, from: readonly number[], to: readonly string[]): string => to[from.findIndex((at) => x <= at)] ?? to[to.length - 1]!;
export function interpolate(x: number, from: readonly number[], to: readonly number[], outside?: string): number {
  let i = 1;
  while (i < from.length - 1 && x > from[i]!) i += 1;
  // A test page has no size, so a range over it may be empty.
  const at = (x - from[i - 1]!) / (from[i]! - from[i - 1]! || 1);
  const k = outside === Extrapolation.CLAMP ? Math.min(1, Math.max(0, at)) : at;
  return to[i - 1]! + (to[i]! - to[i - 1]!) * k;
}

const still = (t: number): number => t;
export const Easing = {
  linear: still,
  ease: still,
  quad: still,
  cubic: still,
  sin: still,
  bezier: () => still,
  in: () => still,
  out: () => still,
  inOut: () => still,
  back: () => still,
};

/** A view that would move over to its new place is simply there. */
export const LinearTransition = { duration: () => LinearTransition, easing: () => LinearTransition };
export const runOnJS = <F extends (...args: never[]) => unknown>(work: F): F => work;
export const runOnUI = runOnJS;

/** Every test's motion is already over at once. */
export const ReducedMotionConfig = (): null => null;
