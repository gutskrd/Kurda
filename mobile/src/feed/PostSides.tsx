import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { isRtlText, mentionInk, paperColors, type LetterPaper, type RojCorner } from '@kurda/shared';
import type { SlideImage } from '../composer/PostPictures';
import { useI18n } from '../i18n/I18nContext';
import { PictureStickerLayer, aspectOf } from '../letters/StickerArt';
import { TwoSides, type SideView } from '../sides/TwoSides';
import { insideCover, isUnder, type SidesFrame } from '../sides/frame';
import { NamesShown } from '../social/MentionText';
import { Picture } from '../theme/Picture';
import { settle } from '../theme/settle';
import { fitted, spacing, typography } from '../theme/tokens';
import { fontOf } from '../writing/faces';
import { PaperArt, PictureBed, SetWords, WordsOnPaper, linesUnder, useLaid } from './PaperPage';
import { PagePictures, pictureBox } from './page/PagePictures';
import type { PostSidesLayout, SidesRoom, WordsBeside } from './postSides';

/**
 * A post with two sides (postSides.ts): its pictures and its words on their sheet of paper, one large and the other small
 * in a corner. A tap trades them and a finger moves the small one, for whoever looks; the writer chose which is large
 * when the post is come to. It fills a page of Home and the card of the post's own page.
 */

/** The words on the small side: large enough to be read, not only seen. */
const CARD_MOST = 22;
const CARD_LEAST = fitted(typography.sizes.text, 0.74);
const CARD_ROOM = { top: spacing.sm + 2, bottom: spacing.sm, left: spacing.sm + 2, right: spacing.sm };

export interface PostWords {
  title?: string | null;
  text?: string | null;
  /** What they are written on. */
  paper: LetterPaper;
}

export function PostSides({
  words,
  set,
  images,
  layout,
  room,
  side,
  head = 0,
  bed,
  rail = 0,
  mirrored = false,
  under,
  wordsLarge,
  onSwap,
  near = true,
  front = near,
  shade,
  dots,
  land,
  onShown,
  onHold,
  within,
  children,
}: {
  words: PostWords;
  /** How the words are set (`setBeside`). */
  set: WordsBeside;
  images: readonly SlideImage[];
  layout: PostSidesLayout;
  /** The room a picture that does not fill the frame is shown in. */
  room: SidesRoom;
  /** What the words leave free on each side. */
  side: { left: number; right: number };
  /** What lies over the page's head and foot. */
  head?: number;
  bed: number;
  rail?: number;
  mirrored?: boolean;
  /** The paper pictures are laid on. */
  under: LetterPaper;
  wordsLarge: boolean;
  onSwap: () => void;
  near?: boolean;
  /** It is on the page looked at, where its pictures turn like an album's. */
  front?: boolean;
  /** Over the pictures, for what is read on them. */
  shade?: React.ReactNode;
  /** Where the dots of several pictures stand, from the frame's top. */
  dots?: number;
  /** The picture to go to at once, each time another is given, and what is told which of them is shown. */
  land?: { at: number } | null;
  onShown?: (index: number) => void;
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
  const look = (index: number): void => {
    setShown(index);
    onShown?.(index);
  };
  const image = images[Math.min(shown, images.length - 1)]!;
  const { small, width, height } = frame;
  const inner = { width: small.width - 2 * small.edge, height: small.height - 2 * small.edge };

  const picture: SideView = {
    live: true,
    colour: paperColors(under).sheet,
    small: (
      <>
        {image.url ? <Picture uri={image.url} small={image.small} style={StyleSheet.absoluteFill} /> : null}
        <PictureStickerLayer stickers={image.stickers} uri={image.url} aspect={aspectOf(image)} fit="cover" box={inner} />
      </>
    ),
    large: <PagePictures images={images} width={width} height={height} room={room} near={near} front={front} under={under} land={land} onShown={look} rail={rail > 0} dots={dots} />,
    part: {
      place: { left: 0, ...pictureBox(image, { width, height }, room) },
      node: image.url ? <Picture uri={image.url} small={image.small} style={StyleSheet.absoluteFill} /> : null,
      behind: <PictureBed paper={under} />,
      over: shade,
    },
  };
  const written: SideView = {
    live: true,
    colour: paperColors(words.paper).sheet,
    small: (
      <NamesShown>
        <WordsOnPaper {...words} width={inner.width} height={inner.height} mirrored={isRtlText(words.title || words.text || '')} room={CARD_ROOM} most={CARD_MOST} least={CARD_LEAST} />
      </NamesShown>
    ),
    large: <WordsLarge words={words} set={set} frame={frame} side={side} head={head} bed={bed} rail={rail} mirrored={mirrored} under={isUnder(corner)} />,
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
  words,
  set,
  frame,
  side,
  head,
  bed,
  rail,
  mirrored,
  under,
}: {
  words: PostWords;
  set: WordsBeside;
  frame: SidesFrame;
  side: { left: number; right: number };
  head: number;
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
  const [laid, onLaid] = useLaid(set.fit, Boolean(words.title));
  const low = set.under - set.height / 2;
  // It moves by whole lines, so the words stand on the paper's lines at either end.
  const high = low - Math.round((set.under - set.over) / laid.line) * laid.line;
  const { step, from, above } = linesUnder(low + Math.max(0, (set.height - laid.height) / 2) + laid.text, laid, Boolean(words.title));
  const lines = useMemo(() => ({ step, from, above }), [step, from, above]);
  const stands = useAnimatedStyle(() => ({ transform: [{ translateY: low + (high - low) * goes.get() }] }));
  const { inside, beside } = useMemo(() => ({ inside: insideCover(frame), beside: Math.max(0, insideCover(frame).left) }), [frame]);
  return (
    <View style={inside}>
      <PaperArt paper={words.paper} width={frame.width} height={frame.height} lines={lines} top={head} bed={bed} rail={rail} beside={beside} mirrored={mirrored} />
      <Moving.View style={[styles.words, side, { height: set.height }, stands]}>
        <SetWords title={words.title} text={words.text} fit={set.fit} ink={paperColors(words.paper).ink} names={mentionInk(words.paper)} font={fontOf(words.paper)} room={set.height} onLaid={onLaid} />
      </Moving.View>
    </View>
  );
});

const styles = StyleSheet.create({
  words: { position: 'absolute', top: 0, justifyContent: 'center' },
});
