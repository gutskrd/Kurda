import { StyleSheet, View } from 'react-native';
import { drawnOn, paperColors, paperOfPost, type LetterDecor, type LetterPaper } from '@kurda/shared';
import { PictureStickerLayer, aspectOf } from '../letters/StickerArt';
import { stickersOn } from '../letters/stickerKit';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Picture } from '../theme/Picture';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, radii, spacing, typography } from '../theme/tokens';
import { PAGE_INK, WordsOnPaper, inkOver } from './PaperPage';
import { PostOnPaper } from './PostPaper';
import { sidesOf } from './postSides';
import { feedImages, type FeedItem } from './types';

/**
 * What a post is of, small: on a tile of the profile and a card of Community. Its first picture with its stickers, or its
 * words on their paper; of two sides, the one its writer made large with the other small in a corner, as on its page. A
 * sheet with something drawn on it is shown small.
 */

const ROOM = { top: spacing.sm, bottom: spacing.sm, left: spacing.sm, right: spacing.sm };
const LEAST = fitted(typography.sizes.text, 0.88);
/** The mark for several pictures. */
const SEVERAL = 20;
/** The other side's width as a share of the whole's, and the least and most of it. */
const OTHER = { share: 0.27, least: 34, most: 60, tall: 4 / 3 };
const otherWide = (width: number): number => Math.round(Math.min(OTHER.most, Math.max(OTHER.least, width * OTHER.share)));

export interface SmallPost {
  picture: { url: string; aspect: number | null } | null;
  drawn: LetterDecor | null;
  paper: LetterPaper;
  /** The ink of what stands over it. */
  ink: string;
  /** There are more pictures than the one shown. */
  several: boolean;
  /** The other of two sides: its picture, or the words' paper. */
  other: { url: string } | { paper: LetterPaper } | null;
}

export function smallPost(item: FeedItem): SmallPost {
  const pictures = feedImages(item);
  const sides = sidesOf(item);
  const first = sides?.front === 'words' ? undefined : pictures[0];
  const paper = paperOfPost(item);
  return {
    picture: first ? { url: first.url, aspect: aspectOf(first) } : null,
    drawn: !first && !sides && drawnOn(item.decor) ? (item.decor ?? null) : null,
    paper,
    ink: first ? PAGE_INK.light : inkOver(paper),
    several: Boolean(first) && pictures.length > 1,
    other: !sides ? null : first ? { paper } : pictures[0] ? { url: pictures[0].url } : null,
  };
}

/** The ground a small post stands on until its picture has come, or its own paper. */
export function useSmallGround(small: SmallPost): string {
  const { colors } = useTheme();
  return small.picture ? colors.controlTrack : paperColors(small.paper).sheet;
}

export function PostArt({
  item,
  small,
  size,
  bed = 0,
  fold = 0,
  whole = false,
}: {
  item: FeedItem;
  small: SmallPost;
  size: { width: number; height: number };
  /** What lies over its foot, and the size of the corner turned up there. */
  bed?: number;
  fold?: number;
  /** A titled text shows its first words too, where there is room to read them. */
  whole?: boolean;
}): React.JSX.Element {
  const dir = useDirection();
  if (small.picture) {
    const { url, aspect } = small.picture;
    return (
      <>
        <Picture uri={url} fade style={[styles.fill, item.review === 'held' ? styles.held : null]} />
        <PictureStickerLayer stickers={stickersOn(item.decor?.stickers, 0)} uri={url} aspect={aspect} fit="cover" box={size} />
      </>
    );
  }
  if (small.drawn) return <PostOnPaper body={item.excerpt ?? ''} decor={small.drawn} fill={size.height} />;
  return (
    <WordsOnPaper
      paper={small.paper}
      title={item.title}
      text={item.title && !whole ? null : item.excerpt}
      {...size}
      bed={bed}
      fold={fold}
      mirrored={dir.rtl}
      room={small.other ? { ...ROOM, top: spacing.sm * 2 + Math.round(otherWide(size.width) * OTHER.tall) } : ROOM}
      most={typography.sizes.title}
      least={LEAST}
    />
  );
}

/** That there is more than is shown, in the top corner: a mark for several pictures, or the other side small. */
export function SmallMark({ small, width }: { small: SmallPost; width: number }): React.JSX.Element | null {
  const dir = useDirection();
  const { several, other } = small;
  const corner = dir.rtl ? styles.left : styles.right;
  if (other) {
    const wide = otherWide(width);
    const size = { width: wide, height: Math.round(wide * OTHER.tall) };
    return (
      <View style={[styles.corner, styles.other, corner, size]} pointerEvents="none" testID="small-other">
        {'url' in other ? <Picture uri={other.url} style={styles.fill} /> : <SmallSheet paper={other.paper} width={wide} />}
      </View>
    );
  }
  if (!several) return null;
  return (
    <View style={[styles.corner, corner]} pointerEvents="none" testID="small-several">
      <Icon name="pictures" size={SEVERAL + 2} color={PAGE_INK.dark} style={styles.rim} />
      <Icon name="pictures" size={SEVERAL} color={PAGE_INK.light} />
    </View>
  );
}

/** A written sheet too small to read: its paper with a few lines in its ink. */
function SmallSheet({ paper, width }: { paper: LetterPaper; width: number }): React.JSX.Element {
  const { sheet, ink } = paperColors(paper);
  const line = { height: Math.max(2, Math.round(width * 0.06)), backgroundColor: ink };
  return (
    <View style={[styles.fill, styles.sheet, { backgroundColor: sheet, paddingHorizontal: width * 0.16, gap: width * 0.12 }]}>
      <View style={[styles.line, line, styles.long]} />
      <View style={[styles.line, line]} />
      <View style={[styles.line, line, styles.short]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  held: { opacity: 0.55 },
  corner: { position: 'absolute', top: spacing.sm },
  left: { left: spacing.sm },
  right: { right: spacing.sm },
  // A thin rim, so the white mark is seen on snow and sky too.
  rim: { position: 'absolute', left: -1, top: -0.5, opacity: 0.3 },
  other: { borderWidth: 2, borderColor: PAGE_INK.light, borderRadius: radii.xs, overflow: 'hidden' },
  sheet: { justifyContent: 'center' },
  line: { width: '100%', borderRadius: radii.pill, opacity: 0.75 },
  long: { width: '86%' },
  short: { width: '58%' },
});
