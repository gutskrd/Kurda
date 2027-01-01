/**
 * Skia for component tests, which cannot run its engine. A picture is the list of paths laid in it, and a canvas shows
 * its pictures as an SVG with a <path> for each, so a test reads what is drawn as it would any drawing. Every test gets
 * this in place of the engine (setup.ts).
 */
import { createElement, type CSSProperties, type ReactNode } from 'react';
import { useSharedChanges } from './reanimated';

interface Laid {
  d: string;
  paint: Paint;
}
interface Recorded {
  laid: Laid[];
}

class Paint {
  color = '';
  alpha = 1;
  width: number | null = null;
  rubs = false;
  setColor(color: string): void {
    this.color = color;
  }
  setAlphaf(alpha: number): void {
    this.alpha = alpha;
  }
  setStrokeWidth(width: number): void {
    this.width = width;
  }
  setBlendMode(mode: string): void {
    this.rubs = mode === 'DstOut';
  }
  setAntiAlias(): void {}
  setShader(): void {}
  setColorFilter(): void {}
  setStyle(): void {}
  setStrokeCap(): void {}
  setStrokeJoin(): void {}
}

class PathBuilder {
  private d: string[] = [];
  moveTo(x: number, y: number): this {
    return this.add(`M${x} ${y}`);
  }
  lineTo(x: number, y: number): this {
    return this.add(`L${x} ${y}`);
  }
  quadTo(cx: number, cy: number, x: number, y: number): this {
    return this.add(`Q${cx} ${cy} ${x} ${y}`);
  }
  addCircle(x: number, y: number, r: number): this {
    return this.add(`M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`);
  }
  /** Lays another path on this one, or goes on into it with a line. */
  addPath(d: string, _matrix?: undefined, goesOn = false): this {
    return this.add(goesOn ? d.replace('M', 'L') : d);
  }
  close(): this {
    return this.add('Z');
  }
  build(): string {
    return this.d.join('');
  }
  private add(step: string): this {
    this.d.push(step);
    return this;
  }
}

const recorder = () => {
  const picture: Recorded = { laid: [] };
  const nothing = (): void => undefined;
  const canvas = {
    drawPath: (d: string, paint: Paint) => void picture.laid.push({ d, paint }),
    drawPicture: ({ laid }: Recorded) => void picture.laid.push(...laid),
    drawImage: nothing,
    drawImageRect: nothing,
    save: nothing,
    saveLayer: nothing,
    restore: nothing,
    clear: nothing,
    clipPath: nothing,
    clipRect: nothing,
    translate: nothing,
    scale: nothing,
    concat: nothing,
  };
  return { beginRecording: () => canvas, finishRecordingAsPicture: () => picture };
};

const matrix = () => ({ scale: matrix, translate: matrix });
/** Any of the engine's lists of names, each name standing for itself. */
const names = (): Record<string, string> => new Proxy({}, { get: (_all, name) => name as string });

export const Skia = {
  Color: (color: string) => color,
  ColorFilter: { MakeBlend: () => null },
  Data: { fromBase64: (data: string) => data },
  Image: { MakeImageFromEncoded: () => null },
  Matrix: matrix,
  Paint: () => new Paint(),
  PathBuilder: { Make: () => new PathBuilder() },
  PictureRecorder: recorder,
  Surface: { MakeOffscreen: () => null },
  XYWHRect: (x: number, y: number, width: number, height: number) => ({ x, y, width, height }),
};
export const BlendMode = names();
export const ClipOp = names();
export const FilterMode = names();
export const MipmapMode = names();
export const PaintStyle = names();
export const StrokeCap = names();
export const StrokeJoin = names();
export const TileMode = names();

export function Canvas({ children, testID }: { children?: ReactNode; testID?: string }): React.JSX.Element {
  return createElement('svg', { 'aria-hidden': true, 'data-testid': testID }, children);
}
/** A picture on a surface of its own. */
export function SkiaPictureView({ picture, style, testID }: { picture: Recorded; style?: CSSProperties; testID?: string }): React.JSX.Element {
  return createElement('svg', { 'aria-hidden': true, 'data-testid': testID, style }, <Picture picture={picture} />);
}
export function Group({ children }: { children?: ReactNode }): React.JSX.Element {
  return createElement('g', null, children);
}
export function Picture({ picture }: { picture: Recorded | { get: () => Recorded } }): React.JSX.Element {
  useSharedChanges();
  const { laid } = 'get' in picture ? picture.get() : picture;
  return (
    <>
      {laid.map(({ d, paint: { color, alpha, width, rubs } }, i) =>
        createElement('path', { key: i, d, opacity: alpha, ...(rubs ? { 'data-rubs': true } : {}), ...(width === null ? { fill: color } : { fill: 'none', stroke: color, strokeWidth: width }) }),
      )}
    </>
  );
}
