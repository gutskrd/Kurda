import { useEffect, useMemo, useState } from 'react';
import { Gesture, type ManualGesture, type TouchData } from 'react-native-gesture-handler';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import type { PaperStroke } from '@kurda/shared';
import { useSteady } from '../theme/useSteady';
import { RUB_STILL, drawTo, finishedStroke, hasMoved, startLine, type Pen, type PenLine } from './paperKit';

/**
 * The finger on the paper, drawing or rubbing out (PaperDesk.tsx). The phone's own thread follows it and lengthens its line
 * (`lines`, which PaperSheet.tsx `LiveLines` shows), so the ink keeps up with the finger while the app is busy; the app is
 * handed the stroke once, as the last finger lifts. What the eraser is on changes the drawing, so the app hears of its moves.
 *
 * Two fingers move the page instead, and a hand resting on the glass is told from them by whether it moves.
 */

/** A line in progress, with its place among all drawn at this desk. */
export interface LiveLine extends PenLine {
  n: number;
}

interface Hand {
  /** The finger that draws. */
  id: number;
  rubs: boolean;
  /** How far the eraser has gone, and where it is, in page units. */
  gone: number;
  x: number;
  y: number;
  /** Two fingers are moving the page, so this touch draws nothing; how high they were when it last moved. */
  page: boolean;
  height: number;
  /** Where each finger was last seen on the screen. */
  seen: { id: number; x: number; y: number }[];
}

export interface PenInHand {
  /** What the finger draws with, or null for the eraser. */
  pen: Pen | null;
  /** Points to one of the page's units, and how deep the page is. */
  scale: number;
  length: number;
  /** How many more points and strokes the letter can take. */
  room: number;
  strokes: number;
}

/** How far a finger may move and still count as resting, in points. */
const STILL = 2;

const spotsOf = (touches: readonly TouchData[]): Hand['seen'] => {
  'worklet';
  return touches.map(({ id, absoluteX, absoluteY }) => ({ id, x: absoluteX, y: absoluteY }));
};
const heightOf = (touches: readonly TouchData[]): number => {
  'worklet';
  return touches.reduce((sum, touch) => sum + touch.absoluteY, 0) / Math.max(1, touches.length);
};

export function usePen(
  /** Null while no pen is in hand. */
  now: PenInHand | null,
  news: {
    onStroke: (stroke: PaperStroke) => void;
    /** The page is to go this much further down, in points. */
    onPage: (dy: number) => void;
    /** The eraser touched down, moved on, lifted, or was no eraser but one of two fingers moving the page. */
    onRub: (x: number, y: number) => void;
    onRubTo: (x: number, y: number) => void;
    onRubbed: () => void;
    onRubOff: () => void;
  },
): { gesture: ManualGesture; lines: SharedValue<LiveLine[]>; first: number } {
  const inHand = useSharedValue<PenInHand | null>(null);
  const hand = useSharedValue<Hand | null>(null);
  const lines = useSharedValue<LiveLine[]>([]);
  /** The number of the line under the finger, or of the next. */
  const next = useSharedValue(0);
  /** How many lines the app has been handed; those after are still `lines`. */
  const [first, setFirst] = useState(0);

  const { scale = 1, length = 0, room = 0, strokes = 0 } = now ?? {};
  const { tool, color, width } = now?.pen ?? {};
  const held = now !== null;
  // A line handed over is dropped here once the drawing has it, and the room it took is counted in the same moment.
  useEffect(() => {
    const pen = tool && color && width ? { tool, color, width } : null;
    scheduleOnUI(() => {
      'worklet';
      inHand.set(held ? { pen, scale: scale || 1, length, room, strokes } : null);
      if (!held) hand.set(null);
      lines.set(lines.get().filter((line) => line.n >= first && (held || line.n < next.get())));
    });
  }, [held, tool, color, width, scale, length, room, strokes, first, inHand, hand, lines, next]);

  const drawn = useSteady((line: Pen & { points: number[] }, n: number) => {
    news.onStroke(finishedStroke(line));
    setFirst(n + 1);
  });
  const page = useSteady((dy: number) => news.onPage(dy));
  const rub = useSteady((x: number, y: number) => news.onRub(x, y));
  const rubTo = useSteady((x: number, y: number) => news.onRubTo(x, y));
  const rubbed = useSteady(() => news.onRubbed());
  const rubOff = useSteady(() => news.onRubOff());

  const gesture = useMemo(() => {
    /** Begins at a finger: a line of its own if the letter has room for one, or a pass of the eraser. */
    const begin = (touch: TouchData, touches: readonly TouchData[]): void => {
      'worklet';
      const has = inHand.get();
      if (!has) return;
      const [x, y] = [touch.x / has.scale, touch.y / has.scale];
      hand.set({ id: touch.id, rubs: !has.pen, gone: 0, x, y, page: false, height: 0, seen: spotsOf(touches) });
      const before = lines.get().filter((line) => line.n < next.get());
      if (!has.pen) {
        lines.set(before);
        scheduleOnRN(rub, x, y);
        return;
      }
      const left = before.length < has.strokes ? has.room - before.reduce((sum, line) => sum + line.points.length / 2, 0) : 0;
      lines.set(left >= 2 ? [...before, { ...startLine(has.pen, x, y, has.length, left), n: next.get() }] : before);
    };
    const lift = (): void => {
      'worklet';
      const h = hand.get();
      hand.set(null);
      if (!h || h.page) return;
      if (h.rubs) {
        scheduleOnRN(rubbed);
        return;
      }
      const line = lines.get().find((one) => one.n === next.get());
      if (!line) return;
      next.set(next.get() + 1);
      scheduleOnRN(drawn, { tool: line.tool, color: line.color, width: line.width, points: line.points }, line.n);
    };

    return Gesture.Manual()
      .onTouchesDown((e, state) => {
        // Fingers that are all new are a new touch, whatever became of the last.
        const h = e.changedTouches.length < e.numberOfTouches ? hand.get() : null;
        if (h) {
          hand.set({ ...h, seen: [...h.seen, ...spotsOf(e.changedTouches)] });
          return;
        }
        state.activate();
        if (e.changedTouches[0]) begin(e.changedTouches[0], e.allTouches);
      })
      .onTouchesMove((e) => {
        const h = hand.get();
        const has = inHand.get();
        if (!h || !has) return;
        const touches = e.allTouches;
        if (h.page) {
          const height = heightOf(touches);
          if (touches.length < 2 || height === h.height) return;
          scheduleOnRN(page, h.height - height);
          hand.set({ ...h, height });
          return;
        }
        const seen = spotsOf(touches);
        const own = touches.find((touch) => touch.id === h.id);
        const line = lines.get().find((one) => one.n === next.get());
        const under = h.rubs ? h.gone >= RUB_STILL : line !== undefined && hasMoved(line);
        if (touches.length >= 2 && !under) {
          // Two touches before anything is drawn: two fingers scrolling, or a resting hand and the drawing finger.
          const moved = (touch: TouchData): boolean => {
            const was = h.seen.find((one) => one.id === touch.id);
            return was !== undefined && Math.hypot(touch.absoluteX - was.x, touch.absoluteY - was.y) > STILL;
          };
          const other = touches.find((touch) => touch.id !== h.id && moved(touch));
          if (other && own && moved(own)) {
            if (h.rubs) scheduleOnRN(rubOff);
            lines.set(lines.get().filter((one) => one.n < next.get()));
            hand.set({ ...h, page: true, height: heightOf(touches), seen });
            return;
          }
          if (other && (h.rubs || line)) {
            // The first touch was a resting hand, so the pen is the finger that moves, and what the hand lay on is left alone.
            begin(other, touches);
            return;
          }
          // Only the pen's finger moved, beside a resting hand, so it draws on.
        }
        // Once a line is under way, other touches are a resting hand and are ignored.
        const [x, y] = own ? [own.x / has.scale, own.y / has.scale] : [h.x, h.y];
        hand.set({ ...h, gone: h.gone + Math.hypot(x - h.x, y - h.y), x, y, seen });
        if (h.rubs && (x !== h.x || y !== h.y)) scheduleOnRN(rubTo, x, y);
        if (h.rubs || !line || !own) return;
        lines.modify((all) => {
          for (const one of all) if (one.n === next.get()) drawTo(one, x, y);
          return all;
        });
      })
      .onTouchesUp((e, state) => {
        if (e.numberOfTouches > 0) return;
        lift();
        state.end();
      })
      .onTouchesCancelled(() => lift())
      .onFinalize(() => lift());
  }, [inHand, hand, lines, next, drawn, page, rub, rubTo, rubbed, rubOff]);

  return { gesture, lines, first };
}
