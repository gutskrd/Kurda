import { memo, useMemo } from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import { SvgXml } from 'react-native-svg';

/**
 * A drawing of which only a part is painted, made no larger than that part and laid where it belongs in its frame. A phone
 * keeps a drawing in memory as large as the box it stands in, empty or not, and paints all of it again when it changes.
 */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The painted part's place in its frame, in points, and what it shows; in whole dots of the screen, so parts laid over each other stay in line. */
export function cropped(frame: Box, painted: Box | undefined, width: number, dots: number): { left: number; top: number; width: number; height: number; viewBox: string } {
  const k = (width * dots) / frame.w;
  const { x, y, w, h } = painted ?? frame;
  // A dot more on each side: an edge is smoothed a little past where it is drawn.
  const left = Math.max(0, Math.floor((x - frame.x) * k) - 1);
  const top = Math.max(0, Math.floor((y - frame.y) * k) - 1);
  const right = Math.max(left + 1, Math.min(Math.ceil(width * dots), Math.ceil((x + w - frame.x) * k) + 1));
  const bottom = Math.max(top + 1, Math.min(Math.ceil(frame.h * k), Math.ceil((y + h - frame.y) * k) + 1));
  return {
    left: left / dots,
    top: top / dots,
    width: (right - left) / dots,
    height: (bottom - top) / dots,
    viewBox: [frame.x + left / k, frame.y + top / k, (right - left) / k, (bottom - top) / k].map((v) => Math.round(v * 1000) / 1000).join(' '),
  };
}

export const CroppedSvg = memo(function CroppedSvg({
  xml,
  frame,
  painted,
  width,
}: {
  xml: string;
  /** What the whole drawing shows, in its own units, and where in it something is painted; all of it when left out. */
  frame: Box;
  painted?: Box;
  /** How wide the whole frame is, in points. */
  width: number;
}): React.JSX.Element {
  const { left, top, viewBox, ...size } = useMemo(() => cropped(frame, painted, width, PixelRatio.get()), [frame, painted, width]);
  return <SvgXml xml={xml} viewBox={viewBox} {...size} style={[styles.part, { left, top }]} />;
});

const styles = StyleSheet.create({ part: { position: 'absolute' } });
