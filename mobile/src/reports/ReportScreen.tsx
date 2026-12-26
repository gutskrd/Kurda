import { useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { REPORT_CATEGORIES, type ReportCategory } from '@kurda/shared';
import { useQuiet } from '../feed/quiet';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { SettingsRow, SettingsSection } from '../settings/list';
import { display } from '../theme/fonts';
import { GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import type { ReportAsk } from './ask';
import { useDirection } from './direction';
import { CATEGORY_LABEL } from './labels';

/**
 * Reporting, the first page: why, in plain, child-friendly words, the most urgent first, under a line saying who finds
 * out. A post may also just not be liked, which files nothing: the page closes and Home answers as to "Not interested".
 */
export function ReportScreen({ ask, onExit, onWhy }: { ask: ReportAsk; onExit: () => void; onWhy: (why: ReportCategory) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const quiet = useQuiet();
  const bottom = Math.max(spacing.xxl, useSafeAreaInsets().bottom + spacing.lg);
  const [away, setAway] = useState(false);
  const { post, name } = ask;
  return (
    <GradientBackground>
      <ScreenHeader onBack={onExit} hairline={away} />
      <ScrollView
        testID="report-why"
        contentContainerStyle={{ paddingBottom: bottom }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => setAway(e.nativeEvent.contentOffset.y > spacing.sm)}
      >
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {name ? t('report.why.named', { name }) : t('report.why')}
        </Text>
        <View style={[styles.private, { flexDirection: dir.row, backgroundColor: colors.accentSoft }]}>
          <Icon name="shield" size={24} color={colors.accentText} />
          <Text style={[styles.privateText, dir.text, { color: colors.textPrimary }]}>{t('report.private')}</Text>
        </View>
        {post ? (
          <SettingsSection first>
            <SettingsRow
              title={t('report.dislike')}
              onPress={() => {
                onExit();
                quiet.notInterested(post);
              }}
            />
          </SettingsSection>
        ) : null}
        <SettingsSection first={!post}>
          {REPORT_CATEGORIES.map((c) => (
            <SettingsRow key={c.key} title={t(CATEGORY_LABEL[c.key])} onPress={() => onWhy(c.key)} />
          ))}
        </SettingsSection>
      </ScrollView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  title: {
    ...display(typography.sizes.title),
    textAlign: 'center',
    paddingHorizontal: layout.gutter + spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  private: { alignItems: 'center', gap: spacing.ms, marginHorizontal: layout.gutter, marginBottom: spacing.md, padding: spacing.md, borderRadius: radii.lg },
  privateText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
});
