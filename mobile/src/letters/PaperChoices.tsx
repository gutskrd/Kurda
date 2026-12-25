import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { INKS, PAPER_EDGES, PAPER_FEELS, PAPER_STYLES, PAPER_TONES, isDarkTone, paperColors, type LetterPaper, type PaperEdge, type PaperFeel, type PaperTone } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import { ArabicScript, Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { pressedDim } from '../theme/motion';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { haptic } from '../feedback/haptics';
import { FontChips } from '../writing/FontChips';
import { faceStyle, fontOf, withFont } from '../writing/faces';
import { EDGE_NAME, FEEL_NAME, HIDDEN, STYLE_NAME, TONE_NAME, inkName } from './PaperSheet';
import { Choice, InkSample, MiniSheet, SAMPLE, SwatchRow, ToneDot } from './PaperTools';

/**
 * Everything that can be chosen about the paper: its colour, lines, make, edge, the face and the ink. The six stand in
 * a row as pictures and one of them is open at a time, so the paper itself stays in sight while it changes.
 */

type Part = 'tone' | 'style' | 'feel' | 'edge' | 'font' | 'ink';
const PARTS: readonly Part[] = ['tone', 'style', 'feel', 'edge', 'font', 'ink'];
const PART_NAME: Readonly<Record<Part, TranslationKey>> = {
  tone: 'letters.paper.sheet',
  style: 'letters.paper.lines',
  feel: 'letters.paper.feel',
  edge: 'letters.paper.edge',
  font: 'writing.font',
  ink: 'letters.paper.ink',
};

/** What a sheet may be made of and how it may end, the plain one first. */
const FEELS: readonly (PaperFeel | undefined)[] = [undefined, ...PAPER_FEELS];
const EDGES: readonly (PaperEdge | undefined)[] = [undefined, ...PAPER_EDGES];

/** The paper with another feel or edge; a plain one is left out, as it is sent. */
function withLook({ feel, edge, ...paper }: LetterPaper, look: Pick<LetterPaper, 'feel' | 'edge'>): LetterPaper {
  const next = { feel, edge, ...look };
  return { ...paper, ...(next.feel ? { feel: next.feel } : {}), ...(next.edge ? { edge: next.edge } : {}) };
}

/** Chalk shows on a dark board alone: choosing the board turns a pale sheet to its green, and a pale colour puts the board away. */
const withFeel = (paper: LetterPaper, feel: PaperFeel | undefined): LetterPaper =>
  withLook(feel === 'chalk' && !isDarkTone(paper.tone) ? { ...paper, tone: 'forest' } : paper, { feel });
const withTone = (paper: LetterPaper, tone: PaperTone): LetterPaper => {
  const next = { ...paper, tone };
  return paper.feel === 'chalk' && !isDarkTone(tone) ? withLook(next, { feel: undefined }) : next;
};

/** The same sheet stands for the lines, the make and the edge, so each shows only what it changes. */
const EXAMPLE = { style: 'plain', tone: 'cream', ink: 'navy' } as const;

export function PaperChoices({ paper, onPaper, arabic, id }: { paper: LetterPaper; onPaper: (paper: LetterPaper) => void; /** The writing is in Arabic script. */ arabic: boolean; id: (part: string) => string | undefined }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [part, setPart] = useState<Part>('tone');
  const sheet = paperColors(paper);

  const picture: Readonly<Record<Part, ReactNode>> = {
    tone: <ToneDot tone={paper.tone} />,
    style: <MiniSheet paper={{ ...EXAMPLE, style: 'kilim' }} />,
    feel: <MiniSheet paper={{ ...EXAMPLE, feel: 'petals' }} />,
    edge: <MiniSheet paper={{ ...EXAMPLE, edge: 'torn' }} />,
    font: (
      <ArabicScript.Provider value={false}>
        <Text {...HIDDEN} maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[faceStyle(fontOf(paper), arabic ? SAMPLE.arabic : SAMPLE.latin, typography.sizes.title), { color: colors.textPrimary }]}>
          {arabic ? SAMPLE.arabic : SAMPLE.latin}
        </Text>
      </ArabicScript.Provider>
    ),
    ink: <InkSample ink={paper.ink} tone={paper.tone} />,
  };

  const rows: Readonly<Record<Part, () => ReactNode>> = {
    tone: () =>
      PAPER_TONES.map((tone) => (
        <Choice key={tone} label={t(TONE_NAME[tone])} checked={paper.tone === tone} onPress={() => onPaper(withTone(paper, tone))} testID={id(`tone-${tone}`)}>
          <ToneDot tone={tone} />
        </Choice>
      )),
    style: () =>
      PAPER_STYLES.map((style) => (
        <Choice key={style} label={t(STYLE_NAME[style])} checked={paper.style === style} onPress={() => onPaper({ ...paper, style })} testID={id(`style-${style}`)}>
          <MiniSheet paper={{ ...paper, style }} />
        </Choice>
      )),
    feel: () =>
      FEELS.map((feel) => (
        <Choice key={feel ?? 'smooth'} label={t(FEEL_NAME[feel ?? 'smooth'])} checked={paper.feel === feel} onPress={() => onPaper(withFeel(paper, feel))} testID={id(`feel-${feel ?? 'smooth'}`)}>
          <MiniSheet paper={withFeel(paper, feel)} />
        </Choice>
      )),
    edge: () =>
      EDGES.map((edge) => (
        <Choice key={edge ?? 'straight'} label={t(EDGE_NAME[edge ?? 'straight'])} checked={paper.edge === edge} onPress={() => onPaper(withLook(paper, { edge }))} testID={id(`edge-${edge ?? 'straight'}`)}>
          <MiniSheet paper={withLook(paper, { edge })} />
        </Choice>
      )),
    font: () => <FontChips value={fontOf(paper)} onChange={(next) => onPaper(withFont(paper, next))} arabic={arabic} colors={sheet} testID={id('fonts')} />,
    ink: () =>
      INKS.map((ink) => (
        <Choice key={ink} label={t(inkName(ink))} checked={paper.ink === ink} onPress={() => onPaper({ ...paper, ink })} testID={id(`ink-${ink}`)}>
          <InkSample ink={ink} tone={paper.tone} />
        </Choice>
      )),
  };

  return (
    <View style={styles.all}>
      <View style={[styles.parts, { flexDirection: dir.row }]} accessibilityRole="tablist" accessibilityLabel={t('letters.paper.paper')} testID={id('parts')}>
        {PARTS.map((each) => {
          const on = each === part;
          return (
            <Pressable
              key={each}
              onPress={() => {
                if (!on) haptic('select');
                setPart(each);
              }}
              // The six meet edge to edge, so each answers over its own width and no further.
              reach="none"
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              accessibilityLabel={t(PART_NAME[each])}
              style={({ pressed }) => [styles.part, { backgroundColor: on ? colors.chosenFill : 'transparent', opacity: pressed && !on ? pressedDim : 1 }]}
              testID={id(`part-${each}`)}
            >
              {picture[each]}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.open}>
        {part === 'font' ? (
          <>
            <Text {...HIDDEN} style={[styles.name, dir.text, { color: colors.textSecondary }]}>
              {t(PART_NAME.font)}
            </Text>
            {rows.font()}
          </>
        ) : (
          // Each row starts from its own beginning, not from where the last one was scrolled to.
          <SwatchRow key={part} label={t(PART_NAME[part])} shown testID={id(`${part}s`)}>
            {rows[part]()}
          </SwatchRow>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: spacing.xs + 2 },
  parts: { alignItems: 'center' },
  part: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md },
  // As tall as the tallest row, so the paper under it stays where it is from one part to the next.
  open: { minHeight: 80 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginBottom: 2 },
});
