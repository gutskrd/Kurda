import { BlendMode, Canvas, ClipOp, Picture, Skia, type SkCanvas, type SkImage, type SkPicture } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { PixelRatio, Platform, StyleSheet } from 'react-native';
import { useAnimatedReaction, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { PAPER_W } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { handBack } from '../theme/handBack';
import type { Line, Stage, View } from './drawKit';
import { paintGrowing, type Growing } from './growing';
import { paintLine, type Coat } from './ink';
import type { LiveLine } from './useHand';

/**
 * The drawing on its sheet as it is being made (DrawSheet.tsx): what is drawn so far, and over it the line under the finger,
 * painted on the phone's own thread. While the sheet lies still the drawing is kept as a picture of the screen, and a line
 * that is finished is laid on it, so a full one costs no more to draw on than an empty one; while it is moved it is painted
 * anew, sharp at every size.
 */

/** The drawing so far. */
export interface Settled {
  picture: SkPicture;
  /** What other hands drew, while this one holds the eraser, which leaves it alone; null where nobody else drew. */
  others: SkPicture | null;
  /** Goes up with each change. */
  version: number;
  /** What the last change laid on top of all there was before; null when it changed more than that. */
  added: SkPicture | null;
  /** Lines from this number on are not in it yet. */
  next: number;
  /** Paint just poured spreads from here, this far, over what was there before. */
  pour: { was: SkPicture; x: number; y: number; far: number } | null;
}

/** A picture of the screen is kept in the phone's graphics card. The web preview would need a card of its own for each. */
const KEEPS = Platform.OS !== 'web';

interface Kept extends View, Stage {
  image: SkImage;
  version: number;
  scale: number;
  length: number;
}

const lay = (canvas: SkCanvas, coats: Coat[], grown: Growing | null, line: Line): void => {
  'worklet';
  if (grown) paintGrowing(canvas, coats, grown, line);
  else paintLine(canvas, coats, line);
};

export function DrawCanvas({
  stage,
  scale,
  length,
  view,
  moving,
  settled,
  lines,
  spread,
}: {
  stage: Stage;
  /** Points to a page unit with the sheet whole, and how deep the sheet is. */
  scale: number;
  length: number;
  view: SharedValue<View>;
  moving: SharedValue<boolean>;
  settled: SharedValue<Settled>;
  lines: SharedValue<LiveLine[]>;
  /** How far the paint poured last has spread, from 0 to 1. */
  spread: SharedValue<number>;
}): React.JSX.Element {
  const px = PixelRatio.get();
  const kept = useSharedValue<Kept | null>(null);
  const { width, height } = stage;
  const heldTo = useMemo(() => {
    const paint = Skia.Paint();
    paint.setBlendMode(BlendMode.DstIn);
    return paint;
  }, []);

  /** Whether what is kept is the drawing at a version of it, where it is. */
  const isAt = (has: Kept | null, version: number, at: View): boolean => {
    'worklet';
    if (!has || has.version !== version || has.zoom !== at.zoom || has.x !== at.x || has.y !== at.y) return false;
    return has.width === width && has.height === height && has.scale === scale && has.length === length;
  };
  /** Lays the page under what is painted, cut at the sheet's edge. */
  const onSheet = (canvas: SkCanvas, at: View): void => {
    'worklet';
    canvas.translate(at.x, at.y);
    canvas.scale(scale * at.zoom, scale * at.zoom);
    canvas.clipRect(Skia.XYWHRect(0, 0, PAPER_W, length), ClipOp.Intersect, true);
  };

  useAnimatedReaction(
    () => ({ at: view.get(), still: !moving.get() && spread.get() >= 1, drawn: settled.get() }),
    ({ at, still, drawn }) => {
      const has = kept.get();
      if (!KEEPS || !still || width <= 0 || height <= 0) return;
      if (isAt(has, drawn.version, at)) return;
      const surface = Skia.Surface.MakeOffscreen(Math.ceil(width * px), Math.ceil(height * px));
      if (!surface) return;
      const canvas = surface.getCanvas();
      const before = has && drawn.added && isAt(has, drawn.version - 1, at) ? has : null;
      if (before) canvas.drawImage(before.image, 0, 0);
      canvas.scale(px, px);
      onSheet(canvas, at);
      canvas.drawPicture((before && drawn.added) ?? drawn.picture);
      surface.flush();
      kept.set({ image: surface.makeImageSnapshot(), version: drawn.version, width, height, scale, length, ...at });
      surface.dispose();
      has?.image.dispose();
    },
    [width, height, scale, length, px],
  );
  useEffect(
    () => () =>
      scheduleOnUI(() => {
        'worklet';
        const has = kept.get();
        kept.set(null);
        handBack([has?.image]);
      }),
    [kept],
  );

  const picture = useDerivedValue(() => {
    const at = view.get();
    const drawn = settled.get();
    const has = kept.get();
    const share = spread.get();
    const live = lines.get().filter((one) => one.n >= drawn.next);
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording();
    const rubs = live.some((one) => one.line.tool === 'eraser');
    if (rubs) canvas.saveLayer();
    canvas.save();
    if (has && isAt(has, drawn.version, at)) {
      canvas.save();
      canvas.scale(1 / px, 1 / px);
      canvas.drawImage(has.image, 0, 0);
      canvas.restore();
      onSheet(canvas, at);
    } else {
      onSheet(canvas, at);
      if (drawn.pour && share < 1) {
        const { was, x, y, far } = drawn.pour;
        canvas.drawPicture(was);
        canvas.save();
        const round = Skia.PathBuilder.Make();
        round.addCircle(x, y, Math.max(1, far * share));
        canvas.clipPath(round.build(), ClipOp.Intersect, true);
        canvas.clear(Skia.Color('transparent'));
        canvas.drawPicture(drawn.picture);
        canvas.restore();
      } else canvas.drawPicture(drawn.picture);
    }
    for (const { coats, grown, line } of live) lay(canvas, coats, grown, line);
    canvas.restore();
    if (rubs) canvas.restore();
    if (rubs && drawn.others) {
      canvas.saveLayer();
      onSheet(canvas, at);
      canvas.drawPicture(drawn.others);
      canvas.saveLayer(heldTo);
      for (const { mask, grown, line } of live) lay(canvas, mask, grown, line);
      canvas.restore();
      canvas.restore();
    }
    return recorder.finishRecordingAsPicture();
  });

  return (
    <Canvas {...decorative()} colorSpace="srgb" pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Picture picture={picture} />
    </Canvas>
  );
}
