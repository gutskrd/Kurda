/** A finished drawing on its sheet, painted with Skia. */
import { Canvas, Group, Picture } from '@shopify/react-native-skia';
import { memo, useMemo } from 'react';
import { PAPER_W, type PaperStroke, type PaperTone } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { drawingPicture } from './ink';

export interface InkPictureProps {
  strokes: readonly PaperStroke[];
  tone: PaperTone;
  /** In points, over a sheet as wide. */
  width: number;
  height: number;
  testID?: string;
}

export const InkPicture = memo(function InkPicture({ strokes, tone, width, height, testID }: InkPictureProps): React.JSX.Element {
  const picture = useMemo(() => drawingPicture(strokes, tone), [strokes, tone]);
  return (
    <Canvas {...decorative()} colorSpace="srgb" pointerEvents="none" style={{ width, height }} testID={testID}>
      <Group transform={[{ scale: width / PAPER_W }]}>
        <Picture picture={picture} />
      </Group>
    </Canvas>
  );
});
