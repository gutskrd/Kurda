import { useEffect, useMemo, useRef } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue, withDelay } from 'react-native-reanimated';
import { ROJ_GROUND_COLOUR, type RojCorner, type RojItem, type RojPage } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { LAND_AFTER_MS, StillSides, TwoSides } from '../sides/TwoSides';
import { insideCover, type SidesFrame } from '../sides/frame';
import { Pressable } from '../theme/Pressable';
import { glide } from '../theme/settle';
import { PageLarge, PageSmall } from './RojPage';
import { rojSides } from './stage';

/**
 * The sides of a Roj: a photo alone, or two, the view and the face of a Rûbirû or a photo and its page of words. One fills
 * the frame and the other stands small in a corner, traded with a tap and dragged where it is wanted (sides/TwoSides.tsx).
 */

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
const behind = (side: Side): string | undefined => (isPage(side) ? ROJ_GROUND_COLOUR[side.page.ground] : undefined);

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
  const { sides, corner = 'top-left', scale, swapped = false, onLoad, onError } = shots;
  const frame = useMemo(() => rojSides(scale), [scale]);
  const [one, two] = sides;
  if (!one) return null;
  if (!two) return <Alone side={one} scale={scale} photo={null} onLoad={onLoad} onError={onError} />;
  // Another kind of second side is another pair.
  if (onSwap) return <Trading key={isPage(two) ? 'page' : 'face'} {...shots} frame={frame} one={one} two={two} corner={corner} swapped={swapped} onSwap={onSwap} />;
  const [large, small] = swapped ? [two, one] : [one, two];
  return (
    <StillSides
      frame={frame}
      corner={corner}
      colour={behind(small)}
      large={<Alone side={large} scale={scale} photo={corner} onLoad={onLoad} onError={onError} />}
      small={<Small side={small} scale={scale} />}
    />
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
function Large({ side, scale, frame, corner, onLoad, onError }: { side: Side; scale: number; frame: SidesFrame; corner: RojCorner; onLoad?: () => void; onError?: () => void }): React.JSX.Element {
  if (!isPage(side) && !side.anyShape) return <Shot uri={side.picture} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} />;
  const inside = insideCover(frame);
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
  frame,
  corner,
  scale,
  swapped,
  onPage,
  pageLabel,
  onLoad,
  onError,
  ...hands
}: Omit<Shots, 'sides'> & Hands & { one: Side; two: Side; frame: SidesFrame; corner: RojCorner; swapped: boolean }): React.JSX.Element {
  const both = [one, two] as const;
  const large = swapped ? 1 : 0;
  /** The one whose picture is waited for: beside a page that is the photo, wherever it stands. */
  const awaited = isPage(both[large]) ? 1 - large : large;
  const view = (i: 0 | 1): React.ComponentProps<typeof TwoSides>['sides'][number] => ({
    large: <Large side={both[i]} scale={scale} frame={frame} corner={corner} onLoad={i === awaited ? onLoad : undefined} onError={i === awaited ? onError : undefined} />,
    small: <Small side={both[i]} scale={scale} />,
    colour: behind(both[i]),
  });
  return (
    <TwoSides {...hands} frame={frame} sides={[view(0), view(1)]} corner={corner} swapped={swapped} testID="roj-swap">
      {onPage && isPage(both[large]) ? <Pressable onPress={onPage} accessibilityRole="button" accessibilityLabel={pageLabel} testID="roj-page" style={StyleSheet.absoluteFill} /> : null}
    </TwoSides>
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
