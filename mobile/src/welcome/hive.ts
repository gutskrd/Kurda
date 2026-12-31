/**
 * The welcome's bees in flight: where each one is and where it is heading, stepped once a frame by the layer that draws
 * them (Bees.tsx). A bee follows a track in time; a flight blends from where it is to a moving track along a gentle
 * arc, so it can be sent anywhere at any moment without a jump. Pure, so the flying can be tested without a screen.
 */

export interface Point {
  x: number;
  y: number;
}

/** Where something is at time `t`, in seconds. */
export type Track = (t: number) => Point;

/** Hovering about a point, in a slow figure of eight with a quick small bob, as a bee waits in the air. */
export function hover(cx: number, cy: number, rx: number, ry: number, w = 1, ph = 0): Track {
  return (t) => ({ x: cx + rx * Math.sin(w * t + ph), y: cy + ry * Math.sin(2 * w * t + ph * 1.3) + 1.6 * Math.sin(t * 9 + ph) });
}

/** A fixed point: off the screen, usually, to leave by. */
export function still(x: number, y: number): Track {
  return () => ({ x, y });
}

/** A cubic-bezier easing, for the flights' curves. */
export function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const at = (a: number, b: number, t: number): number => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let k = 0; k < 24; k++) {
      t = (lo + hi) / 2;
      if (at(x1, x2, t) < x) lo = t;
      else hi = t;
    }
    return at(y1, y2, t);
  };
}

/** Setting off gently and arriving gently. */
export const EASE_FLY = bezier(0.45, 0, 0.25, 1);
/** Speeding away, for leaving the screen. */
export const EASE_AWAY = bezier(0.5, 0, 0.8, 0.6);

/** How long a dot of a bee's trail lasts, in seconds, and how far apart the dots fall. */
export const TRAIL_LIFE = 1.1;
export const TRAIL_GAP = 7;

export interface Bee {
  id: number;
  x: number;
  y: number;
  /** Length from tail to head, in points. */
  L: number;
  /** Which way it faces, eased through side-on when it turns: 1 right, -1 left. */
  sx: number;
  face: 1 | -1;
  /** Pitch in radians: nose up as it climbs. */
  rot: number;
  alpha: number;
  /** Its own offset into the wing beat and the hover, so two bees never move as one. */
  phase: number;
  vx: number;
  vy: number;
  path: Track | null;
  /** A change of size under way: from, to, when it began and how long it takes, in seconds. */
  size: { from: number; to: number; t0: number; dur: number } | null;
  trail: { x: number; y: number; t: number }[];
  lastDrop: number;
}

export class Hive {
  bees: Bee[] = [];
  private last: number | null = null;
  private count = 0;
  private listeners = new Set<() => void>();
  private watchers = new Set<(t: number) => void>();

  constructor(private readonly clock: () => number = () => Date.now() / 1000) {}

  /** The time the flights run on, in seconds. */
  now(): number {
    return this.clock();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Hears every frame after the bees have moved, for something that goes with one (the acorn on its thread). */
  watch(watcher: (t: number) => void): () => void {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  }

  private changed(): void {
    for (const l of this.listeners) l();
  }

  add(x: number, y: number, L: number, phase = 0): Bee {
    const bee: Bee = { id: ++this.count, x, y, L, sx: 1, face: 1, rot: 0, alpha: 1, phase, vx: 0, vy: 0, path: null, size: null, trail: [], lastDrop: 0 };
    this.bees = [...this.bees, bee];
    this.changed();
    return bee;
  }

  remove(bee: Bee): void {
    this.bees = this.bees.filter((b) => b !== bee);
    this.changed();
  }

  clear(): void {
    this.bees = [];
    this.changed();
  }

  /** Puts a bee somewhere at once, its trail forgotten, as when it comes back on from another side. */
  place(bee: Bee, x: number, y: number, L = bee.L): void {
    bee.x = x;
    bee.y = y;
    bee.L = L;
    bee.vx = 0;
    bee.vy = 0;
    bee.path = null;
    bee.trail = [];
    this.changed();
  }

  /** Sends `bee` to `target` over `ms`, bowing `bow` points to one side on the way; resolves as it arrives. */
  flyTo(bee: Bee, target: Track, ms: number, bow = 50, ease: (u: number) => number = EASE_FLY): Promise<void> {
    const t0 = this.clock();
    const from = { x: bee.x, y: bee.y };
    const dur = Math.max(0.001, ms / 1000);
    bee.path = (t) => {
      const u = Math.min(1, (t - t0) / dur);
      const e = ease(u);
      const p = target(t);
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      const bend = Math.sin(Math.PI * e) * bow;
      return { x: from.x + dx * e + (-dy / d) * bend, y: from.y + dy * e + (dx / d) * bend };
    };
    return new Promise((done) => setTimeout(done, ms));
  }

  /** Grows or shrinks `bee` to `L` long over `ms`, as it comes nearer or goes further off. */
  sizeTo(bee: Bee, L: number, ms: number): void {
    bee.size = { from: bee.L, to: L, t0: this.clock(), dur: Math.max(0.001, ms / 1000) };
  }

  /** One frame: every bee moves along its path, turns to face the way it flies, pitches with the climb, and drops trail. */
  step(t: number): void {
    const dt = Math.max(1e-3, this.last === null ? 1 / 60 : t - this.last);
    this.last = t;
    for (const b of this.bees) {
      if (b.size) {
        const u = Math.min(1, (t - b.size.t0) / b.size.dur);
        b.L = b.size.from + (b.size.to - b.size.from) * EASE_FLY(u);
        if (u >= 1) b.size = null;
      }
      if (b.path) {
        const p = b.path(t);
        const vx = (p.x - b.x) / dt;
        const vy = (p.y - b.y) / dt;
        const k = Math.min(1, dt * 10);
        b.vx += (vx - b.vx) * k;
        b.vy += (vy - b.vy) * k;
        b.x = p.x;
        b.y = p.y;
      }
      if (Math.abs(b.vx) > 25) b.face = b.vx > 0 ? 1 : -1;
      b.sx += (b.face - b.sx) * Math.min(1, dt * 9);
      b.rot += (Math.max(-0.42, Math.min(0.42, b.vy / 520)) - b.rot) * Math.min(1, dt * 8);
      if (t - b.lastDrop > 0.03) {
        b.trail.push({ x: b.x, y: b.y + b.L * 0.1, t });
        b.lastDrop = t;
      }
      b.trail = b.trail.filter((p) => t - p.t < TRAIL_LIFE);
    }
    for (const w of this.watchers) w(t);
  }

  /** The dots of a bee's trail to draw now, newest first, spaced along its flight, each with how faded it is. */
  dots(bee: Bee, t: number, most: number): { x: number; y: number; fade: number }[] {
    const out: { x: number; y: number; fade: number }[] = [];
    let acc = 0;
    for (let i = bee.trail.length - 1; i > 0 && out.length < most; i--) {
      const p = bee.trail[i]!;
      const q = bee.trail[i - 1]!;
      acc += Math.hypot(p.x - q.x, p.y - q.y);
      if (acc < TRAIL_GAP) continue;
      acc = 0;
      const age = (t - q.t) / TRAIL_LIFE;
      if (age < 0.06) continue;
      out.push({ x: q.x, y: q.y, fade: 1 - age });
    }
    return out;
  }
}
