import type { ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { ChatQuote, PostLink } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useEnter } from '../theme/animate';
import { Icon, type IconName } from '../theme/Icon';
import { duration } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { Picture } from '../theme/Picture';
import { PressAtOnce, Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';
import { madeBy } from '../social/Makers';
import { QuoteBody, QuotedLines, quoteName, quoteWords } from './MessageQuote';
import { useShared } from './shared';

/** Over the message field while an answer is written: what it answers, and the ✕ that makes it an ordinary message again. */
function FieldStrip({ label, icon, onClose, children }: { label: string; icon: IconName; onClose: () => void; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const enter = useEnter(!useReducedMotion(), 0, duration.quick);
  return (
    <Animated.View
      style={[styles.strip, { flexDirection: dir.row, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}
      testID="reply-strip"
    >
      <View style={styles.arrow}>
        <Icon name={icon} size={22} color={colors.accentText} style={icon === 'reply' ? dir.flip : undefined} />
      </View>
      <View style={styles.quote} accessible accessibilityLiveRegion="polite" accessibilityLabel={label}>
        {children}
      </View>
      <PressAtOnce>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('comments.cancelReply')} testID="reply-cancel" style={({ pressed }) => [styles.close, pressed && heldDim]}>
          <Icon name="close" size={20} color={colors.textSecondary} />
        </Pressable>
      </PressAtOnce>
    </Animated.View>
  );
}

/** The message being answered. */
export function ReplyStrip({ quote, onClose }: { quote: ChatQuote; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const { user } = useAuth();
  return (
    <FieldStrip label={`${t('chat.reply')}: ${quoteName(quote, user?.id, t)}: ${quoteWords(quote, t, digits)}`} icon="reply" onClose={onClose}>
      <QuoteBody quote={quote} ink={colors.textPrimary} line={colors.accentText} lines={1} />
    </FieldStrip>
  );
}

/** The post being written about: whose it is, its first words and its first picture. */
export function PostStrip({ link, onClose }: { link: PostLink; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const card = useShared(link);
  const post = card && card !== 'unread' && 'gone' in card && !card.gone ? card : null;
  const name = post ? madeBy(post, t) : '';
  const words = (post?.title || post?.excerpt || t('chat.preview.post')).replace(/\s+/g, ' ');
  return (
    <FieldStrip label={[t('chat.reply'), name, words].filter(Boolean).join(': ')} icon="reply" onClose={onClose}>
      <QuotedLines name={name} words={words} ink={colors.textPrimary} line={colors.accentText} lines={1}>
        {post?.image ? <Picture uri={post.image.url} style={styles.thumb} accessible={false} /> : null}
      </QuotedLines>
    </FieldStrip>
  );
}

const styles = StyleSheet.create({
  strip: { alignItems: 'center', paddingHorizontal: spacing.sm, paddingTop: spacing.sm },
  // Over the bar's first button, and the ✕ over its last.
  arrow: { width: MIN_TOUCH_TARGET, alignItems: 'center' },
  quote: { flex: 1 },
  thumb: { width: 44, height: 44, borderRadius: radii.sm },
  close: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
