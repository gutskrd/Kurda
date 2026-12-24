import { useEffect, useEffectEvent, useRef } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSpring, type SharedValue } from 'react-native-reanimated';
import type { RojCorner } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { glide, settle } from '../theme/settle';
import { CornerButton, GROW, awayFrom, coverFrame, smallFrame, useCorner, type CornerSpot } from './corner';
import { smallAt } from './stage';

/**
 * A photo, or a Rûbirû's two: one fills the frame and the other stands small in a corner. A tap on the small one makes
 * it grow over the whole picture while the other lands in its corner, so it is seen where each one went. While a Rûbirû
 * is being made the small one can be dragged to any corner, off whatever it covers.
 */

/** The one that was large lands in the corner this long after the other started to grow. */
const LAND_AFTER_MS = 110;

interface Shots {
  picture: string | null;
  face?: string | null;
  /** Where the small one stands. */
  corner?: RojCorner;
  /** points to one unit of the Roj frame */
  scale: number;
  onLoad?: () => void;
  onError?: () => void;
}

export function RojShots({
  picture,
  face,
  corner,
  scale,
  swapped = false,
  onSwap,
  onCorner,
  swapLabel,
  onLoad,
  onError,
}: Shots & {
  /** The face is the large one. */
  swapped?: boolean;
  /** Makes the small picture a button that trades places with the large one. */
  onSwap?: () => void;
  /** Lets the small picture be dragged to another corner. */
  onCorner?: (corner: RojCorner) => void;
  swapLabel?: string;
}): React.JSX.Element | null {
  if (!picture) return null;
  if (!face) return <Shot uri={picture} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} />;
  if (onSwap) return <Trading picture={picture} face={face} corner={corner} scale={scale} swapped={swapped} onSwap={onSwap} onCorner={onCorner} swapLabel={swapLabel} onLoad={onLoad} onError={onError} />;
  const { x, y } = smallAt(corner);
  return (
    <>
      <Shot uri={picture} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} />
      <View style={[styles.frame, smallFrame(scale), { left: x * scale, top: y * scale }]}>
        <Shot uri={face} style={StyleSheet.absoluteFill} />
      </View>
    </>
  );
}

function Trading({ picture, face, corner, scale, swapped, onSwap, onCorner, swapLabel, onLoad, onError }: Shots & { picture: string; face: string; swapped: boolean; onSwap: () => void; onCorner?: (corner: RojCorner) => void; swapLabel?: string }): React.JSX.Element {
  const uris = [picture, face] as const;
  const large = swapped ? 1 : 0;
  // Each picture is there twice: grown over the frame, and small in the corner, sharp at that size. `grown` says how
  // far the first has grown out of the corner, `landed` how far the second has landed in it.
  const grown = [useSharedValue(large === 0 ? 1 : 0), useSharedValue(large === 1 ? 1 : 0)] as const;
  const landed = [useSharedValue(large === 0 ? 0 : 1), useSharedValue(large === 1 ? 0 : 1)] as const;
  const { at, place, finger, taken, moves } = useCorner({ corner, scale, onCorner });

  const trade = useEffectEvent((to: 0 | 1) => {
    const [growing, covered] = [grown[to], grown[to === 0 ? 1 : 0]];
    const [leaving, landing] = [landed[to], landed[to === 0 ? 1 : 0]];
    growing.set(
      withSpring(1, GROW, (finished) => {
        // Covered by the other one, it goes back to the corner unseen.
        if (finished) covered.set(0);
      }),
    );
    leaving.set(glide(0, 60));
    landing.set(withDelay(LAND_AFTER_MS, settle(1, 0, 'bouncy')));
    return () => {
      growing.set(1);
      leaving.set(0);
      covered.set(0);
      landing.set(1);
    };
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    return trade(large);
  }, [large]);

  const box = smallFrame(scale);

  return (
    <>
      {([large === 0 ? 1 : 0, large] as const).map((i) => (
        <Grown key={`large-${i}`} at={at} grown={grown[i]} scale={scale}>
          <Shot uri={uris[i]} style={StyleSheet.absoluteFill} onLoad={i === large ? onLoad : undefined} onError={i === large ? onError : undefined} />
        </Grown>
      ))}
      <GestureDetector gesture={finger}>
        <Moving.View {...taken} style={[styles.small, { width: box.width, height: box.height }, place]}>
          {([0, 1] as const).map((i) => (
            <Landed key={`small-${i}`} landed={landed[i]} scale={scale}>
              <Shot uri={uris[i]} style={StyleSheet.absoluteFill} />
            </Landed>
          ))}
          <CornerButton label={swapLabel} onPress={onSwap} moves={moves} radius={box.borderRadius} />
        </Moving.View>
      </GestureDetector>
    </>
  );
}

/** A picture on its way between the corner and the whole frame. */
function Grown({ at, grown, scale, children }: { at: CornerSpot; grown: SharedValue<number>; scale: number; children: React.ReactNode }): React.JSX.Element {
  const { x, y } = at;
  const grows = useAnimatedStyle(() => ({
    opacity: interpolate(grown.get(), [0, 0.001], [0, 1], Extrapolation.CLAMP),
    transform: awayFrom(x.get(), y.get(), grown.get(), scale),
  }));
  return (
    <Moving.View pointerEvents="none" style={[styles.frame, coverFrame(scale), grows]}>
      {children}
    </Moving.View>
  );
}

/** A picture landing in the corner. */
function Landed({ landed, scale, children }: { landed: SharedValue<number>; scale: number; children: React.ReactNode }): React.JSX.Element {
  const lands = useAnimatedStyle(() => ({
    opacity: interpolate(landed.get(), [0, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: 0.7 + 0.3 * landed.get() }],
  }));
  return (
    <Moving.View pointerEvents="none" style={[styles.small, styles.frame, smallFrame(scale), lands]}>
      {children}
    </Moving.View>
  );
}

function Shot({ uri, style, onLoad, onError }: { uri: string; style: StyleProp<ImageStyle>; onLoad?: () => void; onError?: () => void }): React.JSX.Element {
  return <Image source={{ uri }} style={style} resizeMode="cover" fadeDuration={0} onLoad={onLoad} onError={onError} {...decorative()} />;
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', overflow: 'hidden', borderColor: '#FFFFFF', backgroundColor: '#17242B' },
  small: { position: 'absolute', left: 0, top: 0 },
});
