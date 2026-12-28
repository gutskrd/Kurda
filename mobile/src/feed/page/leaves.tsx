import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { drawnOn, evenText, mentionInk, pageDecor, type LetterDecor, type LetterPaper, type Mention, type PageWords } from '@kurda/shared';
import { useDirection } from '../../reports/direction';
import { MentionText } from '../../social/MentionText';
import { fontScaleCap, spacing, typography } from '../../theme/tokens';
import { UnderSheet, WordsOnPaper, inkOver, settleWords, type WordsRoom } from '../PaperPage';
import { PostOnPaper } from '../PostPaper';
import { sheetLook } from '../sheetLook';
import type { FeedItem } from '../types';
import { PageSlides } from './PageSlides';

/**
 * The pages of a text on its page of Home: one for most, and for a text written over several each fills the page and is
 * turned to. All are on the one paper, in one size of writing. A page somebody drew on is shown as the sheet it was made on.
 */

export interface Leaf extends Pick<PageWords, 'text' | 'goesOn'> {
  /** On the first page alone. */
  title: string | null;
  /** The sheet with what is drawn, noted or stuck on it. */
  drawn: LetterDecor | null;
}

/** A post's pages, from what its page was sent of each. */
export function leavesOf(item: FeedItem & { words?: PageWords }): Leaf[] {
  const { decor, title, words = { text: item.excerpt, goesOn: false } } = item;
  return [words, ...(words.more ?? [])].map(({ text, goesOn }, i) => {
    const sheet = decor && pageDecor(decor, i);
    return { text, goesOn, title: i === 0 ? title : null, drawn: drawnOn(sheet) ? sheet : null };
  });
}

export interface LeafSetting {
  paper: LetterPaper;
  width: number;
  height: number;
  head: number;
  bed: number;
  room: WordsRoom;
  most: number;
  least: number;
}

/** The largest the words of each page may be set, and whether one of them has more than its page shows. */
export function settleLeaves(leaves: readonly Leaf[], setting: LeafSetting): { textMost: number[]; cut: boolean } {
  const written = leaves.map(({ title, text, drawn }) => ({ text: drawn ? null : text, fit: settleWords({ ...setting, title, text: drawn ? null : text }).fit }));
  return { textMost: evenText(written), cut: leaves.some((leaf) => leaf.goesOn) || written.some(({ fit }) => fit.cut) };
}

/** A page with something drawn on its sheet, which keeps its measure and lies on the page as it was made. */
export function DrawnLeaf({
  paper,
  title,
  text,
  drawn,
  room,
  mentions,
  onCut,
}: {
  paper: LetterPaper;
  title: string | null;
  text: string | null;
  drawn: LetterDecor;
  room: WordsRoom;
  mentions?: readonly Mention[];
  /** Told whether its words go on past what is shown of the sheet. */
  onCut: (cut: boolean) => void;
}): React.JSX.Element {
  const dir = useDirection();
  return (
    <>
      <UnderSheet paper={paper} />
      <View style={[styles.sheet, room]}>
        {title ? (
          <MentionText text={title} mentions={mentions} look={mentionInk(paper)} maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={2} style={[styles.title, dir.free, { color: inkOver(paper) }]} />
        ) : null}
        <PostOnPaper body={text ?? ''} decor={drawn} card onCut={onCut} testID="page-paper" />
      </View>
    </>
  );
}

/** The pages of a text written over several, turned sideways. */
export function PageLeaves({
  leaves,
  textMost,
  mentions,
  dots,
  front,
  onCut,
  land,
  onShown,
  ...page
}: LeafSetting & {
  leaves: readonly Leaf[];
  textMost: readonly number[];
  mentions?: readonly Mention[];
  rail: number;
  mirrored: boolean;
  /** Where the dots stand, from the top; null for none. */
  dots: number | null;
  /** The post is the one on screen. */
  front: boolean;
  onCut: (cut: boolean) => void;
  /** The one to go to at once, each time another is given. */
  land?: { at: number } | null;
  /** Told which of them is shown. */
  onShown?: (index: number) => void;
}): React.JSX.Element {
  const { paper, width, height, room } = page;
  const titled = Boolean(leaves[0]?.title);
  const look = useMemo(() => sheetLook(paper), [paper]);
  return (
    <PageSlides
      items={leaves}
      keyOf={(_, i) => String(i)}
      slide={({ title, text, drawn }, i) =>
        drawn ? (
          <View style={{ width, height }}>
            <DrawnLeaf paper={paper} title={title} text={text} drawn={drawn} room={room} mentions={mentions} onCut={onCut} />
          </View>
        ) : (
          <WordsOnPaper {...page} title={title} text={text} textMost={textMost[i]} underTitle={titled} />
        )
      }
      width={width}
      height={height}
      dots={dots}
      ink={inkOver(paper)}
      look={look}
      front={front}
      changed={mentions}
      land={land}
      onShown={onShown}
      testID="page-leaves"
    />
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', justifyContent: 'center', gap: spacing.ms },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
});
