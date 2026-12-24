import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import type { RojCorner } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from '../theme/animate';
import { CornerButton, GROW, awayFrom, coverFrame, smallFrame, useCorner } from './corner';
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
  const reduce = useReducedMotion();
  const uris = [picture, face] as const;
  const large = swapped ? 1 : 0;
  // Each picture is there twice: grown over the frame, and small in the corner, sharp at that size. `grown` says how
  // far the first has grown out of the corner, `landed` how far the second has landed in it.
  const [grown] = useState(() => uris.map((_, i) => new Animated.Value(i === large ? 1 : 0)));
  const [landed] = useState(() => uris.map((_, i) => new Animated.Value(i === large ? 0 : 1)));
  const { at, handlers, moves } = useCorner({ corner, scale, reduce, onCorner });

  const trade = useEffectEvent((to: number) => {
    const was = 1 - to;
    if (reduce) {
      grown[to]!.setValue(1);
      landed[to]!.setValue(0);
      grown[was]!.setValue(0);
      landed[was]!.setValue(1);
      return undefined;
    }
    const run = Animated.parallel([
      Animated.spring(grown[to]!, GROW),
      timing(landed[to]!, 0, 60),
      springTo(landed[was]!, 1, 'bouncy', LAND_AFTER_MS),
    ]);
    // Covered by the other one, it goes back to the corner unseen.
    run.start(({ finished }) => (finished ? grown[was]!.setValue(0) : undefined));
    return () => {
      run.stop();
      grown[to]!.setValue(1);
      landed[to]!.setValue(0);
      grown[was]!.setValue(0);
      landed[was]!.setValue(1);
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
  const over = coverFrame(scale);

  return (
    <>
      {[large === 0 ? 1 : 0, large].map((i) => (
        <Animated.View
          key={`large-${i}`}
          pointerEvents="none"
          style={[
            styles.frame,
            over,
            {
              opacity: grown[i]!.interpolate({ inputRange: [0, 0.001], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: awayFrom(at, grown[i]!, scale),
            },
          ]}
        >
          <Shot uri={uris[i]!} style={StyleSheet.absoluteFill} onLoad={i === large ? onLoad : undefined} onError={i === large ? onError : undefined} />
        </Animated.View>
      ))}
      <Animated.View style={[styles.small, { width: box.width, height: box.height, transform: [{ translateX: at.x }, { translateY: at.y }] }]} {...handlers}>
        {uris.map((uri, i) => (
          <Animated.View
            key={`small-${i}`}
            pointerEvents="none"
            style={[
              styles.small,
              styles.frame,
              box,
              {
                opacity: landed[i]!.interpolate({ inputRange: [0, 0.35], outputRange: [0, 1], extrapolate: 'clamp' }),
                transform: [{ scale: landed[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
              },
            ]}
          >
            <Shot uri={uri} style={StyleSheet.absoluteFill} />
          </Animated.View>
        ))}
        <CornerButton label={swapLabel} onPress={onSwap} moves={moves} radius={box.borderRadius} />
      </Animated.View>
    </>
  );
}

function Shot({ uri, style, onLoad, onError }: { uri: string; style: StyleProp<ImageStyle>; onLoad?: () => void; onError?: () => void }): React.JSX.Element {
  return <Image source={{ uri }} style={style} resizeMode="cover" fadeDuration={0} onLoad={onLoad} onError={onError} {...decorative()} />;
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', overflow: 'hidden', borderColor: '#FFFFFF', backgroundColor: '#17242B' },
  small: { position: 'absolute', left: 0, top: 0 },
});
