import { useEffect, useMemo, useState } from 'react';
import { Gesture, type LegacyManualGesture as ManualGesture, type TouchData } from 'react-native-gesture-handler';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { neatShape, pressMark } from '@kurda/shared';
import { useSteady } from '../theme/useSteady';
import { beginLine, endLine, followTo, goneBy, gripped, heldIn, type Grip, type Line, type Pen, type Stage, type View } from './drawKit';
import { startGrowing, type Growing } from './growing';
import type { Coat } from './ink';

/**
 * The hand on the drawing page (DrawPage.tsx). The phone's own thread follows the finger and lengthens its line (`lines`,
 * painted by DrawCanvas.tsx), so the paint keeps up with it while the app is busy; the app is handed the line once, as the
 * finger lifts. A line whose finger stays still at its end is made neat (shared neat-shapes.ts).
 *
 * Two fingers move the sheet and bring it closer; two that only tap undo, and three redo. A hand resting on the glass is
 * told from them by having come first, and by whether it moves.
 */

/** A line under a finger, or on its way to the drawing, with its place among all drawn on this page. */
export interface LiveLine {
  n: number;
  line: Line;
  coats: Coat[];
  /** What of it is laid already while the finger lengthens it; null once it is finished. */
  grown: Growing | null;
  /** Made neat, so the finger holds a finished line. */
  neat: boolean;
  /** An eraser's line as what others drew is held to, where several draw on the sheet. */
  mask: Coat[];
}

export interface InHand {
  /** What the finger draws with, or null for the bucket and for a finger that only moves the sheet. */
  pen: Pen | null;
  coats: Coat[];
  mask: Coat[];
  moves: boolean;
  /** Points to a page unit with the sheet whole, how deep the sheet is, and the room it is shown in. */
  scale: number;
  length: number;
  stage: Stage;
  /** How many more points and strokes the drawing can take. */
  room: number;
  strokes: number;
  /** How far the touch reaches over the stage at each side, in points. */
  beside: number;
}

/** A line as it is handed to the app: what it was drawn with, and how close the sheet was. */
export interface Drawn {
  points: number[];
  press?: string;
  scale: number;
  neat: boolean;
}

interface Seen {
  id: number;
  x: number;
  y: number;
}
interface Touching {
  /** The finger that draws, where it came down, and when. */
  id: number;
  at: Seen;
  since: number;
  /** Where each finger was last seen, and the most there have been. */
  seen: Seen[];
  most: number;
  /** Two fingers have the sheet: how they held it and where it lay when they took it, and how far they have moved it. */
  grip: { was: Grip; from: View; fingers: number } | null;
  moved: number;
  /** Nothing more comes of this touch. */
  over: boolean;
  /** The place the finger has stayed near, and since when. */
  rests: { x: number; y: number; since: number };
}

/** How far a finger may move and still count as resting, in points. */
const STILL = 2;
/** A second finger this soon after the first, in milliseconds, means to move the sheet, unless the line has gone this far. */
const TOGETHER = 350;
const SURE = 14;
/** Fingers up again this soon, having moved less than this, were a tap. */
const TAP = 320;
const TAP_MOVES = 10;
/** A finger that stays within this many points for so long holds its line to be made neat, once the line is this long. */
const RESTS = 4;
const HOLD = 520;
const HOLDS_FROM = 36;
/** A line the phone cut off this short, in points, was the start of its own swipe from the screen's edge. */
const CUT = 60;

const seenOf = (touches: readonly TouchData[]): Seen[] => {
  'worklet';
  return touches.map(({ id, x, y }) => ({ id, x, y }));
};
const gripOf = (touches: readonly TouchData[]): Grip => {
  'worklet';
  const [a, b] = [touches[0]!, touches[1] ?? touches[0]!];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
};

export function useHand(
  /** Null while nothing may be drawn. */
  now: InHand | null,
  news: {
    /** A finished line, with its number among those drawn here. */
    onStroke: (line: Drawn, pen: Pen, n: number) => void;
    /** The bucket is tipped out here, or a finger that only moves the sheet tapped it, in page units. */
    onPour: (x: number, y: number) => void;
    onUndo: () => void;
    onRedo: () => void;
    /** A line was made neat under the finger. */
    onNeat: () => void;
    /** The phone took the finger for something of its own, as Android does for a swipe from the edge. */
    onTaken: () => void;
  },
): { gesture: ManualGesture; lines: SharedValue<LiveLine[]>; view: SharedValue<View>; moving: SharedValue<boolean>; first: number } {
  const inHand = useSharedValue<InHand | null>(null);
  const touching = useSharedValue<Touching | null>(null);
  const lines = useSharedValue<LiveLine[]>([]);
  const view = useSharedValue<View>({ zoom: 1, x: 0, y: 0 });
  const moving = useSharedValue(false);
  /** The number of the line under the finger, or of the next. */
  const next = useSharedValue(0);
  /** How many lines the app has been handed; those after are still `lines`. */
  const [first, setFirst] = useState(0);

  useEffect(() => {
    scheduleOnUI(() => {
      'worklet';
      inHand.set(now);
      if (!now) {
        touching.set(null);
        return;
      }
      if (!moving.get()) view.set(heldIn(view.get(), now.stage, now.scale, now.length));
    });
  }, [now, inHand, touching, view, moving]);
  // A line handed over is dropped here once the drawing has it.
  useEffect(() => {
    scheduleOnUI(() => {
      'worklet';
      if (lines.get().some((one) => one.n < first)) lines.set(lines.get().filter((one) => one.n >= first));
    });
  }, [first, lines]);

  const drawn = useSteady((line: Drawn, pen: Pen, n: number) => {
    news.onStroke(line, pen, n);
    setFirst(n + 1);
  });
  const pour = useSteady((x: number, y: number) => news.onPour(x, y));
  const undo = useSteady(() => news.onUndo());
  const redo = useSteady(() => news.onRedo());
  const taken = useSteady(() => news.onTaken());
  const neaten = useSteady((points: number[], n: number) => {
    const neat = neatShape(points);
    if (!neat) return;
    news.onNeat();
    scheduleOnUI(() => {
      'worklet';
      if (next.get() !== n || !touching.get()) return;
      lines.modify((all) => {
        'worklet';
        for (const one of all) {
          if (one.n !== n) continue;
          one.neat = true;
          one.grown = null;
          one.line.points = [...neat.points];
          if (one.line.press !== undefined) one.line.press = pressMark(1).repeat(neat.points.length / 2);
          // The line is finished, so the finger that holds it adds nothing to it.
          one.line.most = 0;
        }
        return all;
      });
    });
  });

  const gesture = useMemo(() => {
    const underFinger = (): LiveLine | undefined => {
      'worklet';
      return lines.get().find((one) => one.n === next.get());
    };
    const letGoOfLine = (): void => {
      'worklet';
      if (underFinger()) lines.set(lines.get().filter((one) => one.n < next.get()));
    };
    /** Begins at a finger, with a line of its own if the drawing has room for one. */
    const begin = (touch: TouchData, touches: readonly TouchData[], at: number, most: number): void => {
      'worklet';
      const has = inHand.get();
      if (!has) return;
      letGoOfLine();
      const { id, x, y } = touch;
      const grip = has.moves ? { was: { x, y, apart: 0 }, from: view.get(), fingers: 1 } : null;
      touching.set({ id, at: { id, x, y }, since: at, seen: seenOf(touches), most, grip, moved: 0, over: false, rests: { x, y, since: at } });
      if (!has.pen) return;
      const { zoom, x: left, y: top } = view.get();
      const scale = has.scale * zoom;
      const waiting = lines.get();
      const room = waiting.length < has.strokes ? has.room - waiting.reduce((sum, one) => sum + one.line.points.length / 2, 0) : 0;
      if (room < 2) return;
      lines.set([...waiting, { n: next.get(), coats: has.coats, mask: has.mask, grown: startGrowing(), neat: false, line: beginLine(has.pen, (x - left) / scale, (y - top) / scale, has.length, at, room) }]);
    };
    /** Looks each moment whether the finger has come to rest at the end of its line, as a still finger says nothing itself. */
    const watch = (n: number): void => {
      'worklet';
      const look = (): void => {
        const t = touching.get();
        const one = underFinger();
        const has = inHand.get();
        if (!t || t.over || t.grip || !one || !has || one.n !== n || one.neat || one.line.tool === 'eraser') return;
        if (Date.now() - t.rests.since <= HOLD) requestAnimationFrame(look);
        else if (goneBy(one.line, has.scale * view.get().zoom) > HOLDS_FROM) scheduleOnRN(neaten, [...one.line.points], n);
      };
      requestAnimationFrame(look);
    };
    const lift = (): void => {
      'worklet';
      const t = touching.get();
      const has = inHand.get();
      touching.set(null);
      moving.set(false);
      if (!t || !has) return;
      const tapped = Date.now() - t.since < TAP && t.moved < TAP_MOVES;
      if (t.over || t.grip) {
        letGoOfLine();
        if (tapped && t.most === 2) scheduleOnRN(undo);
        if (tapped && t.most === 3) scheduleOnRN(redo);
        if (!(tapped && t.most === 1 && has.moves)) return;
      }
      const { zoom, x: left, y: top } = view.get();
      const scale = has.scale * zoom;
      const last = t.seen.find((one) => one.id === t.id) ?? t.at;
      if (!has.pen) {
        if (Math.hypot(last.x - t.at.x, last.y - t.at.y) < TAP_MOVES * 2) scheduleOnRN(pour, (last.x - left) / scale, (last.y - top) / scale);
        return;
      }
      const one = underFinger();
      if (!one) return;
      const { line } = one;
      if (!one.neat) endLine(line, (last.x - left) / scale, (last.y - top) / scale, has.length, scale);
      one.grown = null;
      next.set(next.get() + 1);
      lines.modify((all) => {
        'worklet';
        return all;
      });
      const handed: Drawn = { points: [...line.points], press: line.press, scale, neat: one.neat };
      scheduleOnRN(drawn, handed, { tool: line.tool, color: has.pen.color, width: line.width }, one.n);
    };

    const cut = (): void => {
      'worklet';
      if (!touching.get()) return;
      const line = underFinger()?.line;
      const has = inHand.get();
      if (line && has && goneBy(line, has.scale * view.get().zoom) < CUT) letGoOfLine();
      lift();
      scheduleOnRN(taken);
    };

    /** Fingers by their places on the stage, which the touch reaches over at its sides. */
    const on = (touches: readonly TouchData[]): TouchData[] => {
      'worklet';
      const beside = inHand.get()?.beside ?? 0;
      return touches.map((touch) => ({ ...touch, x: touch.x - beside }));
    };

    return Gesture.Manual()
      .onTouchesDown((e, state) => {
        // Fingers that are all new are a new touch, whatever became of the last.
        const t = e.changedTouches.length < e.numberOfTouches ? touching.get() : null;
        const at = Date.now();
        if (!t) {
          state.activate();
          const touch = on(e.changedTouches)[0];
          if (!touch) return;
          if (e.numberOfTouches === 1) {
            begin(touch, on(e.allTouches), at, 1);
            watch(next.get());
            return;
          }
          // Fingers that land in the same moment have the sheet at once.
          const { id, x, y } = touch;
          const grip = { was: gripOf(on(e.allTouches)), from: view.get(), fingers: e.numberOfTouches };
          touching.set({ id, at: { id, x, y }, since: at, seen: seenOf(on(e.allTouches)), most: e.numberOfTouches, grip, moved: 0, over: false, rests: { x, y, since: at } });
          return;
        }
        const has = inHand.get();
        const line = underFinger()?.line;
        const sure = line !== undefined && has !== null && goneBy(line, has.scale * view.get().zoom) > SURE;
        // The sheet is taken by fingers that come together; one that comes later is the pen, or a hand put down to rest.
        const takes = !t.over && !t.grip && !sure && at - t.since < TOGETHER;
        touching.set({
          ...t,
          seen: seenOf(on(e.allTouches)),
          most: Math.max(t.most, e.numberOfTouches),
          grip: takes || t.grip ? { was: gripOf(on(e.allTouches)), from: view.get(), fingers: e.numberOfTouches } : null,
        });
        if (takes) letGoOfLine();
      })
      .onTouchesMove((e) => {
        const t = touching.get();
        const has = inHand.get();
        if (!t || !has || t.over) return;
        const touches = on(e.allTouches);
        const seen = seenOf(touches);
        if (t.grip) {
          if (touches.length < 2 && !has.moves) return;
          // With a finger more or less the sheet is held anew, so it does not jump.
          const grip = t.grip.fingers === touches.length ? t.grip : { was: gripOf(touches), from: view.get(), fingers: touches.length };
          const held = gripOf(touches);
          const moved = Math.max(t.moved, Math.hypot(held.x - grip.was.x, held.y - grip.was.y), Math.abs(held.apart - grip.was.apart));
          touching.set({ ...t, seen, grip, moved });
          if (moved < TAP_MOVES / 2) return;
          moving.set(true);
          view.set(heldIn(gripped(grip.from, grip.was, held), has.stage, has.scale, has.length));
          return;
        }
        const own = touches.find((touch) => touch.id === t.id);
        const one = underFinger();
        const { zoom, x: left, y: top } = view.get();
        const scale = has.scale * zoom;
        if (touches.length >= 2 && !(one && goneBy(one.line, scale) > SURE)) {
          // A hand came down to rest first: the finger that moves is the pen, and what the hand lay on is left alone.
          const other = touches.find((touch) => {
            const was = t.seen.find((before) => before.id === touch.id);
            return touch.id !== t.id && was !== undefined && Math.hypot(touch.x - was.x, touch.y - was.y) > STILL;
          });
          const was = t.seen.find((before) => before.id === t.id);
          if (other && (!own || !was || Math.hypot(own.x - was.x, own.y - was.y) <= STILL)) {
            begin(other, touches, Date.now(), t.most);
            watch(next.get());
            return;
          }
        }
        if (!own) return;
        const at = Date.now();
        const rests = Math.hypot(own.x - t.rests.x, own.y - t.rests.y) > RESTS ? { x: own.x, y: own.y, since: at } : t.rests;
        touching.set({ ...t, seen, rests });
        if (!one || one.neat) return;
        lines.modify((all) => {
          'worklet';
          for (const each of all) if (each.n === next.get()) followTo(each.line, (own.x - left) / scale, (own.y - top) / scale, has.length, scale, at);
          return all;
        });
      })
      .onTouchesUp((e, state) => {
        const t = touching.get();
        if (e.numberOfTouches > 0) {
          // The finger that drew is gone while a resting hand stays: its line is done, and nothing more comes of the hand.
          if (t && !t.grip && !t.over && !on(e.allTouches).some((touch) => touch.id === t.id)) {
            lift();
            touching.set({ ...t, over: true, most: 0 });
          }
          return;
        }
        lift();
        state.end();
      })
      .onTouchesCancelled(() => cut())
      .onFinalize((_e, ended) => (ended ? lift() : cut()));
  }, [inHand, touching, lines, view, moving, next, drawn, pour, undo, redo, taken, neaten]);

  return { gesture, lines, view, moving, first };
}
