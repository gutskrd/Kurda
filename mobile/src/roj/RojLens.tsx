import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { RojCorner } from '@kurda/shared';
import type { LensSide } from '../../modules/hevalo-lens';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { LensPicture } from '../camera/LensPicture';
import { LensTouch } from '../camera/LensTouch';
import type { Lens } from '../camera/useLens';
import { Icon } from '../theme/Icon';
import { ON_MEDIA } from '../theme/MediaGlass';
import { settle } from '../theme/settle';
import { useSteady } from '../theme/useSteady';
import { CornerButton, GROW, useCorner, type CornerSpot } from '../sides/corner';
import { awayFrom, coverBox, smallBox, type SidesFrame } from '../sides/frame';
import { rojSides } from './stage';

/**
 * A Rûbirû before it is taken, as it will be after: one side large, the other small in its corner, traded with a tap
 * and dragged to any corner. A phone that runs both cameras shows both live. Another shows the large side, and in the
 * corner who or what comes next, then the first photo while the second is taken.
 */

const SIDES = ['back', 'front'] as const;
export const otherSide = (side: LensSide): LensSide => (side === 'back' ? 'front' : 'back');

/** Drawn over the picture beside it without changing places with it, which on Android would stop a live one. */
const OVER = Platform.OS === 'android' ? { elevation: 1 } : { zIndex: 1 };

export function RojLens({
  lens,
  large,
  first,
  scale,
  corner,
  onCorner,
  onSwap,
  swapLabel,
}: {
  lens: Lens;
  large: LensSide;
  /** The large side's photo, taken; the camera is on the other side now. */
  first: string | null;
  scale: number;
  corner: RojCorner;
  onCorner: (corner: RojCorner) => void;
  onSwap: () => void;
  swapLabel: string;
}): React.JSX.Element {
  const frame = useMemo(() => rojSides(scale), [scale]);
  const { at, place, finger, taken, moves } = useCorner({ corner, frame, onCorner });
  const box = smallBox(frame);
  const cover = coverBox(frame);
  const live = first ? otherSide(large) : large;
  // The large picture stands a little past the frame's sides, so a tap is where it is in the picture, not in the frame.
  const point = (x: number, y: number): void => lens.focus(live, (x - cover.left) / cover.width, (y - cover.top) / cover.height);
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {lens.together ? (
          <Pair lens={lens} large={large} at={at} frame={frame} />
        ) : (
          SIDES.map((side) => (
            <View key={side} style={[styles.clear, cover]}>
              <LensPicture lens={lens} side={side} />
            </View>
          ))
        )}
      </View>
      <LensTouch near={lens.near[live]} onNear={(factor) => lens.zoom(live, factor)} onPoint={point} onTwice={first ? undefined : onSwap} testID="roj-lens-touch" />
      {first ? <First uri={first} at={at} frame={frame} /> : null}
      <GestureDetector gesture={finger}>
        <Moving.View {...taken} style={[styles.place, { width: box.width, height: box.height }, place]}>
          {lens.together || first ? null : (
            <View style={[StyleSheet.absoluteFill, styles.next, { borderRadius: box.borderRadius }]} pointerEvents="none" testID={`roj-next-${otherSide(large)}`}>
              <Icon name={large === 'back' ? 'person' : 'image'} size={box.width * 0.42} color={ON_MEDIA.ink} />
            </View>
          )}
          {first ? null : <CornerButton label={swapLabel} onPress={onSwap} moves={moves} radius={box.borderRadius} testID="roj-swap" />}
        </Moving.View>
      </GestureDetector>
    </>
  );
}

/**
 * Both sides live, each drawn once. The small one grows over the frame; when it covers the other, that one goes to the
 * corner unseen and lands there on top.
 */
function Pair({ lens, large, at, frame }: { lens: Lens; large: LensSide; at: CornerSpot; frame: SidesFrame }): React.JSX.Element {
  const reduce = useReducedMotion();
  const grown = { back: useSharedValue(large === 'back' ? 1 : 0), front: useSharedValue(large === 'front' ? 1 : 0) };
  const landed = { back: useSharedValue(1), front: useSharedValue(1) };
  const [over, setOver] = useState<LensSide>(otherSide(large));

  // It lands once it is drawn on top, which only the app can do.
  const covered = useSteady((was: LensSide) => {
    setOver(was);
    landed[was].set(settle(1, 0, 'bouncy'));
  });
  const trade = useEffectEvent((to: LensSide) => {
    const was = otherSide(to);
    const [growing, leaving, landing] = [grown[to], grown[was], landed[was]];
    const swapped = (): void => {
      growing.set(1);
      leaving.set(0);
      landing.set(1);
      setOver(was);
    };
    if (reduce) {
      swapped();
      return undefined;
    }
    growing.set(
      withSpring(1, GROW, (finished) => {
        if (!finished) return;
        landing.set(0);
        leaving.set(0);
        scheduleOnRN(covered, was);
      }),
    );
    return swapped;
  });
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      return undefined;
    }
    return trade(large);
  }, [large]);

  return (
    <>
      {SIDES.map((side) => (
        <Live key={side} side={side} at={at} grown={grown[side]} landed={landed[side]} frame={frame} over={side === over}>
          <LensPicture lens={lens} side={side} />
        </Live>
      ))}
    </>
  );
}

/** One live side, grown over the frame or landing in the corner. */
function Live({
  side,
  at,
  grown,
  landed,
  frame,
  over,
  children,
}: {
  side: LensSide;
  at: CornerSpot;
  grown: SharedValue<number>;
  landed: SharedValue<number>;
  frame: SidesFrame;
  over: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const { x, y } = at;
  const moves = useAnimatedStyle(() => ({
    opacity: interpolate(landed.get(), [0, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [...awayFrom(x.get(), y.get(), grown.get(), frame), { scale: 0.7 + 0.3 * landed.get() }],
  }));
  return (
    <Moving.View style={[styles.frame, coverBox(frame), over && OVER, moves]} testID={`roj-live-${side}`}>
      {children}
    </Moving.View>
  );
}

/** The first photo, tucking itself into the corner where it will stay. */
function First({ uri, at, frame }: { uri: string; at: CornerSpot; frame: SidesFrame }): React.JSX.Element {
  const { x, y } = at;
  const grown = useSharedValue(useReducedMotion() ? 0 : 1);
  useEffect(() => {
    grown.set(withDelay(120, settle(0)));
  }, [grown]);
  const tucks = useAnimatedStyle(() => ({ transform: awayFrom(x.get(), y.get(), grown.get(), frame) }));
  return (
    <Moving.View pointerEvents="none" style={[styles.frame, coverBox(frame), tucks]} testID="roj-first">
      <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} {...decorative()} />
    </Moving.View>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', overflow: 'hidden', borderColor: '#FFFFFF', backgroundColor: '#17242B' },
  clear: { position: 'absolute', overflow: 'hidden', borderColor: 'transparent' },
  place: { position: 'absolute', left: 0, top: 0 },
  next: { borderWidth: 2, borderStyle: 'dashed', borderColor: ON_MEDIA.ink, backgroundColor: 'rgba(0,0,0,0.22)', alignItems: 'center', justifyContent: 'center' },
});
