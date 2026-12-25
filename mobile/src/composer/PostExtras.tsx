import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Alert, Share, StyleSheet, View, type AccessibilityActionEvent, type PressableProps } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Text } from '../theme/Text';
import { DEFAULT_REPLY_RULE, type LetterDecor, type PostMediaView, type ReplyRule } from '@kurda/shared';
import type { SlideImage } from './PostPictures';
import { withStickers } from '../letters/stickerKit';
import { useAuth } from '../auth/AuthContext';
import { useIntents, useSayNotSaved } from '../api/optimistic';
import { deletePost, postUrl, savePost } from '../feed/api';
import { engaged } from '../feed/engaged';
import type { FeedItem, PostEngagement } from '../feed/types';
import { haptic } from '../feedback/haptics';
import type { RootNavigation } from '../navigation/rootStack';
import { HeaderMenu } from '../navigation/HeaderButton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { showActions, type SheetAction } from '../theme/actionSheet';
import { Icon } from '../theme/Icon';
import { spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { SheetSlot } from '../theme/SheetSlot';
import { useI18n } from '../i18n/I18nContext';
import { hideDeleting, postDeleted, unhideDeleting } from './postDeleted';
import { useDirection } from '../reports/direction';
import { useAccountGate } from '../auth/AccountGate';
import { useBlock } from '../social/blocks';
import { useQuiet } from '../feed/quiet';
import { showNotice } from '../theme/notice';
import { showSnack } from '../theme/snack';
import { keepReplyRule, useReplyRule } from '../feed/postAnswers';
import { updateWrittenPost } from './api';
import { ReplyRuleSheet } from './ReplyRule';
import { linkShare } from '../share/linkShare';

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

/**
 * A post as its menu needs it: which of the two tables it is in, whose it is, the author's handle for Block's question
 * (absent where their account cannot be shown), its path on the website for its link (absent while nobody else may
 * open it), who may reply to it (absent from an older API), and whether the reader has saved it.
 */
export type MenuPost = Pick<FeedItem, 'targetType' | 'id'> & { authorId: string; authorName?: string; href?: string; replyRule?: ReplyRule; saved?: boolean };

export interface PostMenu {
  /** Undefined when there is nothing to offer. */
  actions: SheetAction[] | undefined;
  /** The same actions from the bottom, for a long press and a screen reader, since the system menu opens only from its button. */
  open: (() => void) | undefined;
  /** The same menu for a screen reader, as an action on whatever opens it. */
  a11y: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
  /** The sheet an action opens over the screen (who may reply), for the host to draw. */
  sheet: ReactNode;
}

/**
 * A post's menu, which begins with saving it or letting it go: the one place for that. On your own then: Copy link, Edit
 * and who may reply for a written post (captions are not edited on the phone; the rule is saved as the sheet closes, and
 * every card showing the post follows it) and Delete, which the system asks about first; a deleted post leaves every list
 * showing it (postDeleted.ts) and `onDeleted` runs, so its page can close. On anybody else's, in groups: Copy link and
 * Share; on a wall (`onWall`), Not interested; the author's
 * profile; then Mute on a wall, Report (where the screen has a sheet for it, `onReport`) and Block, asked about first.
 * The blocked author's posts leave every wall at once and `onBlocked` runs. A guest gets the link alone.
 *
 * `onActivate` is what the element carrying `a11y` does when tapped: custom actions take over a screen reader's double
 * tap, so the tap is handed back (as NotificationRow does).
 */
export function usePostMenu(
  post: MenuPost,
  {
    onDeleted,
    onActivate,
    onReport,
    onBlocked,
    onWall = false,
  }: { onDeleted?: () => void; onActivate?: () => void; onReport?: () => void; onBlocked?: () => void; onWall?: boolean } = {},
): PostMenu {
  const { user, client } = useAuth();
  const { isGuest } = useAccountGate();
  const blockNow = useBlock();
  const quiet = useQuiet();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const say = useSayNotSaved();
  const mine = !!user && user.id === post.authorId;
  const rule = useReplyRule(post.id, post.replyRule);
  // The rule being chosen while its sheet is up; null while it is closed.
  const [choosing, setChoosing] = useState<ReplyRule | null>(null);

  /** Saves a newly chosen rule at once for every card, and puts it back with a word if the server refuses it. */
  const closeRule = useCallback(async () => {
    const was = rule ?? DEFAULT_REPLY_RULE;
    const next = choosing;
    setChoosing(null);
    if (!next || next === was) return;
    keepReplyRule(post.id, next);
    const res = await updateWrittenPost(client, post.id, { replyRule: next });
    if (res.ok) return;
    keepReplyRule(post.id, was);
    haptic('error');
    say(res.error);
  }, [rule, choosing, client, post.id, say]);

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

  const saving = useIntents<string, boolean, { on: boolean; engagement: PostEngagement }>(
    async (key, on) => {
      const res = await savePost(client, post, on);
      if (!res.ok) return res;
      engaged(key, res.data.engagement);
      // Said once it is kept, with the way to the list it joined; letting one go is said quietly.
      showSnack(
        on
          ? { icon: 'bookmark-fill', text: t('feed.savedSnack'), action: { label: t('feed.seeAllSaved'), onPress: () => navigation.navigate('Saved') } }
          : { icon: 'bookmark', text: t('feed.unsavedSnack') },
      );
      return res;
    },
    { answered: (data) => data.on },
  );
  const key = `${post.targetType}:${post.id}`;
  const saved = saving.shown(key, post.saved ?? false);

  const actions = useMemo<SheetAction[] | undefined>(() => {
    const { href } = post;
    const link: SheetAction[] = href
      ? [
          {
            label: t('share.copy'),
            symbol: 'link',
            onPress: () => {
              void Clipboard.setStringAsync(postUrl({ href }));
              haptic('tap');
              showNotice(t('post.linkCopied'));
            },
          },
        ]
      : [];
    if (!user) return link.length > 0 ? link : undefined;
    const save: SheetAction = {
      label: t(saved ? 'feed.removeFromSaved' : 'feed.save'),
      symbol: saved ? 'bookmark.fill' : 'bookmark',
      onPress: () => {
        if (!saved) haptic('tap');
        saving.want(key, !saved, post.saved ?? false);
      },
    };
    if (!mine) {
      const shareOut: SheetAction[] = href
        ? [{ label: t('share.shareOut'), symbol: 'square.and.arrow.up', onPress: () => void Share.share(linkShare(postUrl({ href }))).catch(() => undefined) }]
        : [];
      if (isGuest) return link.length + shareOut.length > 0 ? [...link, ...shareOut] : undefined;
      const name = post.authorName;
      const block = () =>
        Alert.alert(t('moderation.blockWhoTitle', { name: name ?? '' }), t('moderation.blockNote'), [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('moderation.block'),
            style: 'destructive',
            onPress: () => {
              blockNow(post.authorId);
              onBlocked?.();
            },
          },
        ]);
      const offered: SheetAction[] = [
        save,
        ...link,
        ...shareOut,
        ...(onWall ? [{ label: t('feed.notInterested'), symbol: 'eye.slash', group: 1, onPress: () => quiet.notInterested(post) }] : []),
        ...(name
          ? [{ label: t('groups.viewProfile'), symbol: 'person.crop.circle', group: 2, onPress: () => navigation.navigate('UserProfile', { userId: post.authorId }) }]
          : []),
        ...(onWall && name ? [{ label: t('feed.muteWho', { name }), symbol: 'speaker.slash', group: 3, onPress: () => quiet.mute(post) }] : []),
        ...(onReport ? [{ label: t('moderation.report'), symbol: 'flag', group: 3, onPress: onReport }] : []),
        ...(name ? [{ label: t('post.blockAuthor', { name }), symbol: 'nosign', destructive: true, group: 3, onPress: block }] : []),
      ];
      return offered.length > 0 ? offered : undefined;
    }
    const remove = () => {
      hideDeleting(post);
      deleting.want(post.id, true, false);
      onDeleted?.();
    };
    return [
      save,
      ...link,
      ...(post.targetType === 'library'
        ? [{ label: t('composer.edit'), symbol: 'pencil', onPress: () => navigation.navigate('Compose', { postId: post.id }) }]
        : []),
      ...(post.targetType === 'library'
        ? [{ label: t('replyRule.title'), symbol: 'bubble.left.and.bubble.right', onPress: () => setChoosing(rule ?? DEFAULT_REPLY_RULE) }]
        : []),
      {
        label: t('post.delete'),
        symbol: 'trash',
        destructive: true,
        group: 1,
        onPress: () =>
          Alert.alert(t('post.deleteTitle'), t('common.cantUndo'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.delete'), style: 'destructive', onPress: remove },
          ]),
      },
    ];
  }, [user, mine, isGuest, post, key, saved, saving, rule, deleting, onDeleted, onReport, onBlocked, onWall, blockNow, quiet, navigation, t]);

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
  if (!actions) return { actions: undefined, open: undefined, a11y: {}, sheet: null };
  const sheet = (
    <SheetSlot>{choosing ? <ReplyRuleSheet visible value={choosing} onChange={setChoosing} onClose={() => void closeRule()} /> : null}</SheetSlot>
  );
  return {
    actions,
    open,
    a11y: {
      accessibilityActions: [...(onActivate ? [{ name: 'activate' }] : []), { name: 'postMenu', label: t('post.menu') }],
      onAccessibilityAction: onAction,
    },
    sheet,
  };
}

/**
 * The header of a post's page, with its "⋯"; a blocked author's page closes as a deleted one does. The sheet the menu
 * opens stands beside the header, since the phone's own bar could not hold it.
 */
export function PostHeader({ post, title, onExit, onReport }: { post: MenuPost; title: string; onExit: () => void; onReport?: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const menu = usePostMenu(post, { onDeleted: onExit, onReport, onBlocked: onExit });
  return (
    <>
      <ScreenHeader
        title={title}
        onBack={onExit}
        right={menu.actions ? <HeaderMenu label={t('post.menu')} actions={menu.actions} cancel={t('common.cancel')} /> : undefined}
      />
      {menu.sheet}
    </>
  );
}

const styles = StyleSheet.create({
  credit: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  creditText: { flex: 1, fontSize: typography.sizes.text, fontStyle: 'italic' },
});
