/**
 * The phone's gesture engine for component tests. A gesture is described exactly as on the phone, and a drag, pinch, tap
 * or hold played with mouse or touch events (`fireEvent`) is recognised by the same offsets and calls the same handlers,
 * at once. An inner gesture that has the finger keeps it from the ones around it, a press under a drag is let go of, and
 * the click a browser sends after a drag is swallowed, as the phone does. Every test gets this in place of the engine.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { releaseVelocity, type DragSample } from '@kurda/shared';

type Kind = 'Pan' | 'Pinch' | 'Tap' | 'LongPress' | 'Native' | 'Manual' | 'Rotation';
type Range = number | readonly [number, number];
interface Recogniser {
  kind: Kind;
  set: Record<string, unknown[]>;
  on: Record<string, ((...args: unknown[]) => void) | undefined>;
  /** Those allowed to have the finger at the same time. */
  with: Recogniser[];
}
interface Group {
  all: Recogniser[];
}

/** Any setting or handler can be chained, as on the phone; a handler's name starts with "on". */
function recogniser(kind: Kind): Recogniser {
  const self: Recogniser = { kind, set: {}, on: {}, with: [] };
  const chained: Recogniser = new Proxy(self, {
    get(target, name: string) {
      if (name in target) return target[name as keyof Recogniser];
      return (...args: unknown[]) => {
        if (/^on[A-Z]/.test(name)) target.on[name] = args[0] as () => void;
        else target.set[name] = args;
        return chained;
      };
    },
  });
  return chained;
}
const members = (g: Recogniser | Group): Recogniser[] => ('all' in g ? g.all : [g]);
const group = (...gestures: (Recogniser | Group)[]): Group => ({ all: gestures.flatMap(members) });

export const Gesture = {
  Pan: () => recogniser('Pan'),
  Pinch: () => recogniser('Pinch'),
  Tap: () => recogniser('Tap'),
  LongPress: () => recogniser('LongPress'),
  Rotation: () => recogniser('Rotation'),
  Native: () => recogniser('Native'),
  Manual: () => recogniser('Manual'),
  Race: group,
  Exclusive: group,
  Simultaneous: (...gestures: (Recogniser | Group)[]): Group => {
    const all = gestures.flatMap(members);
    for (const one of all) one.with.push(...all.filter((other) => other !== one));
    return { all };
  },
};

/** When each was last tapped, and how many taps in a row that made. */
const tapped = new WeakMap<Recogniser, { at: number; n: number }>();

/** Who has the finger now, and everyone following it. */
const holding = new Set<Recogniser>();
const following = new Map<Recogniser, { cancel: () => void }>();
let swallow = false;
const onceClick = (e: Event): void => {
  if (!swallow) return;
  swallow = false;
  e.stopPropagation();
  e.preventDefault();
};

interface Point {
  x: number;
  y: number;
}
const pointsOf = (e: MouseEvent | TouchEvent): Point[] =>
  'touches' in e ? Array.from(e.touches, (t) => ({ x: t.pageX ?? t.clientX, y: t.pageY ?? t.clientY })) : [{ x: e.clientX, y: e.clientY }];
const middle = (points: readonly Point[]): Point => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / Math.max(1, points.length),
  y: points.reduce((sum, p) => sum + p.y, 0) / Math.max(1, points.length),
});
const apart = ([a, b]: readonly Point[]): number => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);
/** Which way the second finger lies from the first, in radians. */
const facing = ([a, b]: readonly Point[]): number => (a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0);
/** An angle's change, the short way round. */
const roundTo = (d: number): number => (d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d);
const past = (range: Range | undefined, d: number): boolean =>
  range !== undefined && (typeof range === 'number' ? (range < 0 ? d < range : d > range) : d < range[0] || d > range[1]);

/** Follows one recogniser through one touch. */
function follow(one: Recogniser, first: Point[], box: HTMLElement) {
  const setting = <T,>(name: string): T | undefined => one.set[name]?.[0] as T | undefined;
  let state: 'maybe' | 'active' | 'over' = 'maybe';
  let from = middle(first);
  let spread = apart(first);
  let turned = facing(first);
  let count = first.length;
  let points = first;
  const xs: DragSample[] = [];
  const ys: DragSample[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const place = box.firstElementChild?.getBoundingClientRect() ?? { left: 0, top: 0 };

  const event = (): Record<string, unknown> => {
    const at = middle(points);
    const now = Date.now();
    const x = at.x - place.left;
    const y = at.y - place.top;
    return {
      absoluteX: at.x,
      absoluteY: at.y,
      x,
      y,
      focalX: x,
      focalY: y,
      anchorX: x,
      anchorY: y,
      rotation: points.length > 1 ? roundTo(facing(points) - turned) : 0,
      translationX: at.x - from.x,
      translationY: at.y - from.y,
      velocityX: releaseVelocity(xs, now),
      velocityY: releaseVelocity(ys, now),
      scale: spread > 0 && points.length > 1 ? apart(points) / spread : 1,
      velocity: 0,
      numberOfPointers: points.length,
    };
  };
  const note = (): void => {
    const at = middle(points);
    xs.push({ time: Date.now(), position: at.x });
    ys.push({ time: Date.now(), position: at.y });
  };
  const beside = (other: Recogniser): boolean =>
    other === one ||
    one.with.includes(other) ||
    ((one.set.simultaneousWithExternalGesture ?? []) as Recogniser[]).includes(other) ||
    ((other.set.simultaneousWithExternalGesture ?? []) as Recogniser[]).includes(one);
  const start = (): void => {
    if (state !== 'maybe') return;
    if (![...holding].every(beside)) return fail();
    state = 'active';
    holding.add(one);
    for (const [other, its] of [...following]) if (!beside(other)) its.cancel();
    // The press under the finger is let go of, as the phone takes the touch away from it.
    if (one.kind !== 'Tap') box.firstElementChild?.dispatchEvent(new Event('dragstart', { bubbles: true }));
    one.on.onStart?.(event());
  };
  const stop = (success: boolean): void => {
    if (timer) clearTimeout(timer);
    if (state === 'over') return;
    const was = state;
    state = 'over';
    holding.delete(one);
    following.delete(one);
    if (was === 'active') {
      if (one.kind !== 'Tap') swallow = true;
      one.on.onEnd?.(event(), success);
    }
    one.on.onFinalize?.(event(), was === 'active' && success);
  };
  const fail = (): void => stop(false);
  /** A finger that lands is told to a gesture that asked, which may fail or start by itself then. */
  const landed = (fresh: number): void => {
    if (state === 'over' || !one.on.onTouchesDown) return;
    const all = points.map((p, id) => ({ id, x: p.x - place.left, y: p.y - place.top, absoluteX: p.x, absoluteY: p.y }));
    one.on.onTouchesDown({ numberOfTouches: all.length, allTouches: all, changedTouches: all.slice(-fresh) }, { begin: () => undefined, activate: start, fail, end: () => stop(true) });
  };
  /** Fingers that move, lift or are taken away are told to a gesture that asked for them one by one. */
  const told = (name: 'onTouchesMove' | 'onTouchesUp' | 'onTouchesCancelled', down: Point[], those: Point[]): void => {
    if (state === 'over' || !one.on[name]) return;
    const each = (list: Point[]) => list.map((p, id) => ({ id, x: p.x - place.left, y: p.y - place.top, absoluteX: p.x, absoluteY: p.y }));
    one.on[name]({ numberOfTouches: down.length, allTouches: each(down), changedTouches: each(those) }, { begin: () => undefined, activate: start, fail, end: () => stop(true) });
  };

  note();
  following.set(one, { cancel: fail });
  one.on.onBegin?.(event());
  const rest = one.kind === 'LongPress' ? (setting<number>('minDuration') ?? 500) : setting<number>('activateAfterLongPress');
  if (rest !== undefined) timer = setTimeout(start, rest);
  // Held longer than a tap may be, it is none.
  const longest = one.kind === 'Tap' ? setting<number>('maxDuration') : undefined;
  if (longest !== undefined) timer = setTimeout(fail, longest);
  landed(first.length);

  return {
    fingers(next: Point[]): void {
      const was = event();
      const lifted = points.slice(next.length);
      points = next;
      if (lifted.length > 0) told('onTouchesUp', next, lifted);
      if (one.kind === 'Pan' && state === 'maybe' && next.length > (setting<number>('maxPointers') ?? 10)) return fail();
      if ((one.kind === 'Pinch' || one.kind === 'Rotation') && state === 'active' && next.length < 2) return stop(true);
      // Another finger landing or lifting must not read as a jump.
      if (next.length !== count) {
        const at = middle(next);
        const fresh = next.length - count;
        count = next.length;
        if (state === 'active' && one.kind === 'Pan') from = { x: at.x - (was.translationX as number), y: at.y - (was.translationY as number) };
        else from = at;
        spread = apart(next);
        turned = facing(next);
        xs.length = 0;
        ys.length = 0;
        note();
        if (fresh > 0) landed(fresh);
      }
    },
    move(next: Point[]): void {
      if (state === 'over') return;
      points = next;
      note();
      told('onTouchesMove', next, next);
      const { translationX: dx, translationY: dy, scale } = event() as Record<string, number>;
      if (state === 'maybe') {
        const far = Math.hypot(dx!, dy!);
        if (one.kind === 'Pan') {
          if (next.length < (setting<number>('minPointers') ?? 1)) return;
          if (timer) return far > 10 ? fail() : undefined;
          if (past(setting<Range>('failOffsetX'), dx!) || past(setting<Range>('failOffsetY'), dy!)) return fail();
          const set = one.set.activeOffsetX ?? one.set.activeOffsetY;
          if (set ? past(setting<Range>('activeOffsetX'), dx!) || past(setting<Range>('activeOffsetY'), dy!) : far >= (setting<number>('minDistance') ?? 10)) start();
        } else if (one.kind === 'Pinch') {
          if (next.length > 1 && Math.abs(scale! - 1) > 0.01) start();
        } else if (one.kind === 'Rotation') {
          if (next.length > 1 && Math.abs(roundTo(facing(next) - turned)) > 0.01) start();
        } else if (one.kind === 'Tap' || one.kind === 'LongPress') {
          if (far > (setting<number>('maxDistance') ?? 10)) return fail();
        }
      }
      if ((state as string) === 'active') one.on.onUpdate?.(event());
    },
    up(where: Point[]): void {
      // Where it lifted, when the event says: a slow phone tells of that and not of every step before it.
      if (where.length === points.length && where.some((w) => w.x !== 0 || w.y !== 0)) points = where;
      note();
      told('onTouchesUp', [], points);
      if (one.kind === 'Tap' && state === 'maybe') {
        // A double tap is its second tap, soon after the first.
        const taps = setting<number>('numberOfTaps') ?? 1;
        const soon = Date.now() - (tapped.get(one)?.at ?? 0) < (setting<number>('maxDelay') ?? 200);
        const n = (soon ? tapped.get(one)!.n : 0) + 1;
        tapped.set(one, { at: Date.now(), n: n >= taps ? 0 : n });
        if (n >= taps) start();
      }
      stop(state === 'active');
    },
    cancel(): void {
      told('onTouchesCancelled', [], points);
      fail();
    },
  };
}

function listen(box: HTMLElement, gestures: () => Recogniser[]): () => void {
  let touch: ReturnType<typeof follow>[] = [];
  const down = (e: MouseEvent | TouchEvent): void => {
    swallow = false;
    if (touch.length > 0) return touch.forEach((one) => one.fingers(pointsOf(e)));
    touch = gestures()
      .filter((one) => one.set.enabled?.[0] !== false && one.kind !== 'Native')
      .map((one) => follow(one, pointsOf(e), box));
    for (const [type, on] of whole) document.addEventListener(type, on as EventListener);
  };
  const move = (e: MouseEvent | TouchEvent): void => touch.forEach((one) => one.move(pointsOf(e)));
  const over = (): void => {
    touch = [];
    for (const [type, on] of whole) document.removeEventListener(type, on as EventListener);
  };
  const up = (e: MouseEvent | TouchEvent): void => {
    if ('touches' in e && e.touches.length > 0) return touch.forEach((one) => one.fingers(pointsOf(e)));
    touch.forEach((one) => one.up(pointsOf(e)));
    over();
  };
  const cancel = (): void => {
    touch.forEach((one) => one.cancel());
    over();
  };
  const whole = [
    ['mousemove', move],
    ['touchmove', move],
    ['mouseup', up],
    ['touchend', up],
    ['touchcancel', cancel],
  ] as const;
  box.addEventListener('mousedown', down);
  box.addEventListener('touchstart', down);
  document.addEventListener('click', onceClick, true);
  return () => {
    cancel();
    swallow = false;
    box.removeEventListener('mousedown', down);
    box.removeEventListener('touchstart', down);
  };
}

export function GestureDetector({ gesture, children }: { gesture: Recogniser | Group; children: ReactNode }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(gesture);
  latest.current = gesture;
  useEffect(() => listen(box.current!, () => members(latest.current)), []);
  return (
    <div ref={box} style={{ display: 'contents' }}>
      {children}
    </div>
  );
}

export function GestureHandlerRootView(props: ViewProps): React.JSX.Element {
  return <View {...props} />;
}
