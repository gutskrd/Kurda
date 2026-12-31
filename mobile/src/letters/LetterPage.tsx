import { StyleSheet, View } from 'react-native';
import type { LetterPaper } from '@kurda/shared';
import { useCelebrationHold } from '../badges/celebrationGate';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { ClayButton, GradientBackground } from '../theme/glass';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { LetterComposer, type ComposedLetter } from './LetterComposer';
import { usePaperScroll } from './usePaperScroll';

/**
 * A letter to someone new, on a page of its own: the paper from edge to edge, and under it, above the keyboard, how much
 * is written and the button that sends your bird. It carries no drawing until you are pen pals. Back leaves it, its
 * draft kept.
 */
export function LetterPage({
  paper,
  draft,
  busy,
  error,
  onSend,
  onBack,
}: {
  paper: LetterPaper | null;
  draft: string;
  busy: boolean;
  /** The server's refusal, if any. */
  error: string | null;
  onSend: (letter: ComposedLetter) => void;
  onBack: () => void;
}): React.JSX.Element {
  // A badge waits until this is done: its page would cover what is being made.
  useCelebrationHold(true);
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const page = usePaperScroll();
  const foot = useBarRoom(spacing.sm);
  return (
    <GradientBackground>
      <ScreenHeader title={t('letters.yourLetter')} onBack={onBack} hairline />
      <KeyboardFollow behind={foot.behind}>
        <LetterComposer label={t('letters.yourLetter')} busy={busy} onSend={onSend} error={error} autoFocus canDraw={false} paper={paper} host={page.host} draft={draft} testID="letters-paper">
          {({ desk, count, said, send }) => (
            <>
              {/* The page keeps the line being written in sight; Android would bring the whole sheet instead. */}
              <ScrollView {...page.scroll} scrollsChildToFocus={false} style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {desk}
                <Text style={[styles.words, dir.text, { color: colors.textSecondary }]}>{t('letters.hint')}</Text>
              </ScrollView>
              <View style={[styles.foot, { paddingBottom: foot.bottom, borderTopColor: colors.separator }]}>
                {said}
                <View style={[styles.row, { flexDirection: dir.row }]}>
                  {count}
                  <ClayButton label={busy ? t('letters.sending') : t('letters.send')} onPress={send} tone="primary" busy={busy} style={styles.flex} testID="letters-paper-send" />
                </View>
              </View>
            </>
          )}
        </LetterComposer>
      </KeyboardFollow>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: layout.gutter, gap: spacing.sm },
  words: { fontSize: typography.sizes.text, lineHeight: 23 },
  foot: { gap: spacing.sm, paddingTop: spacing.sm, paddingHorizontal: layout.gutter, borderTopWidth: StyleSheet.hairlineWidth },
  row: { alignItems: 'center', gap: spacing.md },
});
