import { StyleSheet, Text, View } from 'react-native';
import type { LessonLang } from '@kurda/shared';
import { radii, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { meaningText } from '../lesson/meaningText';
import { parseMarkdown, type Span } from './markdown';

function Inline({ spans }: { spans: Span[] }) {
  const { colors } = useTheme();
  return (
    <Text>
      {spans.map((s, i) => (
        <Text key={i} style={[s.bold && styles.bold, s.italic && styles.italic, s.code && [styles.code, { backgroundColor: colors.glassFill, color: colors.textPrimary }]]}>
          {s.text}
        </Text>
      ))}
    </Text>
  );
}

/**
 * Renders a grammar note's markdown with the system font (no tofu). A note in a known lesson language (`lang`) runs
 * that language's way, so an Arabic or Soranî note opening on a Kurmancî example still reads right to left.
 */
export function MarkdownView({ source, lang }: { source: string; lang?: LessonLang }) {
  const { colors } = useTheme();
  const blocks = parseMarkdown(source);
  const set = lang ? meaningText(lang) : null;
  const way = set?.style;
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
  paragraph: { fontFamily: typography.fontFamily, fontSize: typography.sizes.text, lineHeight: 24 },
  bold: { fontWeight: typography.weights.bold },
  italic: { fontStyle: 'italic' },
  code: { fontFamily: typography.fontFamily },
  bullets: { gap: spacing.xs },
  bulletRow: { flexDirection: 'row', gap: spacing.sm },
  bulletDot: { fontSize: typography.sizes.text },
  bulletText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 24 },
  codeBlock: { borderRadius: radii.sm, padding: spacing.md },
  codeText: { fontFamily: typography.fontFamily, fontSize: typography.sizes.text },
});
