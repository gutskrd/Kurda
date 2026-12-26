import { StyleSheet, View } from 'react-native';
import type { LessonLang } from '@kurda/shared';
import { ScrollView } from '../theme/Scroll';
import { spacing } from '../theme/tokens';
import { GradientBackground } from '../theme/glass';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { MarkdownView } from './MarkdownView';
import { useI18n } from '../i18n/I18nContext';

/** The grammar tips sheet. It renders in a Modal so opening it mid-lesson never unmounts the player. */
export function GrammarTips({ source, lang, onClose }: { source: string; lang?: LessonLang; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader title={t('grammar.title')} onBack={onClose} leading="close" hairline />
        <ScrollView contentContainerStyle={styles.body}>
          <MarkdownView source={source} lang={lang} />
        </ScrollView>
      </View>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: spacing.lg },
});
