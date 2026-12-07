import { useCallback, useMemo } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Alert, StyleSheet, View, type AccessibilityActionEvent, type PressableProps } from 'react-native';
import { Text } from '../theme/Text';
import type { LetterDecor, PostMediaView } from '@kurda/shared';
import type { SlideImage } from './PostPictures';
import { withStickers } from '../letters/stickerKit';
import { useAuth } from '../auth/AuthContext';
import { useIntents, useSayNotSaved } from '../api/optimistic';
import { deletePost } from '../feed/api';
import type { FeedItem } from '../feed/types';
import { haptic } from '../feedback/haptics';
import type { RootNavigation } from '../navigation/rootStack';
import { HeaderMenu } from '../navigation/HeaderButton';
import { showActions, type SheetAction } from '../theme/actionSheet';
import { Icon } from '../theme/Icon';
import { spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { hideDeleting, postDeleted, unhideDeleting } from './postDeleted';
import { useDirection } from '../reports/direction';

/**
 * The pieces of a written post's own page: its pictures as the grid takes them, the "Source / credit" line, and the
 * author's menu to edit or delete it.
 */

/**
 * A post's pictures, as its slideshow shows them: a picture the server could not address is left out, except where the
 * author is told one was taken down, which is shown to them as a gap. Where each stands comes only on the author's copy.
 * Each takes the stickers on it, by its place among the pictures the post was sent with.
 */
export function postImages(post: { media?: PostMediaView[]; decor?: LetterDecor | null }): SlideImage[] {
  return withStickers(post.media ?? [], post.decor)
    .filter((m) => !!m.url || m.state === 'removed')
    .map((m) => ({
      url: m.url,
      alt: m.altText,
      width: m.width,
      height: m.height,
      ...(m.state && m.state !== 'clear' ? { state: m.state } : {}),
      ...(m.stickers ? { stickers: m.stickers } : {}),
    }));
}

/** "Source: …", under the post — where a quote or a picture came from. */
export function SourceCredit({ text }: { text: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.credit, { flexDirection: dir.row }]}>
      <Icon name="quotes" size={14} color={colors.textSecondary} />
      <Text style={[styles.creditText, dir.text, { color: colors.textSecondary }]}>{t('composer.source', { source: text })}</Text>
    </View>
  );
}

/** A post as its menu needs it: which of the two tables it is in, and whose it is. */
export type MenuPost = Pick<FeedItem, 'targetType' | 'id'> & { authorId: string };

export interface PostMenu {
  /** Undefined on anybody else's post, so there is nothing to offer. */
  actions: SheetAction[] | undefined;
  /** The same actions from the bottom, for a long press and a screen reader, since the system menu opens only from its button. */
  open: (() => void) | undefined;
  /** The same menu for a screen reader, as an action on whatever opens it. */
  a11y: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
}

/**
 * Your own post's menu: Edit for a written post (captions are not edited on the phone) and Delete, which the system asks
 * about first. A deleted post leaves every list showing it (postDeleted.ts) and `onDeleted` runs, so its page can close.
 *
 * `onActivate` is what the element carrying `a11y` does when tapped: custom actions take over a screen reader's double
 * tap, so the tap is handed back (as NotificationRow does).
 */
export function usePostMenu(
  post: MenuPost,
  { onDeleted, onActivate }: { onDeleted?: () => void; onActivate?: () => void } = {},
): PostMenu {
  const { user, client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const say = useSayNotSaved();
  const mine = !!user && user.id === post.authorId;

  /*
   * Confirmed, it goes at once: every list leaves the post out and its page closes. The server is told after; a refusal
   * brings the post back in its place and says why, wherever the reader is by then.
   */
  const deleting = useIntents<string, boolean>(
    async () => {
      const res = await deletePost(client, post);
      if (res.ok) postDeleted({ targetType: post.targetType, id: post.id });
      unhideDeleting(post);
      return res;
    },
    {
      failed: (error) => {
        haptic('error');
        say(error);
      },
    },
  );

  const actions = useMemo<SheetAction[] | undefined>(() => {
    if (!mine) return undefined;
    const remove = () => {
      hideDeleting(post);
      deleting.want(post.id, true, false);
      onDeleted?.();
    };
    return [
      ...(post.targetType === 'library'
        ? [{ label: t('composer.edit'), symbol: 'pencil', onPress: () => navigation.navigate('Compose', { postId: post.id }) }]
        : []),
      {
        label: t('post.delete'),
        symbol: 'trash',
        destructive: true,
        onPress: () =>
          Alert.alert(t('post.deleteTitle'), t('common.cantUndo'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.delete'), style: 'destructive', onPress: remove },
          ]),
      },
    ];
  }, [mine, post, deleting, onDeleted, navigation, t]);

  const open = useCallback(() => {
    if (actions) showActions({ actions, cancel: t('common.cancel') });
  }, [actions, t]);
  const onAction = useCallback(
    (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === 'postMenu') open();
      else onActivate?.();
    },
    [open, onActivate],
  );
  if (!actions) return { actions: undefined, open: undefined, a11y: {} };
  return {
    actions,
    open,
    a11y: {
      accessibilityActions: [...(onActivate ? [{ name: 'activate' }] : []), { name: 'postMenu', label: t('post.menu') }],
      onAccessibilityAction: onAction,
    },
  };
}

/** "⋯" in the header of your own post's page, opening its menu. */
export function PostMenuButton({ post, onDeleted }: { post: MenuPost; onDeleted?: () => void }): React.JSX.Element | null {
  const { t } = useI18n();
  const menu = usePostMenu(post, { onDeleted });
  if (!menu.actions) return null;
  return <HeaderMenu label={t('post.menu')} actions={menu.actions} cancel={t('common.cancel')} />;
}

const styles = StyleSheet.create({
  credit: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  creditText: { flex: 1, fontSize: typography.sizes.text, fontStyle: 'italic' },
});
