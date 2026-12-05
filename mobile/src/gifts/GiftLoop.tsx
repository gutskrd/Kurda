import { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { giftLoopPicture, type GiftLoopLayer } from '@kurda/shared';
import { assetUrl } from '../api/env';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { LoopPart, useLoopClocks } from './loopParts';
import { useGiftLoopPlace, useGiftLoopTurn } from './loopStage';

const NO_LAYERS: readonly GiftLoopLayer[] = [];

/**
 * A gift's picture, alive when it has a round (shared art/gift-loop.ts) and `play` asks for it: its parts are stacked
 * over the still as separate pictures on the same frame and moved on the native driver, as the gift box is, so nothing
 * is drawn again. It plays only while it is on screen (its list row in view) with its screen in front, and only if it
 * is among the few most in view (loopStage.tsx); otherwise it stops and shows the still, which is the round's first
 * frame, so starting and stopping cannot be seen. Under Reduce Motion, or for any other picture, it is the still.
 * Decorative: the words beside it say what it is.
 */
export function GiftArt({
  path,
  size,
  play = true,
  style,
  imageStyle,
  onError,
  testID,
}: {
  /** The site path the API sends (`/cosmetics/gifts/…`), or a full address. */
  path: string | null | undefined;
  /** Its width and height in points. */
  size: number;
  play?: boolean;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  onError?: () => void;
  testID?: string;
}): React.JSX.Element | null {
  const uri = assetUrl(path);
  const reduce = useReducedMotion();
  const awake = useScreenAwake();
  const picture = useMemo(() => (play && !reduce ? giftLoopPicture(uri) : null), [uri, play, reduce]);
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const place = useGiftLoopPlace();
  const onScreen = place > 0;
  // The parts are fetched only once the gift has been on screen, and kept after.
  const [seen, setSeen] = useState(onScreen);
  if (onScreen && !seen) setSeen(true);
  const parts = picture ? picture.layers.length + (picture.base ? 1 : 0) : 0;
  const live = picture !== null && !failed && seen;
  const ready = live && loaded >= parts;
  const playing = useGiftLoopTurn(ready && awake && onScreen, place);
  const unit = size / 120;

  // A clock for each length of round among the layers, run only while the parts are in and the screen is in front.
  const clocks = useLoopClocks(picture?.loop.layers ?? NO_LAYERS, playing);
  useEffect(() => {
    setLoaded(0);
    setFailed(false);
  }, [picture]);

  if (!uri) return null;
  const onLoad = (): void => setLoaded((n) => n + 1);
  const onFail = (): void => setFailed(true);
  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <Image
        source={{ uri }}
        style={[StyleSheet.absoluteFill, imageStyle, playing ? styles.hidden : null]}
        resizeMode="contain"
        onError={onError}
        accessibilityIgnoresInvertColors
        testID={testID ? `${testID}-still` : undefined}
      />
      {live && picture ? (
        <View style={[StyleSheet.absoluteFill, playing ? null : styles.hidden]} testID={testID ? `${testID}-parts` : undefined}>
          {picture.base ? <Image source={{ uri: picture.base }} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onFail} accessibilityIgnoresInvertColors /> : null}
          {picture.layers.map(({ layer, src }) => (
            <LoopPart key={layer.name} layer={layer} src={src} unit={unit} clock={clocks.get(layer.ms)!} onLoad={onLoad} onError={onFail} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
});
