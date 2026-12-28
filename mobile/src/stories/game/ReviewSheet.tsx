import { StyleSheet, View } from 'react-native';
import type { StoryDetail, StoryGameReviewItem, StoryGameView } from '@kurda/shared';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { BottomSheet, SheetScrollView } from '../../theme/BottomSheet';
import { Icon } from '../../theme/Icon';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { questionIn } from '../legend';
import { useStoryPrefs } from '../prefs';
import { evidenceText } from '../segments';
import { quoted, storyRowDirection, storyTextProps, storyTextStyle } from '../storyText';
import { showEnglish } from './Question';
import { reviewOrder } from './results';
import { translatedText } from './translated';

/** Going over a finished game's questions, the missed ones first: each with its right answer, yours where it was another, and why. */
export function ReviewSheet({ view, review, story, visible, onClose }: {
  view: StoryGameView;
  review: readonly StoryGameReviewItem[];
  story: StoryDetail | null;
  visible: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('stories.results.review')} detents={['large']} toEdge testID="story-review">
      <SheetScrollView contentContainerStyle={styles.list}>
        {reviewOrder(review).map((item, i) => (
          <View key={item.index} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}>
            <ReviewItem item={item} view={view} story={story} total={review.length} />
          </View>
        ))}
      </SheetScrollView>
    </BottomSheet>
  );
}

function ReviewItem({ item, view, story, total }: { item: StoryGameReviewItem; view: StoryGameView; story: StoryDetail | null; total: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const ui = useDirection();
  const { prefs } = useStoryPrefs();
  const dialect = view.settings.dialect;
  const dir = storyTextStyle(dialect);
  const props = storyTextProps(dialect);
  // The same remembered choice as under the questions and answers.
  const english = showEnglish(prefs.englishUnder, view.settings.level);
  // The question and explanation in the reader's language where the story has them, else English.
  const tr = questionIn(item, locale);
  const trSet = tr ? translatedText(tr.lang) : null;
  // The story's own sentence, where nobody wrote an explanation.
  const evidence = story && !item.explanation ? evidenceText(story.paragraphs, item.evidenceParagraph, item.evidenceSentence) : null;
  const missed = item.myChoice !== null && item.myChoice !== item.correctIndex ? item.options[item.myChoice] : null;
  const answer = (text: string | undefined, right: boolean): React.JSX.Element => (
    <View
      style={[styles.answer, { flexDirection: storyRowDirection(dialect), backgroundColor: right ? colors.successFill : colors.dangerFill }]}
      accessible
      accessibilityLabel={`${t(right ? 'stories.reveal.rightAnswer' : 'stories.reveal.yourAnswer')}: ${text ?? ''}`}
    >
      <Icon name={right ? 'check' : 'close'} size={20} color={right ? colors.success : colors.danger} grows />
      <Text {...props} style={[styles.answerText, { color: colors.textPrimary }, dir]}>
        {text}
      </Text>
    </View>
  );
  return (
    <>
      <Text style={[styles.index, ui.text, { color: colors.textSecondary }]}>{t('stories.questionOf', { index: item.index + 1, total })}</Text>
      <Text {...props} style={[styles.prompt, { color: colors.textPrimary }, dir]}>
        {item.prompt}
      </Text>
      {english && tr?.prompt && trSet ? (
        <Text {...trSet.props} style={[styles.text, { color: colors.textSecondary }, trSet.style]}>
          {tr.prompt}
        </Text>
      ) : null}
      {missed ? answer(missed, false) : null}
      {answer(item.options[item.correctIndex], true)}
      {item.explanation ? (
        <Text {...props} style={[styles.text, { color: colors.textPrimary }, dir]}>
          {item.explanation}
        </Text>
      ) : null}
      {english && tr?.explanation && trSet ? (
        <Text {...trSet.props} style={[styles.text, { color: colors.textSecondary }, trSet.style]}>
          {tr.explanation}
        </Text>
      ) : null}
      {evidence ? (
        <Text {...props} style={[styles.quote, { color: colors.textSecondary }, dir]}>
          {quoted(evidence, dialect)}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.lg },
  item: { gap: spacing.sm, paddingVertical: spacing.md },
  index: { fontSize: typography.sizes.text },
  prompt: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 24 },
  text: { fontSize: typography.sizes.text, lineHeight: 23 },
  quote: { fontSize: typography.sizes.text, lineHeight: 23, fontStyle: 'italic' },
  answer: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.ms },
  answerText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
});
