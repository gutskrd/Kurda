import { StyleSheet, View } from 'react-native';
import { WARM_WORDS } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';
import { useI18n } from '../i18n/I18nContext';
import { useCourseDialect } from '../learn/courseDialect';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Rise } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { radii, spacing, typography } from '../theme/tokens';

const MEANINGS: Record<(typeof WARM_WORDS)[number]['key'], TranslationKey> = {
  welcome: 'firstPost.welcome',
  hands: 'firstPost.hands',
  lovely: 'firstPost.lovely',
};

/**
 * Under somebody's first post, where its comments go: one line, and three warm words in the Kurdish the reader is
 * learning, each with its meaning. A tap sends the word as a comment, so a newcomer is greeted without anybody having to
 * think of what to write.
 */
export function FirstPostWelcome({ name, onSay }: { name: string; onSay: (word: string) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const dialect = useCourseDialect();
  return (
    <Rise delay={0} style={styles.wrap} testID="first-post">
      <Text style={[styles.hello, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('firstPost.hello', { name })}
      </Text>
      {WARM_WORDS.map((word) => {
        const said = word[dialect];
        const meaning = t(MEANINGS[word.key]);
        return (
          <Pressable
            key={word.key}
            onPress={() => onSay(said)}
            accessibilityRole="button"
            accessibilityLabel={meaning === said ? said : `${said} ${meaning}`}
            accessibilityHint={t('chat.send')}
            testID={`first-post-${word.key}`}
            style={({ pressed }) => [styles.word, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
          >
            <View style={[styles.both, { flexDirection: dir.row }]}>
              <Text style={[styles.said, { color: colors.textPrimary }]} accessibilityLanguage={dialect === 'ckb' ? 'ckb' : 'ku'}>
                {said}
              </Text>
              {/* A reader whose own language it is needs no meaning beside it. */}
              {meaning === said ? null : <Text style={[styles.meaning, { color: colors.textSecondary }]}>{meaning}</Text>}
            </View>
            <Icon name="send" size={20} color={colors.accentText} />
          </Pressable>
        );
      })}
    </Rise>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.md },
  hello: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, paddingBottom: spacing.xs },
  word: { minHeight: 52, alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.lg },
  both: { flex: 1, flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
  said: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  meaning: { fontSize: typography.sizes.text },
});
