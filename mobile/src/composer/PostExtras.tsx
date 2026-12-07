import { useCallback, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View, type AccessibilityActionEvent, type PressableProps } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import type { LetterDecor, PostMediaView } from '@kurda/shared';
import type { SlideImage } from './PostPictures';
import { withStickers } from '../letters/stickerKit';
import { useAuth } from '../auth/AuthContext';
import { useIntents, useSayNotSaved } from '../api/optimistic';
import { deletePost } from '../feed/api';
import type { FeedItem } from '../feed/types';
import { haptic } from '../feedback/haptics';
import type { RootNavigation } from '../navigation/rootStack';
import { HeaderButton } from '../navigation/HeaderButton';
import { BottomSheet } from '../theme/BottomSheet';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { hideDeleting, postDeleted, unhideDeleting } from './postDeleted';
import { pressedDim } from '../theme/motion';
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
  open: (() => void) | undefined;
  /** The menu while it is open; it is a sheet over the screen, so it can render anywhere. */
  sheet: React.JSX.Element | null;
  /** The same menu for a screen reader, as an action on whatever opens it. */
  a11y: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
}

/**
 * Your own post's menu: Edit for a written post (captions are not edited on the phone) and Delete, which confirms
 * first. A deleted post leaves every list showing it (postDeleted.ts) and `onDeleted` runs, so its page can close.
 *
 * `onActivate` is what the element carrying `a11y` does when tapped: custom actions take over a screen reader's double
 * tap, so the tap is handed back (as NotificationRow does).
 */
export function usePostMenu(
  post: MenuPost,
  { onDeleted, onActivate }: { onDeleted?: () => void; onActivate?: () => void } = {},
): PostMenu {
  const { user } = useAuth();
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  const open = useCallback(() => setShown(true), []);
  const onAction = useCallback(
    (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === 'postMenu') open();
      else onActivate?.();
    },
    [open, onActivate],
  );
  if (!user || user.id !== post.authorId) return { open: undefined, sheet: null, a11y: {} };
  return {
    open,
    sheet: shown ? <PostMenuSheet post={post} onClose={() => setShown(false)} onDeleted={onDeleted} /> : null,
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
  if (!menu.open) return null;
  return (
    <>
      <HeaderButton icon="more" label={t('post.menu')} onPress={menu.open} />
      {menu.sheet}
    </>
  );
}

/**
 * The menu from the bottom of the screen; Delete turns it into the question, in the sheet itself, since an alert raised
 * while a sheet closes is dropped on iOS.
 */
function PostMenuSheet({ post, onClose, onDeleted }: { post: MenuPost; onClose: () => void; onDeleted?: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  const say = useSayNotSaved();
  const [confirming, setConfirming] = useState(false);

  const edit = () => {
    onClose();
    navigation.navigate('Compose', { postId: post.id });
  };

  /*
   * Confirmed, it goes at once: the sheet closes, every list leaves the post out and its page closes. The server is
   * told after; a refusal brings the post back in its place and says why, wherever the reader is by then.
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
  const remove = () => {
    onClose();
    hideDeleting(post);
    deleting.want(post.id, true, false);
    onDeleted?.();
  };

  return (
    <BottomSheet visible onClose={onClose}>
      {confirming ? (
        <View style={styles.confirm}>
          <Text accessibilityRole="header" style={[styles.confirmTitle, { color: colors.textPrimary }]}>
            {t('post.deleteTitle')}
          </Text>
          <Text style={[styles.confirmBody, { color: colors.textSecondary }]}>{t('common.cantUndo')}</Text>
          <ClayButton label={t('common.delete')} tone="danger" size="large" onPress={remove} />
          <ClayButton label={t('common.cancel')} size="large" onPress={onClose} />
        </View>
      ) : (
        <View>
          {post.targetType === 'library' ? <MenuRow icon="pencil" label={t('composer.edit')} onPress={edit} /> : null}
          <MenuRow icon="trash" label={t('post.delete')} danger onPress={() => setConfirming(true)} />
          <MenuRow icon="close" label={t('common.cancel')} onPress={onClose} />
        </View>
      )}
    </BottomSheet>
  );
}

function MenuRow({ icon, label, danger = false, onPress }: { icon: IconName; label: string; danger?: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  // In Soranî and Arabic the icon leads on the right.
  const dir = useDirection();
  const tint = danger ? colors.danger : colors.textPrimary;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, { flexDirection: dir.row }, pressed && styles.pressed]}>
      <Icon name={icon} size={20} color={tint} />
      <Text style={[styles.rowText, dir.text, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  credit: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  creditText: { flex: 1, fontSize: typography.sizes.text, fontStyle: 'italic' },
  // The height GlassRow gives a row meant for a thumb.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  pressed: { opacity: pressedDim },
  rowText: { fontSize: typography.sizes.text },
  confirm: { gap: spacing.md, paddingBottom: spacing.sm },
  confirmTitle: { ...display(typography.sizes.text) },
  confirmBody: { fontSize: typography.sizes.text },
});
