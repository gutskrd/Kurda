import type { StickerKind } from '@kurda/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import { StyleSheet, View } from 'react-native';
import { type ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { EmptyState } from '../theme/EmptyState';
import { describeError } from '../api/errors';
import { isGone, useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useTheme } from '../theme/ThemeProvider';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { howManyComments } from '../comments/howMany';
import { SheetSlot } from '../theme/SheetSlot';
import { useBarRoom } from '../navigation/tabBarLayout';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { ReportSheet, type ReportTarget } from '../reports/ReportSheet';
import { CommentComposer, CommentList, CommentsSkeleton } from '../comments/CommentList';
import { useCommentThread } from '../comments/useCommentThread';
import { useSeenWhenSent } from '../comments/useSeenWhenSent';
import { askFirst } from '../comments/askFirst';
import { engaged, onEngaged } from '../feed/engaged';
import { FeedCard } from '../feed/FeedCard';
import { getEngagement } from '../feed/api';
import { NO_ENGAGEMENT, type FeedItem, type PostEngagement } from '../feed/types';
import { PostScroll, overTheRest } from '../feed/PostScroll';
import { addComment, getPost } from './api';
import type { ImagePost } from './types';

/**
 * A picture post on its own page, drawn as on the wall (author and "⋯", the picture edge to edge, the row of
 * pills, caption and time), with its comments and a composer below. Counts come from GET
 * /posts/image/:id/engagement, so a post opened from a link counts the same as one opened from the wall.
 */
export function MemeDetailScreen({ postId, onExit }: { postId: string; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  // What is being reported, and whose it is (the Hevalo team's own posts offer no block).
  const [reporting, setReporting] = useState<{ target: ReportTarget; authorId: string | null; name?: string } | null>(null);

  const { behind } = useBarRoom(spacing.md);
  const [post, setPost] = useKept<ImagePost | null>(`image:${postId}`, null);
  const [engagement, setEngagement] = useKept<PostEngagement | null>(`image:${postId}:engagement`, null);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const [draft, setDraft] = useState('');

  const countBy = useCallback(
    (delta: number) => setPost((prev) => (prev ? { ...prev, commentCount: Math.max(0, prev.commentCount + delta) } : prev)),
    [setPost],
  );
  const thread = useCommentThread('images', postId, countBy, (back) => setDraft((now) => now || back.body || ''));
  const { require } = useAccountGate();
  const reduceMotion = useReducedMotion();
  const scroll = useRef<ScrollView>(null);
  const commentsAt = useRef(0);
  useSeenWhenSent(thread, scroll, commentsAt);
  // The post's comments pill: to the thread, with the box ready to write in, or an account offered to a guest.
  const toComments = useCallback(() => {
    scroll.current?.scrollTo({ y: commentsAt.current, animated: !reduceMotion });
    if (require('comment')) thread.inputRef.current?.focus();
  }, [require, reduceMotion, thread.inputRef]);
  const loadComments = thread.load;

  const loadAll = useCallback(async () => {
    setFailed(null);
    const [p, e] = await Promise.all([getPost(client, postId), getEngagement(client, { targetType: 'image', id: postId }), loadComments()]);
    if (!p.ok) {
      if (isGone(p.error)) setPost(null);
      setFailed(p.error);
      return;
    }
    setPost(p.data);
    // Numbers that did not come are shown as none rather than holding the picture back.
    if (e.ok) engaged(`image:${postId}`, e.data.engagement);
    else setEngagement(NO_ENGAGEMENT);
  }, [client, postId, loadComments, setPost, setEngagement]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);
  useEffect(() => onEngaged((key, now) => key === `image:${postId}` && setEngagement(now)), [postId, setEngagement]);

  const send = thread.send;
  const say = useCallback(
    (said: { body: string } | { sticker: StickerKind }) =>
      send({ body: null, ...said }, async (parentId) => {
        const res = await addComment(client, postId, said, parentId);
        return res.ok ? { ok: true, comment: res.data } : { ok: false, title: t('comment.failed'), error: res.error };
      }),
    [client, postId, send, t],
  );
  const submit = useCallback(async () => {
    const body = draft.trim();
    if (!body || !(await askFirst(body, t))) return;
    setDraft('');
    // A refused comment goes back into the composer, so nothing written is lost.
    if (!(await say({ body }))) setDraft((current) => current || body);
  }, [draft, say, t]);

  // The post as the wall shows it, so the page and the wall are one thing.
  const item = useMemo(() => (post && engagement ? asFeedItem(post, engagement) : null), [post, engagement]);

  if (failed && !post) {
    return (
      <GradientBackground>
        <Header onExit={onExit} />
        <View style={styles.screen}>
          {/* A deleted picture stays deleted, so its link offers the way back rather than a retry. */}
          {failed.status === 404 ? (
            <View style={styles.missing}>
              <EmptyState title={t('memes.notFound')} action={{ label: t('common.back'), onPress: onExit }} />
            </View>
          ) : (
            <ErrorRetry message={describeError(failed, t)} onRetry={() => void loadAll()} />
          )}
        </View>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <KeyboardFollow behind={behind}>
        <Header onExit={onExit} />
        <View style={styles.screen}>
          {post === null || item === null ? (
            <MemeSkeleton />
          ) : (
            <PostScroll scroll={scroll} contentContainerStyle={styles.body}>
              <View style={overTheRest}>
                <FeedCard item={item} standalone onDeleted={onExit} onComment={toComments} />
              </View>
              <View style={styles.comments} onLayout={(e) => (commentsAt.current = e.nativeEvent.layout.y)}>
                {/* Short ("3.4K comments"), and whole for a screen reader. */}
                <Text
                  style={[styles.commentsTitle, { color: colors.textSecondary }]}
                  accessibilityLabel={post.commentCount === 1 ? undefined : howManyComments(post.commentCount, formatNumber(post.commentCount, locale), t)}
                >
                  {howManyComments(post.commentCount, formatCompact(post.commentCount, locale), t)}
                </Text>
                <CommentList
                  thread={thread}
                  onReport={(c) =>
                    setReporting({
                      target: { type: 'image_comment', commentId: c.id },
                      authorId: c.authorRole === 'user' ? c.authorId : null,
                      name: c.author?.username,
                    })
                  }
                />
              </View>
            </PostScroll>
          )}

          <View style={styles.composer}>
            <CommentComposer
              thread={thread}
              value={draft}
              onChangeText={setDraft}
              onSubmit={() => void submit()}
              onSticker={(sticker) => void say({ sticker })}
              ready={!!draft.trim()}
              placeholder={t('comments.add')}
              maxLength={2000}
            />
          </View>
        </View>
      </KeyboardFollow>
      <SheetSlot>
        {reporting ? (
          <ReportSheet
            visible
            target={reporting.target}
            blockable={reporting.authorId ? { userId: reporting.authorId, name: reporting.name ?? null } : null}
            onClose={() => setReporting(null)}
          />
        ) : null}
      </SheetSlot>
    </GradientBackground>
  );
}

/** The loading placeholder: the post's header, the square picture, its row and the comments. */
function MemeSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  return (
    <View style={styles.body} accessibilityLabel={t('common.loading')}>
      <View style={styles.skeletonHead}>
        <Skeleton width={34} height={34} radius={radii.pill} />
        <SkeletonText size={typography.sizes.text} width={120} />
      </View>
      <View style={styles.image}>
        <Skeleton height="100%" radius={0} />
      </View>
      <View style={styles.comments}>
        <SkeletonText size={typography.sizes.text} width={96} style={styles.commentsTitleSkeleton} />
        <CommentsSkeleton />
      </View>
    </View>
  );
}

/** A picture post in the wall's own shape, so it can be drawn by the wall's own card. */
function asFeedItem(post: ImagePost, engagement: PostEngagement): FeedItem {
  return {
    key: `image:${post.id}`,
    targetType: 'image',
    id: post.id,
    kind: post.category,
    author: {
      id: post.author?.id ?? post.authorId,
      username: post.author?.username ?? '',
      displayName: null,
      avatarUrl: post.author?.avatarUrl ?? null,
      ...(post.author?.unavailable ? { unavailable: true as const } : {}),
    },
    title: null,
    excerpt: post.caption,
    imageUrl: post.imageUrl,
    imageAlt: post.caption,
    images: post.imageUrl ? [{ url: post.imageUrl, alt: post.caption, width: null, height: null }] : [],
    href: `/app/dimen/${post.id}`,
    viewCount: post.viewCount,
    commentCount: post.commentCount,
    engagement,
    at: post.createdAt,
    ...(post.mentions ? { mentions: post.mentions } : {}),
    ...(post.review === 'held' ? { review: 'held' as const } : {}),
  };
}

function Header({ onExit, right }: { onExit: () => void; right?: React.ReactNode }): React.JSX.Element {
  const { t } = useI18n();
  return <ScreenHeader title={t('memes.post')} onBack={onExit} right={right} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1 },
  missing: { flex: 1, justifyContent: 'center' },
  body: { paddingBottom: spacing.xl },
  // The picture runs to the edges, as on the wall; the conversation keeps the gutter.
  image: { width: '100%', aspectRatio: 1 },
  skeletonHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  comments: { paddingHorizontal: layout.gutter, gap: spacing.md },
  composer: { paddingHorizontal: layout.gutter },
  commentsTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  commentsTitleSkeleton: { marginTop: spacing.sm },
});
