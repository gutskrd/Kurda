import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { royalLoopCover, type RoyalLoopPicture } from '@kurda/shared';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { LoopPart, useLoopClocks } from '../gifts/loopParts';
import { useGiftLoopPlace, useGiftLoopTurn } from '../gifts/loopStage';

/**
 * The royal velvet's living round (shared art/royal-loop.ts) over its still: a stage laid on the banner exactly as the
 * still's `resizeMode="cover"` lays the picture (`royalLoopCover`), its parts placed on it in the still's own units and
 * moved on the native driver. The parts are fetched once the banner has its size; they show only once all are in, the
 * screen is in front and the banner has a turn among the living pictures (gifts/loopStage.tsx), and a part that cannot
 * be had leaves the still alone. Every part starts the round unseen, so stopping and starting cannot be seen.
 */
export function RoyalLoop({ picture, testID }: { picture: RoyalLoopPicture; testID?: string }): React.JSX.Element {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const awake = useScreenAwake();
  const place = useGiftLoopPlace();
  const ready = box !== null && !failed && loaded >= picture.layers.length;
  const playing = useGiftLoopTurn(ready && awake && place > 0, place);
  const clocks = useLoopClocks(picture.loop.layers, playing);
  const cover = box ? royalLoopCover(box.w, box.h) : null;

  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent): void => {
    const { width: w, height: h } = layout;
    if (w > 0 && h > 0 && (!box || Math.abs(w - box.w) > 0.5 || Math.abs(h - box.h) > 0.5)) setBox({ w, h });
  };
  const onLoad = (): void => setLoaded((n) => n + 1);
  const onFail = (): void => setFailed(true);

  return (
    <View style={styles.fill} onLayout={onLayout} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden testID={testID}>
      {cover && !failed ? (
        <View
          style={[{ left: cover.x, top: cover.y, width: picture.frame.w * cover.scale, height: picture.frame.h * cover.scale }, styles.stage, playing ? null : styles.hidden]}
          testID={testID ? `${testID}-parts` : undefined}
        >
          {picture.layers.map(({ layer, src }) => (
            <LoopPart key={layer.name} layer={layer} src={src} unit={cover.scale} clock={clocks.get(layer.ms)!} onLoad={onLoad} onError={onFail} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  stage: { position: 'absolute' },
  hidden: { opacity: 0 },
});
