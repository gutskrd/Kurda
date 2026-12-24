import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { PAGE_GROUND_LOOK, isRtlText, type PageGround, type PostSides as Sides, type RojCorner, type WritingFont } from '@kurda/shared';
import type { SlideImage } from '../composer/PostPictures';
import { useI18n } from '../i18n/I18nContext';
import { PictureStickerLayer, aspectOf } from '../letters/StickerArt';
import { TwoSides, type SideView } from '../sides/TwoSides';
import { insideCover, isUnder, type SidesFrame } from '../sides/frame';
import { Picture } from '../theme/Picture';
import { settle } from '../theme/settle';
import { fitted, spacing, typography } from '../theme/tokens';
import { PageArt, SetWords, WordsArt, inkOnPage } from './WordsArt';
import { PagePictures, pictureBox } from './page/PagePictures';
import type { PostSidesLayout, SidesRoom, WordsBeside } from './postSides';

/**
 * A post with two sides (postSides.ts): its pictures and its words on their painted page, one large and the other small
 * in a corner. A tap trades them and a finger moves the small one, for whoever looks; the writer chose which is large
 * when the post is come to. It fills a page of Home and the card of the post's own page.
 */

/** The words on the small side: large enough to be read, not only seen. */
const CARD_MOST = 22;
const CARD_LEAST = fitted(typography.sizes.text, 0.74);
const CARD_ROOM = { top: spacing.sm + 2, bottom: spacing.sm, left: spacing.sm + 2, right: spacing.sm };
/** The painting keeps a little ground of its own at the foot of so small a page. */
const CARD_BED = spacing.ms;

export interface PostWords {
  title?: string | null;
  text?: string | null;
  font: WritingFont;
}

export function PostSides({
  sides,
  words,
  set,
  images,
  layout,
  room,
  side,
  bed,
  rail = 0,
  mirrored = false,
  under,
  wordsLarge,
  onSwap,
  near = true,
  shade,
  dots,
  onHold,
  within,
  children,
}: {
  sides: Sides;
  words: PostWords;
  /** How the words are set (`setBeside`). */
  set: WordsBeside;
  images: readonly SlideImage[];
  layout: PostSidesLayout;
  /** The room a picture that does not fill the frame is shown in. */
  room: SidesRoom;
  /** What the words leave free on each side. */
  side: { left: number; right: number };
  bed: number;
  rail?: number;
  mirrored?: boolean;
  /** The painted ground pictures stand on. */
  under: PageGround;
  wordsLarge: boolean;
  onSwap: () => void;
  near?: boolean;
  /** Over the pictures, for what is read on them. */
  shade?: React.ReactNode;
  /** Where the dots of several pictures stand, from the frame's top. */
  dots?: number;
  /** A finger is on the small side, or has left it; without it the small side stays where it is. */
  onHold?: (held: boolean) => void;
  within?: (large: React.ReactNode) => React.ReactNode;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { t } = useI18n();
  const { frame, shut, first } = layout;
  const [moved, setMoved] = useState<RojCorner | null>(null);
  const corner = moved && !shut.includes(moved) ? moved : first;
  // The picture last looked at is the one that goes to the corner and comes back from it.
  const [shown, setShown] = useState(0);
  const image = images[Math.min(shown, images.length - 1)]!;
  const { small, width, height } = frame;
  const inner = { width: small.width - 2 * small.edge, height: small.height - 2 * small.edge };

  const picture: SideView = {
    live: true,
    colour: PAGE_GROUND_LOOK[under].colour,
    small: (
      <>
        {image.url ? <Picture uri={image.url} style={StyleSheet.absoluteFill} /> : null}
        <PictureStickerLayer stickers={image.stickers} uri={image.url} aspect={aspectOf(image)} fit="cover" box={inner} />
      </>
    ),
    large: <PagePictures images={images} width={width} height={height} room={room} near={near} onShown={setShown} rail={rail > 0} dots={dots} />,
    part: {
      place: { left: 0, ...pictureBox(image, { width, height }, room) },
      node: image.url ? <Picture uri={image.url} style={StyleSheet.absoluteFill} /> : null,
      behind: <PageArt ground={under} width={width} height={height} bed={bed} rail={rail} low mirrored={mirrored} />,
      over: shade,
    },
  };
  const written: SideView = {
    live: true,
    colour: PAGE_GROUND_LOOK[sides.ground].colour,
    small: <WordsArt ground={sides.ground} title={words.title} text={words.text} font={words.font} width={inner.width} height={inner.height} bed={CARD_BED} mirrored={isRtlText(words.title || words.text || '')} room={CARD_ROOM} most={CARD_MOST} least={CARD_LEAST} />,
    large: <WordsLarge ground={sides.ground} words={words} set={set} frame={frame} side={side} bed={bed} rail={rail} mirrored={mirrored} under={isUnder(corner)} />,
  };
  return (
    <TwoSides
      frame={frame}
      sides={[picture, written]}
      swapped={wordsLarge}
      corner={corner}
      shut={shut}
      onSwap={onSwap}
      swapLabel={t('roj.swapPage')}
      onCorner={onHold ? setMoved : undefined}
      onHold={onHold}
      within={within}
      testID="post-swap"
    >
      {children}
    </TwoSides>
  );
}

/** The words as the large side: they slide out of the small one's way as it goes to another corner. */
const WordsLarge = memo(function WordsLarge({
  ground,
  words,
  set,
  frame,
  side,
  bed,
  rail,
  mirrored,
  under,
}: {
  ground: PageGround;
  words: PostWords;
  set: WordsBeside;
  frame: SidesFrame;
  side: { left: number; right: number };
  bed: number;
  rail: number;
  mirrored: boolean;
  /** The small one stands at the top, with the words under it. */
  under: boolean;
}): React.JSX.Element {
  /** From words under the small one, 0, to words over it, 1. */
  const goes = useSharedValue(under ? 0 : 1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else goes.set(settle(under ? 0 : 1));
  }, [under, goes]);
  const [low, high] = [set.under - set.height / 2, set.over - set.height / 2];
  const stands = useAnimatedStyle(() => ({ transform: [{ translateY: low + (high - low) * goes.get() }] }));
  const { inside, beside } = useMemo(() => ({ inside: insideCover(frame), beside: Math.max(0, insideCover(frame).left) }), [frame]);
  return (
    <View style={inside}>
      <PageArt ground={ground} width={frame.width} height={frame.height} bed={bed} rail={rail} low beside={beside} mirrored={mirrored} />
      <Moving.View style={[styles.words, side, { height: set.height }, stands]}>
        <SetWords title={words.title} text={words.text} fit={set.fit} ink={inkOnPage(ground)} font={words.font} room={set.height} />
      </Moving.View>
    </View>
  );
});

const styles = StyleSheet.create({
  words: { position: 'absolute', top: 0, justifyContent: 'center' },
});
