import { useEffect, useEffectEvent, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { Extrapolation, interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSpring, type SharedValue } from 'react-native-reanimated';
import type { RojCorner } from '@kurda/shared';
import { glide, settle } from '../theme/settle';
import { CornerButton, GROW, useCorner, type CornerSpot } from './corner';
import { awayFrom, coverBox, smallBox, type Place, type SidesFrame } from './frame';

/**
 * Two sides that trade places: a tap on the small one makes it grow over the whole frame while the other lands in its
 * corner, so it is seen where each one went. The small one can be dragged to any corner, off whatever it covers.
 */

/** The one that was large lands in the corner this long after the other started to grow. */
export const LAND_AFTER_MS = 110;

export interface SideView {
  small: React.ReactNode;
  /** Drawn inside `coverBox`, which is wider than the frame (frame.ts `insideCover`); with a `part`, in the frame itself. */
  large: React.ReactNode;
  /** What grows out of the corner instead of the whole side, to its own place in it: a picture standing across the middle. */
  part?: { place: Place; node: React.ReactNode; /** Behind the part, coming up as it grows. */ behind?: React.ReactNode; /** And over it. */ over?: React.ReactNode };
  /** The colour behind it, which shows as a hairline along its edge. */
  colour?: string;
  /** While it is the large one it takes touches and is read out; otherwise the two are one button. */
  live?: boolean;
}

const EDGE = 'rgba(255, 255, 255, 1)';
const EDGE_GONE = 0.35;

export function TwoSides({
  frame,
  sides,
  swapped,
  corner,
  onSwap,
  swapLabel,
  onCorner,
  shut,
  onHold,
  arrives = false,
  within,
  children,
  testID,
}: {
  frame: SidesFrame;
  sides: readonly [SideView, SideView];
  /** The second is the large one. */
  swapped: boolean;
  /** Where the small one stands. */
  corner: RojCorner;
  onSwap: () => void;
  swapLabel?: string;
  /** Lets the small one be dragged to another corner, other than those that are `shut`. */
  onCorner?: (corner: RojCorner) => void;
  shut?: readonly RojCorner[];
  /** A finger is on the small one, or has left it. */
  onHold?: (held: boolean) => void;
  /** The second side was put there just now, so it lands in its corner. */
  arrives?: boolean;
  /** What the large sides are drawn in, for the touches that are theirs and not the small one's. */
  within?: (large: React.ReactNode) => React.ReactNode;
  /** Over the large side and under the small one. */
  children?: React.ReactNode;
  /** The small one's button. */
  testID?: string;
}): React.JSX.Element {
  const large = swapped ? 1 : 0;
  const comes = useRef(arrives).current;
  // Each side is there twice: grown over the frame, and small in the corner, sharp at that size. `grown` says how
  // far the first has grown out of the corner, `landed` how far the second has landed in it.
  const grown = [useSharedValue(large === 0 ? 1 : 0), useSharedValue(large === 1 ? 1 : 0)] as const;
  const landed = [useSharedValue(large === 0 || comes ? 0 : 1), useSharedValue(large === 1 || comes ? 0 : 1)] as const;
  const { at, place, finger, taken, moves } = useCorner({ corner, frame, shut, onCorner, onHold });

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
  const land = useEffectEvent(() => {
    if (comes) landed[large === 0 ? 1 : 0].set(settle(1, 0, 'bouncy'));
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      land();
      return undefined;
    }
    return trade(large);
  }, [large]);

  const box = smallBox(frame);
  const both = ([large === 0 ? 1 : 0, large] as const).map((i) => {
    const how = { side: sides[i], at, grown: grown[i], frame, top: i === large };
    return sides[i].part ? <GrownPart key={`large-${i}`} {...how} /> : <Grown key={`large-${i}`} {...how} />;
  });
  return (
    <>
      {within ? within(both) : both}
      {children}
      <GestureDetector gesture={finger}>
        <Moving.View {...taken} style={[styles.small, { width: box.width, height: box.height }, place]}>
          {([0, 1] as const).map((i) => (
            <Landed key={`small-${i}`} landed={landed[i]} frame={frame} colour={sides[i].colour}>
              {sides[i].small}
            </Landed>
          ))}
          <CornerButton label={swapLabel} onPress={onSwap} moves={moves} radius={box.borderRadius} testID={testID} />
        </Moving.View>
      </GestureDetector>
    </>
  );
}

interface GrownProps {
  side: SideView;
  at: CornerSpot;
  grown: SharedValue<number>;
  frame: SidesFrame;
  /** It is the large one, or on its way to be. */
  top: boolean;
}

const hidden = { pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const;
/** Only the large one is touched and read out, and only where the sides are more than pictures of themselves. */
const heard = ({ live = false }: SideView, top: boolean): typeof hidden | { pointerEvents: 'box-none' } => (live && top ? { pointerEvents: 'box-none' } : hidden);

/** A side on its way between the corner and the whole frame. */
function Grown({ side, at, grown, frame, top }: GrownProps): React.JSX.Element {
  const { x, y } = at;
  const box = coverBox(frame);
  const round = box.borderRadius;
  const grows = useAnimatedStyle(() => ({
    opacity: interpolate(grown.get(), [0, 0.001], [0, 1], Extrapolation.CLAMP),
    transform: awayFrom(x.get(), y.get(), grown.get(), frame),
    // The white edge grows with the side, so it is gone before it is thick.
    borderColor: interpolateColor(grown.get(), [0, EDGE_GONE], [EDGE, 'rgba(255, 255, 255, 0)']),
    // Grown over the whole frame it has the frame's own corners.
    borderRadius: round * (1 - grown.get()),
  }));
  return (
    <Moving.View {...heard(side, top)} style={[styles.frame, box, side.colour ? { backgroundColor: side.colour } : null, grows]}>
      {side.large}
    </Moving.View>
  );
}

/** A side of which one part grows, with the rest coming up round it. */
function GrownPart({ side, at, grown, frame, top }: GrownProps): React.JSX.Element {
  const { x, y } = at;
  const { small } = frame;
  const { place, node, behind, over } = side.part!;
  const comes = useAnimatedStyle(() => ({ opacity: interpolate(grown.get(), [0, 0.7], [0, 1], Extrapolation.CLAMP) }));
  // The corners and the white edge go as it reaches its place, where it is shown by the side itself.
  const grows = useAnimatedStyle(() => {
    const now = grown.get();
    const left = 1 - now;
    return {
      opacity: now > 0 && now < 1 ? 1 : 0,
      left: x.get() * left + place.left * now,
      top: y.get() * left + place.top * now,
      width: small.width * left + place.width * now,
      height: small.height * left + place.height * now,
      borderRadius: small.radius * left,
      borderWidth: small.edge * left,
    };
  });
  const stands = useAnimatedStyle(() => ({ opacity: grown.get() < 1 ? 0 : 1 }));
  return (
    <>
      <Moving.View {...hidden} style={[StyleSheet.absoluteFill, comes]}>
        {behind}
      </Moving.View>
      <Moving.View {...hidden} style={[styles.frame, grows]}>
        {node}
      </Moving.View>
      <Moving.View {...heard(side, top)} style={[StyleSheet.absoluteFill, stands]}>
        {side.large}
      </Moving.View>
      <Moving.View {...hidden} style={[StyleSheet.absoluteFill, comes]}>
        {over}
      </Moving.View>
    </>
  );
}

/** A side landing in the corner. */
function Landed({ landed, frame, colour, children }: { landed: SharedValue<number>; frame: SidesFrame; colour?: string; children: React.ReactNode }): React.JSX.Element {
  const lands = useAnimatedStyle(() => ({
    opacity: interpolate(landed.get(), [0, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: 0.7 + 0.3 * landed.get() }],
  }));
  return (
    <Moving.View {...hidden} style={[styles.small, styles.frame, smallBox(frame), colour ? { backgroundColor: colour } : null, lands]}>
      {children}
    </Moving.View>
  );
}

/** The two standing still, as in a small picture of the whole. */
export function StillSides({ frame, large, small, corner, colour }: { frame: SidesFrame; large: React.ReactNode; small: React.ReactNode; corner: RojCorner; colour?: string }): React.JSX.Element {
  const { x, y } = frame.spots[corner];
  return (
    <>
      {large}
      <View style={[styles.frame, smallBox(frame), colour ? { backgroundColor: colour } : null, { left: x, top: y }]}>{small}</View>
    </>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', overflow: 'hidden', borderColor: EDGE, backgroundColor: '#17242B' },
  small: { position: 'absolute', left: 0, top: 0 },
});
