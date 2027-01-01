/**
 * A finished drawing on its sheet, painted with Skia. Its surface is no larger than what is drawn, since a phone keeps
 * several copies of every surface in memory, and has its picture from the start, so the strokes come with their paper.
 */
import { SkiaPictureView } from '@shopify/react-native-skia';
import { memo, useMemo } from 'react';
import { PixelRatio, View } from 'react-native';
import { PAPER_W, drawnBox, type PaperStroke, type PaperTone } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { cropped } from '../theme/CroppedSvg';
import { drawingPicture, placed } from './ink';

export interface InkPictureProps {
  strokes: readonly PaperStroke[];
  /** All it comes to, for a drawing that grows line by line: its surface keeps the size these need. */
  grows?: readonly PaperStroke[];
  tone: PaperTone;
  /** In points, over a sheet as wide. */
  width: number;
  height: number;
  testID?: string;
}

export const InkPicture = memo(function InkPicture({ strokes, grows = strokes, tone, width, height, testID }: InkPictureProps): React.JSX.Element {
  const scale = width / PAPER_W;
  const place = useMemo(() => {
    const box = drawnBox(grows);
    if (!box) return null;
    const [x, y, right, foot] = box;
    const { left, top, width: w, height: h } = cropped({ x: 0, y: 0, w: PAPER_W, h: height / scale }, { x, y, w: right - x, h: foot - y }, width, PixelRatio.get());
    return { position: 'absolute', left, top, width: w, height: h } as const;
  }, [grows, width, height, scale]);
  const picture = useMemo(() => (place ? placed(drawingPicture(strokes, tone), place.left, place.top, scale) : null), [strokes, tone, place, scale]);
  return (
    <View {...decorative()} pointerEvents="none" style={{ width, height }} testID={testID}>
      {place && picture ? <SkiaPictureView picture={picture} style={place} pointerEvents="none" /> : null}
    </View>
  );
});
