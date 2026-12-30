import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View, type AccessibilityActionEvent, type PressableProps } from 'react-native';
import { Alert } from '../theme/Alert';
import { Text } from '../theme/Text';
import { DEFAULT_REPLY_RULE, type LetterDecor, type PostMediaView, type ReplyRule } from '@kurda/shared';
import type { SlideImage } from './PostPictures';
import { withStickers } from '../letters/stickerKit';
import { useAuth } from '../auth/AuthContext';
import { useIntents, useSayNotSaved } from '../api/optimistic';
import { deletePost } from '../feed/api';
import { PostSheet, type PassedOn, type PostWay } from '../feed/PostSheet';
import type { FeedItem } from '../feed/types';
import { haptic } from '../feedback/haptics';
import type { RootNavigation } from '../navigation/rootStack';
import { HeaderButton } from '../navigation/HeaderButton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { Icon } from '../theme/Icon';
import { spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { SheetSlot } from '../theme/SheetSlot';
import { useI18n } from '../i18n/I18nContext';
import { hideDeleting, postDeleted, unhideDeleting } from './postDeleted';
import { postSaved } from './postSaved';
import { useDirection } from '../reports/direction';
import { useAccountGate } from '../auth/AccountGate';
import { useBlock } from '../social/blocks';
import { postPlace, useTakeOut } from '../social/mentions';
import { shownName } from '../social/format';
import { useQuiet } from '../feed/quiet';
import { useReport } from '../reports/ask';
import { useParentalOff } from '../parental/supervision';
import { keepReplyRule, useReplyRule } from '../feed/postAnswers';
import { getWrittenPost, leaveMade, updateWrittenPost } from './api';
import { ReplyRuleSheet } from './ReplyRule';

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
      <Icon name="quotes" size={14} color={colors.textSecondary} grows />
      <Text style={[styles.creditText, dir.text, { color: colors.textSecondary }]}>{t('composer.source', { source: text })}</Text>
    </View>
  );
}

/**
 * A post as its sheet needs it: which of the two tables it is in, whose it is, the name its author is shown by (absent
 * where their account cannot be shown), what is passed on with its link, who may reply to it (absent from an older
 * API), and whether the reader may write to its author. Its `href` is absent while nobody else may open it.
 */
export type MenuPost = Pick<FeedItem, 'targetType' | 'id' | 'mentions' | 'makers'> & PassedOn & { authorId: string; authorName?: string; replyRule?: ReplyRule; mayWrite?: true };

/** One from a list. Nobody else can open a post whose picture is still being checked, so it has no link to give yet. */
export const menuPostOf = (item: FeedItem): MenuPost => ({
  targetType: item.targetType,
  id: item.id,
  authorId: item.author.id,
  authorName: item.author.unavailable ? undefined : shownName(item.author),
  href: item.review === 'held' ? undefined : item.href,
  title: item.title,
  excerpt: item.excerpt,
  replyRule: item.replyRule,
  mayWrite: item.mayWrite,
  mentions: item.mentions,
  makers: item.makers,
});

export interface PostMenu {
  /** What can be done about the post, its link aside; empty for a guest. */
  ways: readonly PostWay[];
  /** Opens the post's sheet; undefined when there is nothing to offer. */
  open: (() => void) | undefined;
  /** The same for a screen reader, as an action on whatever opens it. */
  a11y: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
  /** The sheet, and the one a choice in it opens (who may reply), for the host to draw. */
  sheet: ReactNode;
}

/**
 * What a post's "⋯" offers: one sheet (feed/PostSheet.tsx) with round buttons over the people to pass it
 * on to. On your own: Edit and who may reply for a written post (captions and what several people made together are not
 * edited; the rule is saved
 * as its sheet closes, and every card showing the post follows it) and Delete, which the system asks about first; a
 * deleted post leaves every list showing it (postDeleted.ts) and `onDeleted` runs, so its page can close. On anybody
 * else's: taking one's part out of a post one helped make, or one's name out where it mentions the reader, Not interested and Less from its author on a wall (`onWall`),
 * Report, then Mute on a wall and Block, asked about first. The blocked author's posts leave every wall at once and
 * `onBlocked` runs, from here or from the end of a report. A guest gets the link alone.
 *
 * `onActivate` is what the element carrying `a11y` does when tapped: custom actions take over a screen reader's double
 * tap, so the tap is handed back (as NotificationRow does).
 */
export function usePostMenu(
  post: MenuPost,
  {
    onDeleted,
    onActivate,
    onBlocked,
    onWall = false,
    onClear,
  }: { onDeleted?: () => void; onActivate?: () => void; onBlocked?: () => void; onWall?: boolean; onClear?: () => void } = {},
): PostMenu {
  const { user, client } = useAuth();
  const { isGuest } = useAccountGate();
  const blockNow = useBlock();
  const quiet = useQuiet();
  const report = useReport({ onBlocked });
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const say = useSayNotSaved();
  const mine = !!user && user.id === post.authorId;
  const chatsOff = useParentalOff('chat');
  const takeOut = useTakeOut(postPlace(post), post.id, post.mentions);
  const rule = useReplyRule(post.id, post.replyRule);
  const [up, setUp] = useState(false);
  // What was chosen in the sheet, done once it has slid off, on the page it covered.
  const chosen = useRef<PostWay | null>(null);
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

  const askFirst = (title: string, body: string, yes: string, then: () => void): void =>
    Alert.alert(title, body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: yes, style: 'destructive', onPress: then },
    ]);

  const helped = !!user && !!post.makers?.some((p) => p.id === user.id);
  /** The post stays with what the others made, so it is read anew wherever it is shown. */
  const takePartOut = async (): Promise<void> => {
    const res = await leaveMade(client, post.id);
    if (!res.ok) {
      haptic('error');
      say(res.error);
      return;
    }
    const now = await getWrittenPost(client, post.id);
    if (now.ok) postSaved(now.data);
  };

  const own = (): PostWay[] => [
    ...(post.targetType === 'library'
      ? ([
          ...(post.makers?.length ? [] : [{ key: 'edit', icon: 'pencil', label: t('composer.edit'), onPress: () => navigation.navigate('Compose', { postId: post.id }) } as const]),
          { key: 'replies', icon: 'chat', label: t('replyRule.title'), onPress: () => setChoosing(rule ?? DEFAULT_REPLY_RULE) },
        ] as const)
      : []),
    {
      key: 'delete',
      icon: 'trash',
      label: t('post.delete'),
      danger: true,
      onPress: () =>
        askFirst(t('post.deleteTitle'), t('common.cantUndo'), t('common.delete'), () => {
          hideDeleting(post);
          deleting.want(post.id, true, false);
          onDeleted?.();
        }),
    },
  ];
  const somebodys = (): PostWay[] => {
    const name = post.authorName;
    const ways: (PostWay | false | undefined | '')[] = [
      post.mayWrite && name && !chatsOff && post.href && {
        key: 'write',
        icon: 'chat',
        label: t('rail.messageWho', { name }),
        onPress: () => navigation.navigate('Chat', { userId: post.authorId, username: '', displayName: name, aboutPost: { type: post.targetType, id: post.id } }),
      },
      helped && { key: 'part', icon: 'user-minus', label: t('post.part.takeOut'), danger: true, onPress: () => askFirst(t('post.part.ask'), t('post.part.note'), t('common.remove'), () => void takePartOut()) },
      takeOut && { key: 'mention', icon: 'at', label: t('mention.takeOut'), onPress: takeOut },
      onWall && { key: 'not', icon: 'eye-off', label: t('feed.notInterested'), onPress: () => quiet.notInterested(post) },
      onWall && name && { key: 'less', icon: 'user-minus', label: t('feed.lessFrom', { name }), onPress: () => quiet.less(post) },
      {
        key: 'report',
        icon: 'flag',
        label: t('moderation.report'),
        onPress: () =>
          report({
            target: { type: post.targetType === 'library' ? 'library_post' : 'image_post', postId: post.id },
            blockable: name ? { userId: post.authorId, name } : null,
            post: { targetType: post.targetType, id: post.id, authorId: post.authorId, authorName: name },
          }),
      },
      onWall && name && { key: 'mute', icon: 'mute', label: t('feed.muteWho', { name }), onPress: () => quiet.mute(post) },
      name && {
        key: 'block',
        icon: 'block',
        label: t('post.blockAuthor', { name }),
        danger: true,
        onPress: () =>
          askFirst(t('moderation.blockWhoTitle', { name }), t('moderation.blockNote'), t('moderation.block'), () => {
            blockNow(post.authorId);
            onBlocked?.();
          }),
      },
    ];
    return ways.filter((way) => !!way);
  };
  // Shows the post with nothing over it, where it fills the screen; nobody needs an account to look.
  const alone: PostWay[] = onClear ? [{ key: 'clear', icon: 'corners-out', label: t('post.wheel.clear'), onPress: onClear }] : [];
  const ways = [...alone, ...(!user || (isGuest && !mine) ? [] : mine ? own() : somebodys())];
  const offers = ways.length > 0 || post.href !== undefined;

  const open = useCallback(() => setUp(true), []);
  const onAction = useCallback(
    (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === 'postMenu') open();
      else onActivate?.();
    },
    [open, onActivate],
  );
  if (!offers) return { ways, open: undefined, a11y: {}, sheet: null };
  return {
    ways,
    open,
    a11y: {
      accessibilityActions: [...(onActivate ? [{ name: 'activate' }] : []), { name: 'postMenu', label: t('post.menu') }],
      onAccessibilityAction: onAction,
    },
    sheet: (
      <>
        <SheetSlot
          onGone={() => {
            const way = chosen.current;
            chosen.current = null;
            way?.onPress();
          }}
        >
          {up ? (
            <PostSheet
              ways={ways}
              post={post}
              onWay={(way) => {
                chosen.current = way;
                setUp(false);
              }}
              onClose={() => setUp(false)}
            />
          ) : null}
        </SheetSlot>
        <SheetSlot>{choosing ? <ReplyRuleSheet visible value={choosing} onChange={setChoosing} onClose={() => void closeRule()} /> : null}</SheetSlot>
      </>
    ),
  };
}

/**
 * The header of a post's page, with its "⋯"; a blocked author's page closes as a deleted one does. The sheet it opens
 * stands beside the header, since the phone's own bar could not hold it.
 */
export function PostHeader({ post, title, onExit }: { post: MenuPost; title: string; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const menu = usePostMenu(post, { onDeleted: onExit, onBlocked: onExit });
  return (
    <>
      <ScreenHeader title={title} onBack={onExit} right={menu.open ? <HeaderButton icon="more" label={t('post.menu')} onPress={menu.open} /> : undefined} />
      {menu.sheet}
    </>
  );
}

const styles = StyleSheet.create({
  credit: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  creditText: { flex: 1, fontSize: typography.sizes.text, fontStyle: 'italic' },
});
