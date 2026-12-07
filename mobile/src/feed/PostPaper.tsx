import { memo, useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PAPER_H, PAPER_RULE, PAPER_SIDE, PAPER_TOP, PAPER_W, isPlainDecor, type LetterDecor } from '@kurda/shared';
import { ArabicScript, Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { radii, spacing, typography } from '../theme/tokens';
import { NoteMark, PaperPicture, describePaper, useSheetColors, useSheetWidth, writingDirection, writingFrame, writingType } from '../letters/PaperSheet';
import { WRITING_FOOT, WRITING_TOP } from '../letters/paperKit';
import { faceStyle, fontOf, useWritingFaces } from '../writing/faces';

/**
 * A post written on paper (shared checkPostDecor), read as a letter is (letters/PaperSheet.tsx): its words on the sheet
 * in their face, with the drawing and the notes. On a card the sheet is at most as tall as it is wide and fades where
 * the post goes on; on the post's own page it is whole. Over pictures a post carries only its face and paper colour,
 * so its words sit on a strip of that colour instead. The website reads a post the same way.
 */

/** Whether a post's decor shows at all: a plain one, or none from an older API, leaves the post as it always was. */
export function decorated(decor: LetterDecor | null | undefined): decor is LetterDecor {
  return Boolean(decor?.paper) && !isPlainDecor(decor!);
}

/** The shortest sheet on a card: the top margin, three lines and the foot. */
const CARD_LEAST = PAPER_TOP + PAPER_RULE * 3 + PAPER_SIDE;
/** The tallest sheet on a card: a square, so a post on paper takes no more of the wall than one with a picture. */
const CARD_MOST = PAPER_W;
/** The shortest sheet on the post's own page, and the step a longer one grows by. */
const HALF_PAGE = PAPER_H / 2;
/** How far the fade at a cut card's foot reaches, in page units. */
const FADE = PAPER_RULE * 2.5;

/** How far down the drawing and notes reach, in page units. */
function deepestOf(decor: LetterDecor): number {
  let deepest = 0;
  for (const s of decor.strokes) for (let i = 1; i < s.points.length; i += 2) deepest = Math.max(deepest, s.points[i]!);
  for (const n of decor.notes) deepest = Math.max(deepest, n.y + PAPER_RULE);
  return deepest;
}

/** A post on its paper: on a card (`card`), or whole on its own page. */
export const PostOnPaper = memo(function PostOnPaper({
  body,
  decor,
  card = false,
  testID,
}: {
  body: string;
  decor: LetterDecor;
  card?: boolean;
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
  const words = scale > 0 && written > 0 ? WRITING_TOP + written / scale + WRITING_FOOT : 0;
  const reach = Math.max(words, deepest);
  // It grows by whole lines on a card, never past a square, and by half pages on the post's own page.
  const length = card
    ? Math.min(CARD_MOST, Math.max(CARD_LEAST, Math.ceil(reach / PAPER_RULE) * PAPER_RULE))
    : Math.max(HALF_PAGE, Math.ceil(reach / HALF_PAGE) * HALF_PAGE);
  const cut = card && reach > CARD_MOST;
  const described = describePaper(t, decor);
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityLabel={described}
      style={[styles.sheet, { height: length * scale, backgroundColor: colors.sheet, borderColor: colors.edge }]}
      testID={testID}
    >
      <PaperPicture paper={paper} strokes={decor.strokes} length={length} width={width} />
      <View pointerEvents="none" style={writingFrame(paper.style, scale)}>
        <ArabicScript.Provider value={false}>
          <Text
            allowFontScaling={false}
            onLayout={(e) => setWritten(e.nativeEvent.layout.height)}
            style={[writingType(scale, fontOf(paper), body), writingDirection(body, rtl), { color: colors.ink }]}
            testID={testID ? `${testID}-words` : undefined}
          >
            {body}
          </Text>
        </ArabicScript.Provider>
      </View>
      {decor.notes.map((note, i) => (
        <NoteMark key={i} note={note} tone={paper.tone} scale={scale} label={t('letters.paper.noteSaid', { text: note.text })} />
      ))}
      {cut ? (
        <LinearGradient
          pointerEvents="none"
          colors={[`${colors.sheet}00`, colors.sheet]}
          style={[styles.fade, { height: FADE * scale }]}
          testID={testID ? `${testID}-fade` : undefined}
        />
      ) : null}
    </View>
  );
});

/** The type of a post's words on its strip: its face, at the app's size, in its paper's ink. */
export function useStripType(decor: LetterDecor, text: string, size: number = typography.sizes.text, lineHeight?: number): TextStyle {
  useWritingFaces();
  const colors = useSheetColors(decor.paper);
  return useMemo(() => ({ ...faceStyle(fontOf(decor.paper), text, size, lineHeight), color: colors.ink }), [decor.paper, text, size, lineHeight, colors.ink]);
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
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  strip: { borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, gap: spacing.xs },
});
