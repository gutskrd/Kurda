import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { answersOf, hostQuestions, type Question } from './Alert';
import { BottomSheet, SheetScrollView } from './BottomSheet';
import { ClayButton } from './glass';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { spacing, typography } from './tokens';

/** How long an answer waits for the sheet to go, so a page or sheet it opens is not drawn under it. */
const AFTER_CLOSE_MS = 220;

/**
 * The app's own question, on Android and the web (theme/Alert.ts says why). Mounted once at the root. The dimmed page,
 * the back button and a pull down answer with the way back. A question asked while another stands waits for its turn.
 */
export function QuestionHost(): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [asked, setAsked] = useState<readonly Question[]>([]);
  const [answered, setAnswered] = useState<{ then?: () => void } | null>(null);

  useEffect(() => hostQuestions((question) => setAsked((all) => [...all, question])), []);

  useEffect(() => {
    if (!answered) return;
    const timer = setTimeout(() => {
      setAsked((all) => all.slice(1));
      setAnswered(null);
      answered.then?.();
    }, AFTER_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [answered]);

  const question = asked[0];
  if (!question) return null;
  const answers = answersOf(question.buttons);
  const back = question.buttons.find((b) => b.style === 'cancel') ?? (question.buttons.length === 1 ? question.buttons[0] : undefined);
  /** The first answer counts: a second tap falls on a sheet already leaving. */
  const answer = (then?: () => void): void => setAnswered((before) => before ?? { then });

  return (
    <BottomSheet visible={!answered} onClose={() => answer(() => (back ? back.onPress?.() : question.options?.onDismiss?.()))} plain testID="question">
      {/* A long question in large letters scrolls; its answers stay in sight. */}
      <SheetScrollView style={styles.question} contentContainerStyle={styles.words} showsVerticalScrollIndicator={false}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {question.title}
        </Text>
        {question.message ? <Text style={[styles.message, dir.text, { color: colors.textSecondary }]}>{question.message}</Text> : null}
      </SheetScrollView>
      <View style={styles.answers}>
        {answers.map(({ button, tone, variant }, i) => (
          <ClayButton key={i} label={button?.text ?? t('common.close')} tone={tone} variant={variant} onPress={() => answer(() => button?.onPress?.())} />
        ))}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  question: { flexGrow: 0 },
  words: { gap: spacing.xs, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  message: { fontSize: typography.sizes.text },
  answers: { gap: spacing.sm },
});
