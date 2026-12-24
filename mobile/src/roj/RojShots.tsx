import { useEffect, useEffectEvent, useRef } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSpring, type SharedValue } from 'react-native-reanimated';
import { ROJ_GROUND_COLOUR, ROJ_H, ROJ_W, type RojCorner, type RojItem, type RojPage } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { Pressable } from '../theme/Pressable';
import { glide, settle } from '../theme/settle';
import { CornerButton, GROW, awayFrom, coverFrame, smallFrame, useCorner, type CornerSpot } from './corner';
import { PageLarge, PageSmall } from './RojPage';
import { smallAt } from './stage';

/**
 * The sides of a Roj: a photo alone, or two, the view and the face of a Rûbirû or a photo and its page of words. One fills
 * the frame and the other stands small in a corner. A tap on the small one makes it grow over the whole frame while the
 * other lands in its corner, so it is seen where each one went. The small one can be dragged to any corner, off whatever
 * it covers.
 */

/** The one that was large lands in the corner this long after the other started to grow. */
const LAND_AFTER_MS = 110;
/** How long what lies over a photo takes to go with it, and to come back once the photo has grown under it. */
const FADE_MS = 130;

/** One side: a picture, or a page of words. A picture beside words can have any shape; the two of a Rûbirû have the camera's. */
export type Side = { picture: string; anyShape?: true } | { page: RojPage };

/** A Roj's sides, the photo or the view first. None while its picture is not there. */
export function sidesOf({ picture, face, layers: { page } }: Pick<RojItem, 'picture' | 'layers'> & { face?: string | null }): Side[] {
  if (page) return [...(picture ? [{ picture, anyShape: true } as const] : []), { page }];
  return picture ? [picture, ...(face ? [face] : [])].map((uri) => ({ picture: uri })) : [];
}

const isPage = (side: Side | undefined): side is { page: RojPage } => side !== undefined && 'page' in side;

/** The colour behind a side, which shows as a hairline along its frame: a page's own. */
const behind = (side: Side): { backgroundColor: string } | null => (isPage(side) ? { backgroundColor: ROJ_GROUND_COLOUR[side.page.ground] } : null);

interface Shots {
  /** One or two; without any there is nothing to show. */
  sides: readonly Side[];
  /** Where the small one stands. */
  corner?: RojCorner;
  /** points to one unit of the Roj frame */
  scale: number;
  /** The second is the large one. */
  swapped?: boolean;
  onLoad?: () => void;
  onError?: () => void;
}

interface Hands {
  /** Makes the small side a button that trades places with the large one. */
  onSwap: () => void;
  swapLabel?: string;
  /** Lets the small side be dragged to another corner, other than those that are `shut`. */
  onCorner?: (corner: RojCorner) => void;
  shut?: readonly RojCorner[];
  /** A finger is on the small side, or has left it. */
  onHold?: (held: boolean) => void;
  /** Makes the page a button while it is the large side, called `pageLabel`. */
  onPage?: () => void;
  pageLabel?: string;
  /** The second side was put there just now, so it lands in its corner. */
  arrives?: boolean;
}

export function RojShots({ onSwap, ...shots }: Shots & Partial<Hands>): React.JSX.Element | null {
  const { sides, corner, scale, swapped = false, onLoad, onError } = shots;
  const [one, two] = sides;
  if (!one) return null;
  if (!two) return <Alone side={one} scale={scale} photo={null} onLoad={onLoad} onError={onError} />;
  // Another kind of second side is another pair.
  if (onSwap) return <Trading key={isPage(two) ? 'page' : 'face'} {...shots} one={one} two={two} swapped={swapped} onSwap={onSwap} />;
  const [large, small] = swapped ? [two, one] : [one, two];
  const { x, y } = smallAt(corner);
  return (
    <>
      <Alone side={large} scale={scale} photo={corner ?? 'top-left'} onLoad={onLoad} onError={onError} />
      <View style={[styles.frame, smallFrame(scale), behind(small), { left: x * scale, top: y * scale }]}>
        <Small side={small} scale={scale} />
      </View>
    </>
  );
}

/** A side that fills the frame and never moves. */
function Alone({ side, scale, photo, onLoad, onError }: { side: Side; scale: number; photo: RojCorner | null; onLoad?: () => void; onError?: () => void }): React.JSX.Element {
  if (isPage(side)) return <PageLarge page={side.page} photo={photo} scale={scale} />;
  return <Shot uri={side.picture} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} />;
}

function Small({ side, scale }: { side: Side; scale: number }): React.JSX.Element {
  return isPage(side) ? <PageSmall page={side.page} scale={scale} /> : <Shot uri={side.picture} style={StyleSheet.absoluteFill} />;
}

/** A side as it is drawn grown: the frame it grows in is wider than the Roj, so there is more of it on both sides. */
function Large({ side, scale, corner, onLoad, onError }: { side: Side; scale: number; corner: RojCorner; onLoad?: () => void; onError?: () => void }): React.JSX.Element {
  if (!isPage(side) && !side.anyShape) return <Shot uri={side.picture} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} />;
  const frame = coverFrame(scale);
  const inside = { position: 'absolute', left: -frame.left - frame.borderWidth, top: 0, width: ROJ_W * scale, height: ROJ_H * scale } as const;
  if (isPage(side)) {
    return (
      <View style={inside}>
        <PageLarge page={side.page} photo={corner} scale={scale} wide />
      </View>
    );
  }
  // A tall picture has nothing beyond the Roj's own sides, so it is drawn wider behind itself.
  return (
    <>
      <Shot uri={side.picture} style={StyleSheet.absoluteFill} />
      <Shot uri={side.picture} style={inside} onLoad={onLoad} onError={onError} />
    </>
  );
}

function Trading({
  one,
  two,
  corner,
  scale,
  swapped,
  onSwap,
  swapLabel,
  onCorner,
  shut,
  onHold,
  onPage,
  pageLabel,
  arrives = false,
  onLoad,
  onError,
}: Shots & Hands & { one: Side; two: Side; swapped: boolean }): React.JSX.Element {
  const sides = [one, two] as const;
  const large = swapped ? 1 : 0;
  /** The one whose picture is waited for: beside a page that is the photo, wherever it stands. */
  const awaited = isPage(sides[large]) ? 1 - large : large;
  const comes = useRef(arrives).current;
  // Each side is there twice: grown over the frame, and small in the corner, sharp at that size. `grown` says how
  // far the first has grown out of the corner, `landed` how far the second has landed in it.
  const grown = [useSharedValue(large === 0 ? 1 : 0), useSharedValue(large === 1 ? 1 : 0)] as const;
  const landed = [useSharedValue(large === 0 || comes ? 0 : 1), useSharedValue(large === 1 || comes ? 0 : 1)] as const;
  const { at, place, finger, taken, moves } = useCorner({ corner, scale, shut, onCorner, onHold });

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

  const box = smallFrame(scale);
  const shown = sides[large];

  return (
    <>
      {([large === 0 ? 1 : 0, large] as const).map((i) => (
        <Grown key={`large-${i}`} at={at} grown={grown[i]} scale={scale} colour={behind(sides[i])}>
          <Large side={sides[i]} scale={scale} corner={corner ?? 'top-left'} onLoad={i === awaited ? onLoad : undefined} onError={i === awaited ? onError : undefined} />
        </Grown>
      ))}
      {onPage && isPage(shown) ? <Pressable onPress={onPage} accessibilityRole="button" accessibilityLabel={pageLabel} testID="roj-page" style={StyleSheet.absoluteFill} /> : null}
      <GestureDetector gesture={finger}>
        <Moving.View {...taken} style={[styles.small, { width: box.width, height: box.height }, place]}>
          {([0, 1] as const).map((i) => (
            <Landed key={`small-${i}`} landed={landed[i]} scale={scale} colour={behind(sides[i])}>
              <Small side={sides[i]} scale={scale} />
            </Landed>
          ))}
          <CornerButton label={swapLabel} onPress={onSwap} moves={moves} radius={box.borderRadius} />
        </Moving.View>
      </GestureDetector>
    </>
  );
}

/** A side on its way between the corner and the whole frame. */
function Grown({ at, grown, scale, colour, children }: { at: CornerSpot; grown: SharedValue<number>; scale: number; colour: ReturnType<typeof behind>; children: React.ReactNode }): React.JSX.Element {
  const { x, y } = at;
  const grows = useAnimatedStyle(() => ({
    opacity: interpolate(grown.get(), [0, 0.001], [0, 1], Extrapolation.CLAMP),
    transform: awayFrom(x.get(), y.get(), grown.get(), scale),
  }));
  return (
    <Moving.View pointerEvents="none" style={[styles.frame, coverFrame(scale), colour, grows]}>
      {children}
    </Moving.View>
  );
}

/** A side landing in the corner. */
function Landed({ landed, scale, colour, children }: { landed: SharedValue<number>; scale: number; colour: ReturnType<typeof behind>; children: React.ReactNode }): React.JSX.Element {
  const lands = useAnimatedStyle(() => ({
    opacity: interpolate(landed.get(), [0, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: 0.7 + 0.3 * landed.get() }],
  }));
  return (
    <Moving.View pointerEvents="none" style={[styles.small, styles.frame, smallFrame(scale), colour, lands]}>
      {children}
    </Moving.View>
  );
}

/** What lies over a photo that has a page: while the words are the large side it is `away`, out of sight and out of reach. */
export function WithPhoto({ away, children }: { away: boolean; children: React.ReactNode }): React.JSX.Element {
  const here = useSharedValue(away ? 0 : 1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else here.set(away ? glide(0, FADE_MS) : withDelay(LAND_AFTER_MS, glide(1, FADE_MS)));
  }, [away, here]);
  const fades = useAnimatedStyle(() => ({ opacity: here.get() }));
  return (
    <Moving.View style={[StyleSheet.absoluteFill, fades]} pointerEvents={away ? 'none' : 'box-none'} {...(away ? decorative() : null)} testID="roj-over">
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
