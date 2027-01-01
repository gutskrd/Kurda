import { memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  DEFAULT_WRITING_FONT,
  PAGE_STRIP,
  TEXT_LEADING,
  TITLE_LEADING,
  fitWords,
  isDarkTone,
  mentionInk,
  isRtlText,
  paperColors,
  paperPageEnds,
  paperPagePieces,
  paperPrintRoom,
  paperSheetRoom,
  underSheet,
  type LetterPaper,
  type PagePiece,
  type PaperPageOptions,
  type WordsFit,
  type WritingFont,
} from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { ArabicScript, type Text } from '../theme/Text';
import { MentionText, PaperMentions, useNamesTouch, type NameLook } from '../social/MentionText';
import { typography } from '../theme/tokens';
import { PaperGrain, PaperLayers } from '../letters/PaperLayers';
import { faceStyle, fontOf, overFirstLine, pastLines, underLastLine, useWritingFaces } from '../writing/faces';
import { mostOnPage, wideOnPage } from '../writing/setting';

/**
 * A post's words on a page of the paper its writer chose (shared post-paper.ts), at any size: the whole screen on Home,
 * a tile on a profile. The words are set as large as the room they are given allows, and stand on the paper's lines.
 */

/** The ink of what stands over a deep and a pale page: the header, the buttons and the writer's name. */
export const PAGE_INK = { light: '#FFFFFF', dark: '#17242B' } as const;

export const inkOver = (paper: Pick<LetterPaper, 'tone'>): string => (isDarkTone(paper.tone) ? PAGE_INK.light : PAGE_INK.dark);

/** One piece of a page's drawing where it stands (shared paper-page.ts), `beside` in from the box's own side. */
function Piece({ piece, beside }: { piece: PagePiece; beside: number }): React.JSX.Element {
  const { x, y, width, height } = piece;
  const at = { position: 'absolute', left: x + beside, top: y } as const;
  if ('fill' in piece) return <View style={[at, { width, height, backgroundColor: piece.fill }]} />;
  if (!piece.strip) return <SvgXml xml={piece.svg} width={width} height={height} style={at} />;
  // A phone lays the strip out in whole dots, so it is stretched by those to reach the far side, never short of it.
  const dots = PixelRatio.get();
  const strip = Math.floor(PAGE_STRIP * dots) / dots;
  const across = piece.strip === 'across';
  return (
    <View style={[at, styles.strip, { transform: [across ? { scaleX: width / strip } : { scaleY: height / strip }] }]}>
      <SvgXml xml={piece.svg} width={across ? PAGE_STRIP : width} height={across ? height : PAGE_STRIP} />
    </View>
  );
}

/** The paper alone, filling its box, or reaching `beside` past each side of it. */
export const PaperArt = memo(function PaperArt({ paper, width, height, lines, top = 0, bed = 0, rail = 0, beside = 0, fold = 0, mirrored = false }: PaperPageOptions): React.JSX.Element {
  const { step, from, above } = lines ?? {};
  const [printed, ends] = useMemo((): [PagePiece[], PagePiece[]] => {
    if (!(width > 0) || !(height > 0)) return [[], []];
    const page = { paper, width, height, lines: step !== undefined && from !== undefined ? { step, from, above } : undefined, top, bed, rail, beside, fold, mirrored };
    return [paperPagePieces(page), paperPageEnds(page)];
  }, [paper, width, height, step, from, above, top, bed, rail, beside, fold, mirrored]);
  const colors = useMemo(() => paperColors(paper), [paper]);
  const whole = width + 2 * beside;
  const cut = paperSheetRoom(paper, width);
  const head = paper.edge ? top + cut.head : 0;
  return (
    <View style={[styles.sheet, { width: whole, height, marginHorizontal: -beside, backgroundColor: colors.sheet }]} pointerEvents="none" {...decorative()}>
      {printed.map((piece, i) => (
        <Piece key={i} piece={piece} beside={beside} />
      ))}
      <PaperLayers paper={paper} width={whole} top={head} height={height - head - (paper.edge ? bed + cut.foot : 0)} />
      {/* The sheet's ends lie over whatever is painted on it. */}
      {ends.map((piece, i) => (
        <Piece key={i} piece={piece} beside={beside} />
      ))}
      {fontOf(paper) === 'typewriter' && !paper.feel ? <PaperGrain colors={colors} typed width={whole} height={height} /> : null}
    </View>
  );
});

/** The paper pictures lie on: its colour alone, since a fold or a print beside a photo would look like a part of it. */
export const PictureBed = ({ paper }: { paper: LetterPaper }): React.JSX.Element => <View style={[StyleSheet.absoluteFill, { backgroundColor: paperColors(paper).sheet }]} {...decorative()} />;

/** What a sheet lies on where it is shown as a sheet: its own colour in the shade. */
export const UnderSheet = ({ paper }: { paper: LetterPaper }): React.JSX.Element => <View style={[StyleSheet.absoluteFill, { backgroundColor: underSheet(paper) }]} {...decorative()} />;

export interface WordsRoom {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface WordsSet {
  top: number;
  bottom: number;
  fit: WordsFit;
}

/** Words at the size their page allows, clear of what is printed on the paper. `head` is where its print begins. */
export function settleWords({
  paper,
  title,
  text,
  width,
  height,
  head = 0,
  bed,
  room,
  most,
  least,
  textMost,
}: {
  paper: LetterPaper;
  title?: string | null;
  text?: string | null;
  width: number;
  height: number;
  head?: number;
  bed: number;
  room: WordsRoom;
  most: number;
  least: number;
  textMost?: number;
}): WordsSet {
  const print = paperPrintRoom(paper, width);
  const top = Math.max(room.top, head + print.head);
  const bottom = Math.max(room.bottom, bed + print.foot);
  const font = fontOf(paper);
  const wide = wideOnPage(font, title || text || '');
  return { top, bottom, fit: fitWords({ title, text, width: (width - room.left - room.right) / wide, height: height - top - bottom, most: mostOnPage(font, most, width), least, textMost }) };
}

/** A laid out part's height, known before it is painted; nothing is laid out in a test. */
const tallOf = (part: unknown): number => (part as { offsetHeight?: number } | null)?.offsetHeight ?? 0;

/** One step down, and how far it may go before the words are cut instead. */
const STEP = 0.94;
const STEPS_MOST = 5;

/** Where words came to stand once they were set. */
export interface WordsLaid {
  /** The height of title and text together, and of the text's first line under it. */
  height: number;
  text: number;
  size: number;
  line: number;
}

/** What `SetWords` will come to, reckoned from its fit until it is measured. */
function reckon({ size, textSize, titleLines, textLines }: WordsFit, title: boolean): WordsLaid {
  const line = Math.round(textSize * TEXT_LEADING);
  const text = title ? titleLines * Math.round(size * TITLE_LEADING) + Math.round(size * GAP) : 0;
  return { height: text + textLines * line, text, size: textSize, line };
}

/** Between a title and its text, as a share of the title's size. */
const GAP = 0.45;

/** The paper's lines under words whose text begins at `from`: a line's text stands a little over a third of its size under its middle. */
export const linesUnder = (from: number, { size, line }: Pick<WordsLaid, 'size' | 'line'>, titled: boolean): NonNullable<PaperPageOptions['lines']> => ({
  step: line,
  from: from + line / 2 + size * BASELINE,
  above: !titled,
});
const BASELINE = 0.4;

/** The words' place once set, and the callback that `SetWords` tells it with. */
export function useLaid(fit: WordsFit, title: boolean): [WordsLaid, (next: WordsLaid) => void] {
  const [laid, setLaid] = useState<{ fit: WordsFit; at: WordsLaid } | null>(null);
  const reckoned = useMemo(() => reckon(fit, title), [fit, title]);
  const tell = useCallback((at: WordsLaid) => setLaid((was) => (was?.fit === fit && was.at.height === at.height && was.at.text === at.text && was.at.size === at.size ? was : { fit, at })), [fit]);
  return [laid?.fit === fit ? laid.at : reckoned, tell];
}

/**
 * The words as they were settled, in the page's ink and the writer's face. The size was reckoned from how wide the
 * letters are on average, so it is measured once they are set, before anybody sees it, and stepped down where they stand
 * taller than their `room`.
 */
export function SetWords({
  title,
  text,
  fit,
  ink,
  names,
  font = DEFAULT_WRITING_FONT,
  room,
  underTitle = Boolean(title),
  onLaid,
}: {
  title?: string | null;
  text?: string | null;
  fit: WordsFit;
  ink: string;
  /** How a name the words mention stands apart; the ink's own colour without it. */
  names?: NameLook;
  font?: WritingFont;
  room: number;
  /** The text belongs to a title, here or on the page before it, and is set lighter than words that stand alone. */
  underTitle?: boolean;
  /** Told where the words stand, before anybody sees them. */
  onLaid?: (laid: WordsLaid) => void;
}): React.JSX.Element {
  const box = useRef<View>(null);
  const said = useRef<React.ComponentRef<typeof Text>>(null);
  const [tight, setTight] = useState({ fit, steps: 0 });
  const steps = tight.fit === fit ? tight.steps : 0;
  const share = STEP ** steps;
  const cut = fit.cut || steps >= STEPS_MOST;
  const textSize = Math.round(fit.textSize * share);
  useLayoutEffect(() => {
    const tall = tallOf(box.current);
    if (tall > room + 1 && steps < STEPS_MOST) setTight({ fit, steps: steps + 1 });
    else if (tall > 0) onLaid?.({ height: tall, text: said.current ? tall - tallOf(said.current) + overFirstLine(textSize) + underLastLine(textSize) : 0, size: textSize, line: Math.round(textSize * TEXT_LEADING) });
  }, [fit, room, steps, textSize, onLaid]);
  // The writing faces load once on the web preview; on a phone they are always there.
  useWritingFaces();
  const called = useContext(PaperMentions);
  const typewriter = font === 'typewriter';
  const words = (words: string, size: number, leading: number, lines: number, heading: boolean): React.JSX.Element => {
    const rtl = isRtlText(words);
    const line = Math.round(size * leading);
    return (
      <MentionText
        ref={heading && text ? undefined : said}
        text={words}
        {...called}
        look={names ?? { color: ink }}
        typed={typewriter ? ink : undefined}
        allowFontScaling={false}
        numberOfLines={lines}
        style={[
          heading && !typewriter ? styles.title : styles.text,
          { color: ink, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' },
          font === DEFAULT_WRITING_FONT ? { fontSize: size, lineHeight: line } : faceStyle(font, words, size, line),
          pastLines(size),
        ]}
      />
    );
  };
  return (
    <ArabicScript.Provider value={false}>
      <View ref={box} collapsable={false} style={{ gap: Math.round(fit.size * share * GAP) }}>
        {title ? words(title.trim(), Math.round(fit.size * share), TITLE_LEADING, Math.max(1, fit.titleLines + 1), true) : null}
        {text ? words(text.trim(), textSize, TEXT_LEADING, cut ? Math.max(1, fit.textLines) : fit.textLines + 3, !underTitle) : null}
      </View>
    </ArabicScript.Provider>
  );
}

export const WordsOnPaper = memo(function WordsOnPaper({
  paper,
  title,
  text,
  width,
  height,
  head = 0,
  bed = 0,
  rail = 0,
  fold = 0,
  mirrored = false,
  room,
  most,
  least = typography.sizes.text,
  textMost,
  underTitle,
}: {
  paper: LetterPaper;
  title?: string | null;
  text?: string | null;
  width: number;
  height: number;
  /** What lies over the page's head and foot, and the buttons' strip (shared `PaperPageOptions`). */
  head?: number;
  bed?: number;
  rail?: number;
  /** The size of the corner turned up at its foot. */
  fold?: number;
  mirrored?: boolean;
  /** What the words leave free on each side, more where something is printed. */
  room: WordsRoom;
  /** The largest the words are set. */
  most: number;
  least?: number;
  /** The largest its text is, and whether it goes on under a title, where it is one of several pages. */
  textMost?: number;
  underTitle?: boolean;
}): React.JSX.Element {
  const { left, right, top: above, bottom: below } = room;
  const { fit, top, bottom } = useMemo(
    () => settleWords({ paper, title, text, width, height, head, bed, room: { left, right, top: above, bottom: below }, most, least, textMost }),
    [paper, title, text, width, height, head, bed, left, right, above, below, most, least, textMost],
  );
  const [laid, onLaid] = useLaid(fit, Boolean(title));
  const free = height - top - bottom;
  const { step, from, above: ruled } = linesUnder(top + Math.max(0, (free - laid.height) / 2) + laid.text, laid, Boolean(title));
  const lines = useMemo(() => ({ step, from, above: ruled }), [step, from, ruled]);
  const touch = useNamesTouch();
  return (
    <View style={{ width, height }}>
      <PaperArt paper={paper} width={width} height={height} lines={lines} top={head} bed={bed} rail={rail} fold={fold} mirrored={mirrored} />
      <View style={[styles.words, { left, right, top, bottom }]} pointerEvents={touch}>
        <SetWords title={title} text={text} fit={fit} ink={paperColors(paper).ink} names={mentionInk(paper)} font={fontOf(paper)} room={free} underTitle={underTitle} onLaid={onLaid} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  sheet: { overflow: 'hidden' },
  strip: { transformOrigin: 'top left' },
  words: { position: 'absolute', overflow: 'hidden', justifyContent: 'center' },
  title: { fontWeight: typography.weights.bold },
  text: { fontWeight: typography.weights.medium },
});
