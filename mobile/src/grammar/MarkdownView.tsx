import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import { characterName, characterSvg, parseTip, type CharacterId, type LessonLang, type TipCard } from '@kurda/shared';
import { radii, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { meaningText } from '../lesson/meaningText';
import { parseMarkdown, type Span } from './markdown';

/** Words with their marks. A Kurdish ending (*-ê*, *di-*) stays on one line with its hyphen. */
function Inline({ spans }: { spans: Span[] }) {
  const { colors } = useTheme();
  return (
    <Text>
      {spans.map((s, i) => (
        <Text
          key={i}
          style={[
            s.bold && styles.bold,
            s.italic && styles.italic,
            s.code && [styles.code, { backgroundColor: colors.glassFill, color: colors.textPrimary }],
            // the piece a tip's example is about, in the gold of the web's mark
            s.mark && [styles.bold, { color: colors.goldText, backgroundColor: `${colors.gold}29` }],
          ]}
        >
          {s.italic ? s.text.replaceAll('-', '\u2011') : s.text}
        </Text>
      ))}
    </Text>
  );
}

/** How wide a character's face is beside their line. */
const FACE = 44;

/** A character's face, drawn once per character. */
function Face({ who }: { who: CharacterId }) {
  const { colors } = useTheme();
  const xml = useMemo(() => characterSvg(who, { crop: 'head', width: FACE, idPrefix: `tip-${who}`, title: '' }), [who]);
  return (
    <View style={[styles.face, { backgroundColor: colors.surfaceRaised }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={xml} width={FACE} height={FACE} />
    </View>
  );
}

/**
 * A note told as the characters' cards (`parseTip`): one idea a card, said by a character in a speech bubble, with its
 * Kurdish examples under it, the part the tip is about in gold. The bubble and the meanings run the note's way; the
 * Kurdish keeps its own.
 */
function TipCards({ cards, lang }: { cards: TipCard[]; lang?: LessonLang }) {
  const { colors } = useTheme();
  const set = lang ? meaningText(lang) : null;
  const way = set?.style;
  const row = set?.rtl ? styles.rowRtl : null;
  return (
    <View style={styles.container}>
      {cards.map((card, i) => (
        <View key={i} style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={[styles.say, row]}>
            <Face who={card.who} />
            <View style={[styles.bubble, set?.rtl ? styles.bubbleRtl : styles.bubbleLtr, { backgroundColor: colors.surfaceRaised }]}>
              <Text style={[styles.who, way, { color: colors.textPrimary }]}>{characterName(card.who, lang)}</Text>
              <Text style={[styles.paragraph, way, { color: colors.textPrimary }]} accessibilityLanguage={lang}>
                <Inline spans={card.says} />
              </Text>
            </View>
          </View>
          {card.examples.length > 0 ? (
            <View style={[styles.examples, set?.rtl ? styles.examplesRtl : styles.examplesLtr]}>
              {card.examples.map((ex, j) => (
                <View key={j} style={[styles.example, set?.rtl ? styles.exampleRtl : styles.exampleLtr, { borderColor: `${colors.gold}55` }]}>
                  <Text style={[styles.kurdish, set?.rtl && styles.kurdishInRtl, { color: colors.textPrimary }]} accessibilityLanguage="ku">
                    <Inline spans={ex.kurdish.map((s) => ({ ...s, bold: false }))} />
                  </Text>
                  {ex.meaning.length > 0 ? (
                    <Text style={[styles.meaning, way, { color: colors.textSecondary }]} accessibilityLanguage={lang}>
                      <Inline spans={ex.meaning} />
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/**
 * Renders a grammar note's markdown with the system font (no tofu). A note in a known lesson language (`lang`) runs
 * that language's way, so an Arabic or Soranî note opening on a Kurmancî example still reads right to left.
 */
export function MarkdownView({ source, lang }: { source: string; lang?: LessonLang }) {
  const { colors } = useTheme();
  const tip = useMemo(() => parseTip(source), [source]);
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  const set = lang ? meaningText(lang) : null;
  const way = set?.style;
  if (tip) return <TipCards cards={tip} lang={lang} />;
  return (
    <View style={styles.container}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'heading':
            return (
              <Text key={i} style={[styles.heading, headingSize(block.level), way, { color: colors.textPrimary }]} accessibilityLanguage={lang}>
                <Inline spans={block.spans} />
              </Text>
            );
          case 'paragraph':
            return (
              <Text key={i} style={[styles.paragraph, way, { color: colors.textPrimary }]} accessibilityLanguage={lang}>
                <Inline spans={block.spans} />
              </Text>
            );
          case 'bullets':
            return (
              <View key={i} style={styles.bullets}>
                {block.items.map((item, j) => (
                  <View key={j} style={[styles.bulletRow, set?.rtl && styles.rowRtl]}>
                    <Text style={[styles.bulletDot, { color: colors.primary }]}>•</Text>
                    <Text style={[styles.bulletText, way, { color: colors.textPrimary }]} accessibilityLanguage={lang}>
                      <Inline spans={item} />
                    </Text>
                  </View>
                ))}
              </View>
            );
          case 'code':
            return (
              <View key={i} style={[styles.codeBlock, { backgroundColor: colors.glassFill }]}>
                <Text style={[styles.codeText, { color: colors.textPrimary }]}>{block.text}</Text>
              </View>
            );
        }
      })}
    </View>
  );
}

function headingSize(level: 1 | 2 | 3) {
  return { fontSize: level === 1 ? typography.sizes.title : level === 2 ? typography.sizes.text : typography.sizes.text };
}

const styles = StyleSheet.create({
  rowRtl: { flexDirection: 'row-reverse' },
  container: { gap: spacing.md },
  heading: { fontFamily: typography.fontFamily, fontWeight: typography.weights.bold },
  paragraph: { fontFamily: typography.fontFamily, fontSize: typography.sizes.text, lineHeight: 26 },
  bold: { fontWeight: typography.weights.bold },
  italic: { fontStyle: 'italic' },
  code: { fontFamily: typography.fontFamily },
  bullets: { gap: spacing.xs },
  bulletRow: { flexDirection: 'row', gap: spacing.sm },
  bulletDot: { fontSize: typography.sizes.text },
  bulletText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 26 },
  codeBlock: { borderRadius: radii.sm, padding: spacing.md },
  codeText: { fontFamily: typography.fontFamily, fontSize: typography.sizes.text },
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg },
  say: { flexDirection: 'row', gap: spacing.ms, alignItems: 'flex-start' },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, overflow: 'hidden' },
  // the bubble's corner by the face is its tail
  bubble: { flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radii.md },
  bubbleLtr: { borderTopLeftRadius: 4 },
  bubbleRtl: { borderTopRightRadius: 4 },
  who: { fontFamily: typography.fontFamily, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  examples: { gap: spacing.sm },
  examplesLtr: { paddingLeft: FACE + spacing.ms },
  examplesRtl: { paddingRight: FACE + spacing.ms },
  example: { paddingHorizontal: spacing.ms },
  exampleLtr: { borderLeftWidth: 3 },
  exampleRtl: { borderRightWidth: 3 },
  kurdish: { fontFamily: typography.fontFamily, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 23, writingDirection: 'ltr' },
  kurdishInRtl: { textAlign: 'right' },
  meaning: { fontFamily: typography.fontFamily, fontSize: typography.sizes.text, lineHeight: 23 },
});
