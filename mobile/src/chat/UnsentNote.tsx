import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { useSaysOffline } from '../net/saysOffline';
import { useIsOnline } from '../net/useNetworkStatus';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { usePlate } from './ground/ChatGround';

/**
 * Under a message or comment the server was not reached for: "Not sent", then Try again and Cancel; or, where it goes
 * out by itself (`waits`) and the phone has no connection, that it will. Shared by chats and comment threads.
 */
export function UnsentNote({
  waits = false,
  onRetry,
  onDiscard,
  style,
}: {
  waits?: boolean;
  onRetry: () => void;
  onDiscard: () => void;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const calm = !useIsOnline() && waits;
  useSaysOffline(calm);
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const plate = usePlate();
  const link = (label: string, onPress: () => void, testID: string) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      reachSize={{ height: LINE }}
      testID={testID}
      style={({ pressed }) => [styles.link, pressed && heldDim]}
    >
      <Text style={[styles.linkText, { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.row, plate, { flexDirection: dir.row }, style]} accessibilityLiveRegion="polite">
      <View style={[styles.said, { flexDirection: dir.row }]}>
        <Icon name={calm ? 'clock' : 'alert'} size={13} color={calm ? colors.textSecondary : colors.danger} grows />
        <Text style={[styles.text, dir.text, calm ? { color: colors.textSecondary } : { color: colors.danger }]}>{t(calm ? 'chat.waits' : 'chat.notSent')}</Text>
      </View>
      <ReachGroup gap={GAP}>
        {calm ? null : link(t('common.retry'), onRetry, 'unsent-retry')}
        {link(t('common.cancel'), onDiscard, 'unsent-cancel')}
      </ReachGroup>
    </View>
  );
}

/** One line of the small words. */
const LINE = 18;
const GAP = spacing.ms;

const styles = StyleSheet.create({
  // In large letters the presses go on a line of their own rather than off the screen.
  row: { maxWidth: '100%', flexWrap: 'wrap', alignItems: 'center', columnGap: GAP, rowGap: 4, marginTop: 4 },
  said: { flexShrink: 1, alignItems: 'center', gap: spacing.xs },
  text: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  link: { minHeight: LINE, justifyContent: 'center' },
  linkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
