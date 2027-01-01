import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, ClipOp, Picture, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { JOINT_LIVE_MS, PAPER_W, type PaperTone } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { SheetAt } from '../draw/DrawSheet';
import { paintGrowing, startGrowing, type Growing as Grown } from '../draw/growing';
import { coatsOf, type Coat } from '../draw/ink';
import type { FriendLine, Together } from './together';
import { useNewest } from '../theme/useNewest';

/**
 * The lines growing under the others' pens. A few points of each come at a time, and are drawn over the time until the
 * next come, so a friend's line flows as it did under their hand.
 */

/** A little longer than the messages are apart, so a line does not stop and start when one is late. */
const FLOWS = JOINT_LIVE_MS * 1.25;

type Growing = Pick<FriendLine, 'id' | 'points' | 'before' | 'at' | 'look'> & { coats: Coat[] };

export function FriendLines({ here, page, tone, length, at }: { here: Together; page: string; tone: PaperTone; length: number; at: SheetAt }): React.JSX.Element {
  const reduce = useReducedMotion();
  const lines = useSharedValue<(Growing & { grown: Grown })[]>([]);
  const clock = useSharedValue(0);
  const flow = useFrameCallback(() => {
    'worklet';
    clock.set(Date.now());
  }, false);
  const flows = useRef(flow);
  useNewest(flows, flow);

  useEffect(() => {
    const coats = new Map<string, Coat[]>();
    let shown: readonly FriendLine[] | null = null;
    const take = (): void => {
      if (here.lines() === shown) return;
      shown = here.lines();
      // An eraser is seen by what is gone once its line is laid.
      const growing = shown.flatMap(({ id, page: on, look, points, before, at: since }): Growing[] => {
        if (on !== page || look.tool === 'eraser') return [];
        const own = coats.get(id) ?? coatsOf(look, tone);
        coats.set(id, own);
        return [{ id, look, coats: own, points: [...points], before: reduce ? points.length / 2 : before, at: since }];
      });
      flows.current.setActive(growing.length > 0 && !reduce);
      scheduleOnUI(() => {
        'worklet';
        const before = lines.get();
        // What is laid of a line stays laid, as long as what is heard of it only goes on.
        lines.set(
          growing.map((one) => {
            const was = before.find(({ id, points }) => id === one.id && points.every((v, i) => v === one.points[i]));
            return { ...one, grown: was ? was.grown : startGrowing() };
          }),
        );
      });
    };
    take();
    return here.subscribe(take);
  }, [here, page, tone, reduce, lines]);

  const { scale, view } = at;
  const picture = useDerivedValue(() => {
    const [{ zoom, x, y }, now, growing] = [view.get(), clock.get(), lines.get()];
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording();
    canvas.translate(x, y);
    canvas.scale(scale * zoom, scale * zoom);
    canvas.clipRect(Skia.XYWHRect(0, 0, PAPER_W, length), ClipOp.Intersect, true);
    for (const { look, coats, grown, points, before, at: since } of growing) {
      const share = Math.max(0, Math.min(1, (now - since) / FLOWS));
      const count = Math.floor(before + (points.length / 2 - before) * share);
      if (count > 0) paintGrowing(canvas, coats, grown, { tool: look.tool, width: look.width, points: points.slice(0, count * 2) });
    }
    return recorder.finishRecordingAsPicture();
  });
  return (
    <Canvas {...decorative()} colorSpace="srgb" pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Picture picture={picture} />
    </Canvas>
  );
}
