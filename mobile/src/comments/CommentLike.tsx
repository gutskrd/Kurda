import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useIntents } from '../api/optimistic';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { HeartBurst, heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { likeComment } from './api';
import type { CommentSurface, ThreadComment } from './thread';

/**
 * The heart under a comment, as on a post: it fills and pops at once with a light tap felt, the server's count follows,
 * and a refusal takes it back with a short notice. A guest is offered an account first.
 */
export function CommentLike({
  comment: c,
  surface,
  hitSlop,
}: {
  comment: ThreadComment;
  surface: CommentSurface;
  hitSlop?: { top: number; bottom: number; left: number; right: number };
}): React.JSX.Element {
  const { client } = useAuth();
  const { require } = useAccountGate();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  // The hearts as the server last told them: the comment's, or a fresher answer to a tap here.
  const [told, setTold] = useState({ likes: c.likes ?? 0, liked: c.liked ?? false });
  useEffect(() => setTold({ likes: c.likes ?? 0, liked: c.liked ?? false }), [c.likes, c.liked]);
  const [burst, setBurst] = useState(0);
  const wishes = useIntents<'like', boolean, { on: boolean; likes: number; liked: boolean }>(
    async (_kind, on) => {
      const res = await likeComment(client, surface, c.id, on);
      if (res.ok) setTold({ likes: res.data.likes, liked: res.data.liked });
      return res;
    },
    { answered: (data) => data.on },
  );
  const on = wishes.shown('like', told.liked);
  const count = Math.max(0, told.likes + (on ? 1 : 0) - (told.liked ? 1 : 0));
  const label = on ? t('feed.unlike') : t('feed.like');

  return (
    <Pressable
      onPress={() => {
        if (!require('react')) return;
        // Felt and popped as it goes on; taking it back is quiet.
        if (!on) {
          haptic('tap');
          setBurst((n) => n + 1);
        }
        wishes.want('like', !on, told.liked);
      }}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count > 0 ? `${label} (${formatNumber(count, locale)})` : label}
      testID={`comment-like-${c.id}`}
      style={({ pressed }) => [styles.like, { flexDirection: dir.row }, pressed && heldDim]}
    >
      <HeartBurst fired={burst} color={colors.like} size={16}>
        <Icon name={on ? 'heart-fill' : 'heart'} size={16} color={on ? colors.like : colors.textSecondary} />
      </HeartBurst>
      {count > 0 ? (
        <Text style={[styles.count, { color: on ? colors.textPrimary : colors.textSecondary }]} numberOfLines={1}>
          {formatCompact(count, locale)}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  like: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, minWidth: 24 },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
