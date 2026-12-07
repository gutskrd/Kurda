import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { display } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { useDirection } from './direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';

/** A caring message to show: the notice as the moderators wrote it, and where help is. */
export interface CaringMessage {
  title: string;
  body: string;
  helplineUrl: string;
}

/**
 * The moderators' message to someone who may be at risk, in full, with the helpline one tap away. A list cuts a
 * notification to a line or two and this one's helpline is in its second paragraph, so a tap opens it here
 * (`socialDeepLink` → `CaringMessage`). Not an alert: nothing is wrong with the reader. The words are the moderators'
 * own and keep their direction on a Soranî screen; the button is in the reader's language. Shared by the Inbox and the
 * notification list; renders nothing when `message` is null.
 */
export function CaringMessageDialog({
  message,
  onClose,
}: {
  message: CaringMessage | null;
  onClose: () => void;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  // Kept while the sheet slides away after its caller has let it go.
  const [shown, setShown] = useState(message);
  if (message && message !== shown) setShown(message);
  if (!shown) return null;
  return (
    <BottomSheet visible={message !== null} onClose={onClose} testID="caring-message">
      <View style={styles.card}>
        <View style={[styles.mark, { backgroundColor: colors.successFill }]}>
          <Icon name="lifebuoy" size={26} color={colors.success} />
        </View>
        <Text style={[styles.title, styles.center, { color: colors.textPrimary }]} accessibilityRole="header">
          {shown.title}
        </Text>
        <SheetScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody}>
          <Text style={[styles.body, dir.free, { color: colors.textPrimary }]}>{shown.body}</Text>
        </SheetScrollView>
        <ClayButton
          label={t('report.help.find')}
          tone="success"
          size="large"
          icon="globe"
          onPress={() => void Linking.openURL(shown.helplineUrl)}
          style={styles.stretch}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, gap: spacing.md, paddingBottom: spacing.sm },
  mark: { alignSelf: 'center', width: 56, height: 56, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  title: { ...display(typography.sizes.text) },
  center: { textAlign: 'center' },
  scroll: { flexGrow: 0 },
  scrollBody: { paddingBottom: spacing.xs },
  body: { fontSize: typography.sizes.text, lineHeight: 23 },
  stretch: { alignSelf: 'stretch', marginTop: spacing.xs },
});
