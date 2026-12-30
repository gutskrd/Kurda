import { memo, useContext, useEffect, useMemo, useState } from 'react';
import { PixelRatio, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DEFAULT_WRITING_FONT, PAPER_H, PAPER_RULE, PAPER_W, drawnOn, isPlainDecor, mentionInk, paperLay, paperOfPost, sheetOfPost, type LetterDecor } from '@kurda/shared';
import { PictureViewer, type PictureOwner } from '../composer/PictureViewer';
import type { SlideImage } from '../composer/PostPictures';
import { ArabicScript } from '../theme/Text';
import { MentionText, PaperMentions, useNamesTouch } from '../social/MentionText';
import { useI18n } from '../i18n/I18nContext';
import { radii, spacing, typography } from '../theme/tokens';
import { PaperPrint } from '../letters/PaperPrint';
import { NoteMark, PaperPicture, StrokeLines, describePaper, useSheetColors, useSheetWidth, writingDirection, writingFrame, writingType } from '../letters/PaperSheet';
import { StickerLayer } from '../letters/StickerArt';
import { paperStickers } from '../letters/stickerKit';
import { faceStyle, fontOf, pastLines, underLastLine, useWritingFaces } from '../writing/faces';
import { wideOf } from '../writing/setting';

/**
 * A post written on paper (shared checkPostDecor), read as a letter is (letters/PaperSheet.tsx): its words on the sheet
 * in their face, with the drawing, the notes and the stickers. On a card the sheet is at most as tall as it is wide and fades where
 * the post goes on; on the post's own page it is whole. A post whose writer chose no paper has one of the ready-made ones
 * (`sheetFor`). Over pictures a post carries only its face and paper colour, so its words sit on a strip of that colour.
 */

/**
 * Whether a post with pictures was given a paper for its caption: a plain one, or none, leaves the caption as it always
 * was. Stickers on its pictures are on the pictures, and two sides have a sheet of their own, so neither puts a strip
 * under the words.
 */
export function decorated(decor: LetterDecor | null | undefined): decor is LetterDecor {
  return Boolean(decor?.paper) && !isPlainDecor({ ...decor!, sides: undefined, stickers: paperStickers(decor!.stickers) });
}

/** The sheet a post is read on where it has no pictures (shared `sheetOfPost`), its words measured in their own face. */
export function sheetFor(post: { id: string; decor?: LetterDecor | null }, title: string | null | undefined, body: string | null | undefined): LetterDecor {
  const words = [title, body].filter(Boolean).join('\n');
  return sheetOfPost(post, words, wideOf(fontOf(paperOfPost(post)), words));
}

/** The fewest lines a sheet has on a card. */
const CARD_LINES = 2;
/** The tallest sheet on a card: a square, so a post on paper takes no more of the wall than one with a picture. */
const CARD_MOST = PAPER_W;
/** The shortest sheet on the post's own page, and the step a longer one grows by. */
const HALF_PAGE = PAPER_H / 2;
/** How far the fade at a cut card's foot reaches, in lines. */
const FADE = 1.6;

/** The paper a card keeps under a drawing, for the width of its lowest line and a little more. */
const UNDER_DRAWING = PAPER_RULE / 2;
/** The room under the words on a card, as a share of a sheet's. */
const CARD_FOOT = 0.6;
/** A title's size beside its words', which its line still holds. */
const TITLE_SHARE = 1.16;
/** The room under a typed title, in lines. */
const TITLE_ROOM = 0.6;

const NO_PICTURES: readonly SlideImage[] = [];

/** How far down the drawing, notes and stickers reach, in page units. */
function deepestOf(decor: LetterDecor): number {
  let deepest = 0;
  for (const s of decor.strokes) for (let i = 1; i < s.points.length; i += 2) deepest = Math.max(deepest, s.points[i]!);
  for (const n of decor.notes) deepest = Math.max(deepest, n.y + PAPER_RULE);
  for (const k of paperStickers(decor.stickers)) deepest = Math.max(deepest, k.y + k.size / 2);
  return deepest;
}

/** A post's sheets are shown as they were laid out, whole and never grown or cut, where several people made it or photos lie on them. */
export const madeWhole = (post: { makers?: readonly unknown[] }, decor: Pick<LetterDecor, 'photos'>): boolean => Boolean(post.makers?.length || decor.photos?.length);

/** What is on the sheet goes down past what a card shows of it. */
export const fillsSheet = (decor: LetterDecor): boolean => deepestOf(decor) > CARD_MOST;

/** A post on its paper: on a card (`card`), or whole on its own page. */
export const PostOnPaper = memo(function PostOnPaper({
  title,
  body,
  decor,
  card = false,
  snug = false,
  within = false,
  fill,
  bare = false,
  least = 0,
  whole = false,
  drawing,
  pictures = NO_PICTURES,
  by,
  onLength,
  onCut,
  testID,
}: {
  /** Written above the words, on the sheet's own lines. */
  title?: string | null;
  body: string;
  decor: LetterDecor;
  card?: boolean;
  /** Whole, but ending under its words: what they ask stands right beneath. */
  snug?: boolean;
  /** Laid on a larger sheet of the same paper, which has the edge. */
  within?: boolean;
  /** The height, in points, of a small picture of the sheet that it fills from the top. */
  fill?: number;
  /** Beside the pages looked at: only its words are laid out, to tell its length. */
  bare?: boolean;
  /** The least it is long, in page units, and what it is told of the length its own page needs. */
  least?: number;
  /** The sheet is one page long whatever is on it (`madeWhole`, `fillsSheet`). */
  whole?: boolean;
  /** Shows the drawing in its own way, on a sheet this long and wide (`DrawnSheet`). */
  drawing?: (length: number, width: number) => React.ReactNode;
  /** The post's pictures, some of which may lie on this sheet as prints. */
  pictures?: readonly SlideImage[];
  /** On the post's own page: whose pictures they are, and a tap shows a print large. */
  by?: PictureOwner;
  onLength?: (length: number) => void;
  /** Told whether the post goes on past its card, for a page that offers the rest itself. */
  onCut?: (cut: boolean) => void;
  testID?: string;
}): React.JSX.Element {
  const { t, rtl } = useI18n();
  useWritingFaces();
  const paper = decor.paper;
  const colors = useSheetColors(paper);
  const [width, setWidth] = useSheetWidth();
  const [written, setWritten] = useState(0);
  const scale = width / PAPER_W;
  const deepest = useMemo(() => deepestOf(decor), [decor]);
  const stickers = useMemo(() => paperStickers(decor.stickers), [decor.stickers]);
  const lay = useMemo(() => paperLay(paper), [paper]);
  const titleSize = lay.text * TITLE_SHARE * scale;
  const words = scale > 0 && written > 0 ? lay.top + written / scale + lay.foot * (card || snug ? CARD_FOOT : 1) : 0;
  const reach = Math.max(words, card && deepest > 0 ? deepest + UNDER_DRAWING : deepest);
  // It grows by whole lines on a card, never past a square, and by half pages on the post's own page.
  const lines = Math.max(lay.top + CARD_LINES * lay.rule + lay.foot * CARD_FOOT, Math.ceil(reach));
  const own = whole ? PAPER_H : card ? Math.min(CARD_MOST, lines) : snug ? lines : Math.max(HALF_PAGE, Math.ceil(reach / HALF_PAGE) * HALF_PAGE);
  const length = fill !== undefined && scale > 0 ? fill / scale : Math.max(own, least);
  useEffect(() => void onLength?.(own), [own, onLength]);
  const cut = card && (whole ? words > PAPER_H : reach > CARD_MOST);
  useEffect(() => void onCut?.(cut), [cut, onCut]);
  const described = describePaper(t, decor);
  const called = useContext(PaperMentions);
  const touch = useNamesTouch();
  const names = mentionInk(paper);
  const typed = fontOf(paper) === 'typewriter' ? colors.ink : undefined;
  const [seen, setSeen] = useState<number | null>(null);
  const image = seen === null ? undefined : pictures[seen];
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityLabel={described}
      style={[styles.sheet, { height: length * scale, backgroundColor: colors.sheet, borderColor: within ? 'transparent' : colors.edge }]}
      testID={testID}
    >
      {bare ? null : (
        <>
          <PaperPicture paper={paper} length={length} width={width} />
          {decor.photos?.map((photo) => (
            <PaperPrint
              key={photo.picture}
              photo={photo}
              image={pictures[photo.picture]}
              scale={scale}
              place={t('composer.picture.label', { n: photo.picture + 1, total: pictures.length })}
              onPress={by ? () => setSeen(photo.picture) : undefined}
            />
          ))}
          {decor.strokes.length > 0 && width > 0 ? (drawing?.(length, width) ?? <StrokeLines strokes={decor.strokes} tone={paper.tone} length={length} width={width} />) : null}
        </>
      )}
      <View pointerEvents={touch} style={writingFrame(paper, scale)}>
        <ArabicScript.Provider value={false}>
          <View onLayout={(e) => setWritten(e.nativeEvent.layout.height)}>
            {title ? (
              <MentionText
                text={title}
                {...called}
                look={names}
                typed={typed}
                allowFontScaling={false}
                style={[
                  faceStyle(fontOf(paper), title, titleSize, lay.rule * scale),
                  pastLines(titleSize),
                  fontOf(paper) === DEFAULT_WRITING_FONT && styles.title,
                  writingDirection(title, rtl),
                  { color: colors.ink },
                  // Typed in one size and weight, a title is told by the room under it; where something is drawn, the words keep their lines.
                  typed && body && !drawnOn(decor) ? { marginBottom: lay.rule * TITLE_ROOM * scale - underLastLine(titleSize) } : null,
                ]}
              />
            ) : null}
            {body ? (
              <MentionText
                text={body}
                {...called}
                look={names}
                typed={typed}
                allowFontScaling={false}
                style={[writingType(scale, paper, body), pastLines(lay.text * scale), writingDirection(body, rtl), { color: colors.ink }]}
                testID={testID ? `${testID}-words` : undefined}
              />
            ) : null}
          </View>
        </ArabicScript.Provider>
      </View>
      {bare ? null : (
        <>
          {decor.notes.map((note, i) => (
            <NoteMark key={i} note={note} tone={paper.tone} scale={scale} label={t('letters.paper.noteSaid', { text: note.text })} />
          ))}
          <StickerLayer stickers={stickers} frame={{ scale, left: 0, top: 0 }} testID={testID ? `${testID}-stickers` : undefined} />
        </>
      )}
      {cut ? (
        <LinearGradient
          pointerEvents="none"
          colors={[`${colors.sheet}00`, colors.sheet]}
          style={[styles.fade, { height: FADE * lay.rule * scale }]}
          testID={testID ? `${testID}-fade` : undefined}
        />
      ) : null}
      {image ? <PictureViewer images={[image]} start={0} by={by} onClose={() => setSeen(null)} /> : null}
    </View>
  );
});

/** The type of a post's words on its strip: its face, at the app's size, in its paper's ink. */
export function useStripType(decor: LetterDecor, text: string, size: number = typography.sizes.text, lineHeight?: number): TextStyle {
  useWritingFaces();
  const colors = useSheetColors(decor.paper);
  const seen = size * PixelRatio.getFontScale();
  return useMemo(() => ({ ...faceStyle(fontOf(decor.paper), text, size, lineHeight), ...pastLines(seen), color: colors.ink }), [decor.paper, text, size, lineHeight, seen, colors.ink]);
}

/** A post's words over its pictures, on a strip of its paper's colour; the words inside take `useStripType`. */
export function PostStrip({
  decor,
  style,
  testID,
  children,
}: {
  decor: LetterDecor;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const colors = useSheetColors(decor.paper);
  return (
    <View style={[styles.strip, { backgroundColor: colors.sheet, borderColor: colors.edge }, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Barely rounded corners, and a hairline where the paper meets the screen, as a letter's sheet.
  sheet: { alignSelf: 'stretch', overflow: 'hidden', borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth },
  title: { fontWeight: typography.weights.bold },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  strip: { borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, gap: spacing.xs },
});
