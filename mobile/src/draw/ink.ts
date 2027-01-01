/**
 * Paints drawings with Skia as the shared rules lay every tool down (shared ink.ts), in page units, so a drawing looks the
 * same here as on the website and the server. A finished stroke is recorded once and painted from its recording wherever
 * its drawing is shown; the line under a finger is painted by the phone's own thread (`paintLine`).
 */
import { BlendMode, FilterMode, MipmapMode, PaintStyle, Skia, StrokeCap, StrokeJoin, TileMode, type SkCanvas, type SkPaint, type SkPicture, type SkShader } from '@shopify/react-native-skia';
import {
  GRAIN_SIDE,
  drawPass,
  grainTile,
  inkGroups,
  inkPasses,
  paintColor,
  passColor,
  type Grain,
  type InkPass,
  type InkStroke,
  type PaperStroke,
  type PaperTone,
} from '@kurda/shared';

/** One pass of a tool, with the paint it is laid down in. */
export interface Coat {
  pass: InkPass;
  paint: SkPaint;
}

const teeth = new Map<string, SkShader>();
/** The paper's tooth as a mask that repeats over the whole page, to be coloured by the paint it is laid under. */
function tooth(grain: Grain): SkShader | null {
  const key = `${grain.cover}/${grain.soft}/${grain.size}`;
  const known = teeth.get(key);
  if (known) return known;
  const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(grainTile('#000000', grain)));
  if (!image) return null;
  const size = grain.size / GRAIN_SIDE;
  const shader = image.makeShaderOptions(TileMode.Repeat, TileMode.Repeat, FilterMode.Linear, MipmapMode.Linear, Skia.Matrix().scale(size, size));
  teeth.set(key, shader);
  return shader;
}

/** What a tool lays down in a colour of a paper's, bottom first. */
export function coatsOf({ tool, color, width }: Pick<PaperStroke, 'tool' | 'color' | 'width'>, tone: PaperTone): Coat[] {
  const own = paintColor(color, tone);
  return inkPasses({ tool, width }).map((pass) => {
    const paint = Skia.Paint();
    const ink = Skia.Color(passColor(own, pass));
    const grain = pass.grain && tooth(pass.grain);
    paint.setAntiAlias(true);
    paint.setColor(ink);
    if (grain) {
      paint.setShader(grain);
      paint.setColorFilter(Skia.ColorFilter.MakeBlend(ink, BlendMode.SrcIn));
    }
    paint.setAlphaf(pass.opacity);
    if (pass.shape === 'line') {
      paint.setStyle(PaintStyle.Stroke);
      paint.setStrokeWidth(pass.width);
      paint.setStrokeCap(StrokeCap.Round);
      paint.setStrokeJoin(StrokeJoin.Round);
    }
    if (tool === 'eraser') paint.setBlendMode(BlendMode.DstOut);
    return { pass, paint };
  });
}

/** What an eraser goes over, as something to hold a picture to: its line, whole. */
export function maskOf(eraser: Pick<PaperStroke, 'tool' | 'color' | 'width'>): Coat[] {
  const coats = coatsOf(eraser, 'cream');
  for (const { paint } of coats) paint.setBlendMode(BlendMode.SrcOver);
  return coats;
}

/** Lays a stroke down, every coat of it. */
export function paintLine(canvas: SkCanvas, coats: readonly Coat[], stroke: InkStroke): void {
  'worklet';
  for (const { pass, paint } of coats) {
    const path = Skia.PathBuilder.Make();
    drawPass(path, pass, stroke);
    canvas.drawPath(path.build(), paint);
  }
}

/** Records what is painted, to be painted again as often as it is shown. */
function recorded(paint: (canvas: SkCanvas) => void): SkPicture {
  const recorder = Skia.PictureRecorder();
  paint(recorder.beginRecording());
  return recorder.finishRecordingAsPicture();
}

const painted = new WeakMap<PaperStroke, Map<PaperTone, SkPicture>>();
function strokePicture(stroke: PaperStroke, tone: PaperTone): SkPicture {
  const known = painted.get(stroke)?.get(tone);
  if (known) return known;
  const picture = recorded((canvas) => paintLine(canvas, coatsOf(stroke, tone), stroke));
  painted.set(stroke, (painted.get(stroke) ?? new Map<PaperTone, SkPicture>()).set(tone, picture));
  return picture;
}

/** `picture` for a surface that begins at `left`, `top` of its sheet, both in points, with `scale` points to a page unit. */
export const placed = (picture: SkPicture, left: number, top: number, scale: number): SkPicture =>
  recorded((canvas) => {
    canvas.translate(-left, -top);
    canvas.scale(scale, scale);
    canvas.drawPicture(picture);
  });

/** A whole drawing, in the order it is painted. An eraser's line goes over what was drawn before it, on a layer of its own. */
export function drawingPicture(strokes: readonly PaperStroke[], tone: PaperTone): SkPicture {
  return recorded((canvas) => {
    for (const { strokes: own, rubs } of inkGroups(strokes)) {
      if (rubs.length > 0) canvas.saveLayer();
      for (const stroke of own) canvas.drawPicture(strokePicture(stroke, tone));
      for (const rub of rubs) canvas.drawPicture(strokePicture(rub, tone));
      if (rubs.length > 0) canvas.restore();
    }
  });
}
