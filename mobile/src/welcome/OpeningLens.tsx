/**
 * The opening's great bubble of glass (Glass.tsx) as the welcome opens: it rises from the knob over the name, bending
 * it, fills the screen, and later draws in to the bubble the words stand in, which then takes its place. Skia draws it
 * a frame at a time from the opening's values, so it follows them on the JavaScript side.
 */
import { useEffect, useState } from 'react';
import type { Animated } from 'react-native';
import { GlassLens } from './Glass';
import { seedOf } from './glassShader';
import type { Snapshot } from './glassTypes';

type Point = { x: number; y: number };
export type Box = readonly [number, number, number, number];

/** The knob's radius, where the bubble starts. */
const SMALL = 17;

/**
 * Where the bubble stands and how large it is at `k`: 0 at the knob, 1 when it holds the whole screen around `to`,
 * 2 when it has drawn in to `rest`, and off the screen before the opening. It darkens as it fills, to the dark glass
 * the words stand in.
 */
export function lensAt(k: number, from: Point, to: Point, far: number, rest: number): { x: number; y: number; radius: number; dark: number } {
  if (k < 0) return { x: -10_000, y: -10_000, radius: SMALL, dark: 0 };
  if (k <= 1) {
    return {
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * Math.min(1, k * 1.2),
      radius: SMALL + (far - SMALL) * k ** 1.15,
      dark: smooth(0.4, 1, k),
    };
  }
  const g = Math.min(1, k - 1);
  return { x: to.x, y: to.y, radius: far + (rest - far) * g, dark: 1 };
}

/** How large the bubble must grow around `at` to hold every corner of a `width` by `height` screen, with room over. */
export function farFrom(at: Point, width: number, height: number, least: number): number {
  const corner = Math.max(Math.hypot(at.x, at.y), Math.hypot(width - at.x, at.y), Math.hypot(at.x, height - at.y), Math.hypot(width - at.x, height - at.y));
  return Math.max(least, corner * 1.15);
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function OpeningLens({
  from,
  to,
  far,
  rest,
  lens,
  markOut,
  mark,
}: {
  from: Point;
  to: Point;
  far: number;
  rest: number;
  /** The bubble's way through the opening, 0 to 2 as in lensAt; driven on the JavaScript side. */
  lens: Animated.Value;
  /** The name fading and growing away, 0 to 1; driven on the JavaScript side. */
  markOut: Animated.Value;
  /** The name's picture and where it stands, when the bubble carries it. */
  mark: { picture: Snapshot; at: Box } | null;
}): React.JSX.Element {
  const [now, setNow] = useState({ k: -1, out: 0 });
  useEffect(() => {
    const seen = { k: -1, out: 0 };
    let frame = 0;
    const show = (): void => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          setNow({ ...seen });
        });
      }
    };
    const a = lens.addListener(({ value }) => {
      seen.k = value;
      show();
    });
    const b = markOut.addListener(({ value }) => {
      seen.out = value;
      show();
    });
    return () => {
      lens.removeListener(a);
      markOut.removeListener(b);
      cancelAnimationFrame(frame);
    };
  }, [lens, markOut]);
  const at = lensAt(now.k, from, to, far, rest);
  return (
    <GlassLens
      x={at.x}
      y={at.y}
      radius={at.radius}
      seed={seedOf(undefined)}
      dark={at.dark}
      mark={mark ? { picture: mark.picture, at: mark.at, opacity: 1 - now.out, grow: 1 + 0.12 * now.out } : null}
    />
  );
}
