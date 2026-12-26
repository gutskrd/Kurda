import { Animated, StyleSheet, View } from 'react-native';
import type { ChatQuote } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useEnter } from '../theme/animate';
import { Icon } from '../theme/Icon';
import { duration } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { PressAtOnce, Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';
import { QuoteBody, quoteName, quoteWords } from './MessageQuote';

/** Over the message field while an answer is written: the message it answers, and the ✕ that makes it an ordinary message again. */
export function ReplyStrip({ quote, onClose }: { quote: ChatQuote; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const dir = useDirection();
  const enter = useEnter(!useReducedMotion(), 0, duration.quick);
  return (
    <Animated.View
      style={[styles.strip, { flexDirection: dir.row, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}
      testID="reply-strip"
    >
      <View style={styles.arrow}>
        <Icon name="reply" size={22} color={colors.accentText} style={dir.flip} />
      </View>
      <View style={styles.quote} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${t('chat.reply')}: ${quoteName(quote, user?.id, t)}: ${quoteWords(quote, t)}`}>
        <QuoteBody quote={quote} ink={colors.textPrimary} line={colors.accentText} lines={1} />
      </View>
      <PressAtOnce>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('comments.cancelReply')} testID="reply-cancel" style={({ pressed }) => [styles.close, pressed && heldDim]}>
          <Icon name="close" size={20} color={colors.textSecondary} />
        </Pressable>
      </PressAtOnce>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: { alignItems: 'center', paddingHorizontal: spacing.sm, paddingTop: spacing.sm },
  // Over the bar's first button, and the ✕ over its last.
  arrow: { width: MIN_TOUCH_TARGET, alignItems: 'center' },
  quote: { flex: 1 },
  close: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
