import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../theme/Text';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { useAuth } from '../auth/AuthContext';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { display } from '../theme/fonts';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { EmptyState } from '../theme/EmptyState';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { AudioPlayer } from './AudioPlayer';
import { addComment, getPost } from './api';
import { ReportSheet, type ReportTarget } from '../reports/ReportSheet';
import { PostGiftOpen } from '../gifts/GiftUnwrap';
import { uploadVoiceNote } from './voiceUpload';
import { useVoiceNote } from './VoiceRecorder';
import { FirstPostWelcome } from './FirstPostWelcome';
import type { LibraryPost } from './types';
import { useI18n } from '../i18n/I18nContext';
import { PostHeader, SourceCredit, postImages } from '../composer/PostExtras';
import { PostPictures } from '../composer/PostPictures';
import { PostOnPaper, PostStrip, decorated, useStripType } from '../feed/PostPaper';
import { faceFamily, fontOf } from '../writing/faces';
import type { LetterDecor } from '@kurda/shared';
import { onPostSaved } from '../composer/postSaved';
import { CommentComposer, CommentList, CommentsSkeleton } from '../comments/CommentList';
import { useCommentThread, type CommentDraft } from '../comments/useCommentThread';
import { askFirst } from '../comments/askFirst';
import { heldDim } from '../theme/MotionParts';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { DayFace } from '../roj/DayFace';
import { useDirection } from '../reports/direction';
import { noticeTime } from '../notifications/inbox';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAccountGate } from '../auth/AccountGate';
import { useParentalOff } from '../parental/supervision';
import { useAccountHeld } from '../reports/HeldNotice';
import { getEngagement } from '../feed/api';
import { PostActions, usePostEngagement } from '../feed/FeedCard';
import type { FeedItem, PostEngagement } from '../feed/types';
import { formatCompact, formatNumber } from '../i18n/format';
import { HeldNote } from '../pictures/PictureReview';
import { decorWithStickers, renumberStickers } from '../letters/stickerKit';
import { shownName } from '../social/format';
import { PollBlock } from '../feed/PollBlock';
import { QuoteCard } from '../feed/QuoteCard';
import { repliesClosedKey } from '../composer/ReplyRule';
import { useFootBar } from '../navigation/footRoom';
import { useBarRoom } from '../navigation/tabBarLayout';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { showNotice } from '../theme/notice';
import { SheetSlot } from '../theme/SheetSlot';
import { FIRST_POST_ANSWERS, type ReplyRule } from '@kurda/shared';

const NO_ENGAGEMENT: PostEngagement = { likes: 0, bookmarks: 0, reposts: 0, liked: false, bookmarked: false, reposted: false };

/**
 * Read a written post: how often it was read, its title and body, an inline audio player when it has a narration, the
 * wall's row of like, comments, repost, share and save (counts from GET /posts/library/:id/engagement, as the website's
 * page reads them), and a comment thread with a composer. Its poll and the post it quotes sit under its words. Where its
 * author has closed replies to this reader, a quiet line with a lock takes the composer's place. Arriving from a gift's
 * notice (`openGift`), its author sees that gift open over the post.
 */
export function LibraryPostScreen({ postId, openGift, onExit }: { postId: string; openGift?: string; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const dir = useDirection();
  // The side a line starts on: the right in Soranî and Arabic.
  const edge = dir.row === 'row-reverse' ? 'flex-end' : 'flex-start';
  // What is being reported, and whose it is (the Hevalo team's own posts offer no block).
  const [reporting, setReporting] = useState<{ target: ReportTarget; authorId: string | null; name?: string } | null>(null);

  const [post, setPost] = useState<LibraryPost | null>(null);
  const [giftOpen, setGiftOpen] = useState(true);
  const [engagement, setEngagement] = useState<PostEngagement | null>(null);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  const { behind } = useBarRoom(spacing.md);
  const [draft, setDraft] = useState('');
  const [voiceUri, setVoiceUri] = useState<string | null>(null);

  const countBy = useCallback(
    (delta: number) => setPost((prev) => (prev ? { ...prev, commentCount: Math.max(0, prev.commentCount + delta) } : prev)),
    [],
  );
  // A comment cancelled, or refused on a retry: its words and voice note come back unless something new is there.
  const wordsBack = useCallback((back: CommentDraft) => {
    setDraft((now) => now || back.body || '');
    if (back.audioUrl) setVoiceUri((now) => now ?? back.audioUrl ?? null);
  }, []);
  const thread = useCommentThread('library', postId, countBy, wordsBack);
  const voiceNote = useVoiceNote({ value: voiceUri, onChange: setVoiceUri });
  const loadComments = thread.load;

  const loadAll = useCallback(async () => {
    setFailed(null);
    const [p, e] = await Promise.all([getPost(client, postId), getEngagement(client, { targetType: 'library', id: postId }), loadComments()]);
    if (!p.ok) {
      setFailed(p.error);
      return;
    }
    setPost(p.data);
    // Numbers that did not come are shown as none rather than holding the post back.
    setEngagement(e.ok && e.data.engagement ? e.data.engagement : NO_ENGAGEMENT);
  }, [client, postId, loadComments]);

  // The post in the wall's shape, so its row of actions is the wall's own.
  const item = useMemo(() => (post ? asFeedItem(post, engagement ?? NO_ENGAGEMENT) : null), [post, engagement]);
  const decor = post && decorated(post.decor) ? post.decor : null;

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // An edit in the composer shows once saved, and only then, since each read of the post counts a view.
  useEffect(
    () =>
      onPostSaved((saved) => {
        if (saved.id === postId) void loadAll();
      }),
    [postId, loadAll],
  );

  const send = thread.send;
  /** A comment into the thread and to the server; false when it was refused. */
  const say = useCallback(
    (body: string, voice: string | null) =>
      send({ body: body || null, audioUrl: voice }, async (parentId) => {
        // The voice note goes up first; the comment carries the id it comes back with.
        let audioMediaId: string | undefined;
        if (voice) {
          const up = await uploadVoiceNote(client, { uri: voice }, t, locale);
          if (!up.ok) return { ok: false, title: t('library.voiceCommentFailed'), error: { message: up.error, limited: up.limited } };
          audioMediaId = up.audioMediaId;
        }
        const res = await addComment(client, postId, { body: body || undefined, audioMediaId, parentId });
        if (res.ok) return { ok: true, comment: res.data };
        // Its author closed replies since the page was read: said in a word, and the composer gives way to the line saying so.
        if (res.error.code === 'REPLIES_CLOSED') {
          showNotice(t(repliesClosedKey(post?.replyRule)));
          setPost((prev) => (prev ? { ...prev, canReply: false } : prev));
          return { ok: false, title: t('comment.failed'), error: res.error, told: true };
        }
        return { ok: false, title: t('comment.failed'), error: res.error };
      }),
    [client, postId, post?.replyRule, send, t, locale],
  );

  const submit = useCallback(async () => {
    const body = draft.trim();
    const voice = voiceUri;
    if (!body && !voice) return;
    if (!(await askFirst(body, t))) return;
    setDraft('');
    setVoiceUri(null);
    const sent = await say(body, voice);
    // A refused comment goes back into the composer, so nothing written is lost.
    if (!sent) {
      setDraft((current) => current || body);
      setVoiceUri((current) => current ?? voice);
    }
  }, [draft, voiceUri, say, t]);

  const openAuthor = (): void => {
    if (post?.author) navigation.navigate('UserProfile', { userId: post.author.id });
  };
  // A newcomer's first post asks for a greeting until this reader has said something, or enough others have.
  const greet =
    post?.firstPost === true &&
    !!post.author &&
    !post.author.unavailable &&
    post.commentCount < FIRST_POST_ANSWERS &&
    thread.state.top !== null &&
    !thread.state.top.some((c) => c.authorId === user?.id) &&
    !thread.replyingTo &&
    post.canReply !== false &&
    !held &&
    !postsOff;

  const title = t(post?.type === 'poem' ? 'library.kind.poem' : post?.type === 'gotin' ? 'civak.kind.saying' : 'library.kind.story');
  const header = post ? (
    <PostHeader
      title={title}
      onExit={onExit}
      post={{
        targetType: 'library',
        id: post.id,
        authorId: post.authorId,
        // The Hevalo team's own posts, and kept posts of an account that is gone, offer no profile and no block.
        authorName: post.authorRole === 'user' && post.author && !post.author.unavailable ? post.author.username : undefined,
        // Only a published post that nobody is still checking can be opened from its link.
        href: post.status === 'published' && post.review !== 'held' ? `/app/library/${post.id}` : undefined,
        replyRule: post.replyRule,
      }}
      onReport={() => setReporting({ target: { type: 'library_post', postId: post.id }, authorId: post.authorRole === 'user' ? post.authorId : null })}
    />
  ) : (
    <ScreenHeader title={title} onBack={onExit} />
  );

  if (failed && !post) {
    return (
      <GradientBackground>
        {header}
        <View style={styles.screen}>
          {/* A deleted post stays deleted, so its link offers the way back rather than a retry. */}
          {failed.status === 404 ? (
            <View style={styles.missing}>
              <EmptyState title={t('library.notFound')} action={{ label: t('common.back'), onPress: onExit }} />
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
        {header}
        <View style={styles.screen}>
          {post === null ? (
            <PostSkeleton />
          ) : (
            <ScrollView style={styles.page} contentContainerStyle={[styles.body, styles.gutter]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
              <View style={[styles.reads, { flexDirection: dir.row, alignSelf: edge }]}>
                <Icon name="eye" size={14} color={colors.textSecondary} />
                {/* Short ("3.4K reads"), and whole for a screen reader. */}
                <Text
                  style={[styles.readsText, { color: colors.textSecondary }]}
                  numberOfLines={1}
                  accessibilityLabel={t(post.viewCount === 1 ? 'library.readOne' : 'library.reads', { count: formatNumber(post.viewCount, locale) })}
                >
                  {t(post.viewCount === 1 ? 'library.readOne' : 'library.reads', { count: formatCompact(post.viewCount, locale) })}
                </Text>
              </View>
              {/* A gotin has no title; its pictures come first on its own page, words under them. */}
              {post.title ? (
                <Text style={[styles.title, dir.free, decor ? faceFamily(fontOf(decor.paper), post.title) : null, { color: colors.textPrimary }]}>{post.title}</Text>
              ) : null}
              {/* Who wrote it and when, as the wall says it: a tap opens their profile. */}
              {post.author?.unavailable ? (
                // Kept words of a suspended or banned account: no face, no name, nothing to open.
                <View style={[styles.byline, { flexDirection: dir.row, alignSelf: edge }]} testID="library-post-author">
                  <Avatar name="" size={BYLINE_FACE} photoUrl={null} />
                  <Text style={[styles.author, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
                    {t('account.unavailableByline')}
                  </Text>
                  <Text style={[styles.when, { color: colors.textSecondary }]} numberOfLines={1}>
                    {noticeTime(post.publishedAt ?? post.createdAt, t, locale)}
                  </Text>
                </View>
              ) : post.author ? (
                <View style={[styles.byline, styles.bylineFace, { flexDirection: dir.row, alignSelf: edge }]}>
                  <ReachGroup gap={BYLINE_GAP}>
                    <DayFace userId={post.author.id} name={shownName(post.author)} sign={post.author.day} size={BYLINE_FACE} room={BYLINE_RAYS} onPress={openAuthor}>
                      <Avatar name={shownName(post.author)} size={BYLINE_FACE} photoUrl={post.author.avatarUrl} />
                    </DayFace>
                    <Pressable
                      onPress={openAuthor}
                      accessibilityRole="button"
                      accessibilityLabel={t('friends.openProfile', { username: shownName(post.author) })}
                      testID="library-post-author"
                      style={({ pressed }) => [styles.byline, styles.bylineWords, { flexDirection: dir.row }, pressed && heldDim]}
                    >
                      <Text style={[styles.author, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                        {shownName(post.author)}
                      </Text>
                      <Text style={[styles.when, { color: colors.textSecondary }]} numberOfLines={1}>
                        {noticeTime(post.publishedAt ?? post.createdAt, t, locale)}
                      </Text>
                    </Pressable>
                  </ReachGroup>
                </View>
              ) : null}
              {/* Your own post while its pictures wait for a person: only you see it meanwhile. */}
              {post.review === 'held' ? <HeldNote testID="post-held" /> : null}
              <PostPictures images={postImages(post)} by={post.author && !post.author.unavailable ? { name: shownName(post.author), photoUrl: post.author.avatarUrl } : undefined} />
              {post.audioUrl ? <AudioPlayer url={post.audioUrl} /> : null}
              {/* Written on paper: whole on its sheet, or over pictures on a strip of its colour (feed/PostPaper.tsx). */}
              {decor && postImages(post).length === 0 ? (
                <PostOnPaper body={post.body} decor={decor} testID="post-paper" />
              ) : decor && post.body ? (
                <PostStrip decor={decor} testID="post-strip">
                  <StripWords decor={decor} text={post.body} />
                </PostStrip>
              ) : post.body ? (
                <Text style={[styles.postBody, dir.free, { color: colors.textPrimary }]}>{post.body}</Text>
              ) : null}
              {post.poll ? <PollBlock postId={post.id} poll={post.poll} /> : null}
              {post.quoted ? <QuoteCard quoted={post.quoted} /> : null}
              {post.sourceCredit ? <SourceCredit text={post.sourceCredit} /> : null}
              {item ? (
                <View style={styles.actions}>
                  <PostRow item={item} onChanged={(next) => setEngagement(next.engagement)} onComment={() => require('comment') && thread.inputRef.current?.focus()} />
                </View>
              ) : null}

              {greet && post.author ? <FirstPostWelcome name={shownName(post.author)} onSay={(word) => require('comment') && void say(word, null)} /> : null}
              {/* With nobody's answer yet, the greeting stands where the empty thread would say so. */}
              {greet && post.commentCount === 0 ? null : (
                <>
                  <Text
                    style={[styles.commentsTitle, { color: colors.textSecondary }]}
                    accessibilityLabel={post.commentCount === 1 ? undefined : t('feed.comments', { count: formatNumber(post.commentCount, locale) })}
                  >
                    {post.commentCount === 1 ? t('composer.commentOne') : t('feed.comments', { count: formatCompact(post.commentCount, locale) })}
                  </Text>
                  <CommentList
                    thread={thread}
                    closed={post.canReply === false}
                    renderAudio={(url) => <AudioPlayer url={url} />}
                    onReport={(c) =>
                      setReporting({
                        target: { type: 'library_comment', commentId: c.id },
                        authorId: c.authorRole === 'user' ? c.authorId : null,
                        name: c.author?.username,
                      })
                    }
                  />
                </>
              )}
            </ScrollView>
          )}

          {post?.canReply === false ? (
            <RepliesClosed rule={post.replyRule} />
          ) : (
            <CommentComposer
              thread={thread}
              value={draft}
              onChangeText={setDraft}
              onSubmit={() => void submit()}
              ready={!!draft.trim() || !!voiceUri}
              placeholder={t(voiceUri ? 'library.notePlaceholder' : 'comments.add')}
              maxLength={10000}
              voice={voiceNote}
            />
          )}
        </View>
      </KeyboardFollow>
      {/* the author's own gift on this post, from its notice: it opens in its light over the post */}
      {openGift && giftOpen ? <PostGiftOpen giftId={openGift} onDone={() => setGiftOpen(false)} /> : null}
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

/** In place of the reply bar, for a reader the post's rule leaves out: who may reply, beside a lock. */
export function RepliesClosed({ rule }: { rule: ReplyRule | undefined }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { bottom, behind } = useBarRoom(spacing.md);
  const footBar = useFootBar(behind);
  return (
    <View onLayout={footBar} style={[styles.closed, { flexDirection: dir.row, paddingBottom: bottom, borderTopColor: colors.separator }]} testID="replies-closed">
      <Icon name="lock" size={16} color={colors.textSecondary} />
      <Text style={[styles.closedText, dir.text, { color: colors.textSecondary }]}>{t(repliesClosedKey(rule))}</Text>
    </View>
  );
}

/** The wall's row under the post, its taps shown at once (feed/FeedCard `usePostEngagement`). */
function PostRow({ item, onChanged, onComment }: { item: FeedItem; onChanged: (next: FeedItem) => void; onComment: () => void }): React.JSX.Element {
  const engage = usePostEngagement(item, onChanged);
  return <PostActions item={item} engage={engage} onComment={onComment} />;
}

/** A written post in the wall's own shape. */
function asFeedItem(post: LibraryPost, engagement: PostEngagement): FeedItem {
  // what a share or a gift shows of it: the pictures others can see, each keeping its stickers
  const seen = (post.media ?? []).flatMap((m, i) => (m.url && m.state !== 'removed' ? [i] : []));
  const images = seen.map((i) => {
    const m = post.media![i]!;
    return { url: m.url!, alt: m.altText, width: m.width, height: m.height };
  });
  const decor = post.decor ? decorWithStickers(post.decor, renumberStickers(post.decor.stickers, seen)) : null;
  return {
    key: `library:${post.id}`,
    targetType: 'library',
    id: post.id,
    kind: post.meme ? 'meme' : post.type,
    author: {
      id: post.author?.id ?? post.authorId,
      username: post.author?.username ?? '',
      displayName: null,
      avatarUrl: post.author?.avatarUrl ?? null,
      ...(post.author?.unavailable ? { unavailable: true as const } : {}),
    },
    title: post.title,
    excerpt: post.body || null,
    imageUrl: images[0]?.url ?? null,
    images,
    meme: post.meme,
    href: `/app/library/${post.id}`,
    viewCount: post.viewCount,
    commentCount: post.commentCount,
    engagement,
    at: post.publishedAt ?? post.createdAt,
    ...(post.review === 'held' ? { review: 'held' as const } : {}),
    ...(decor ? { decor } : {}),
    ...(post.replyRule ? { replyRule: post.replyRule } : {}),
    ...(post.canReply !== undefined ? { canReply: post.canReply } : {}),
  };
}

/** A post's words on its strip, in its face and ink, a poem's line breaks kept. */
function StripWords({ decor, text }: { decor: LetterDecor; text: string }): React.JSX.Element {
  const dir = useDirection();
  const type = useStripType(decor, text, typography.sizes.text, BODY_LINE);
  return (
    <Text selectable style={[styles.postBody, dir.free, type]} testID="post-strip-words">
      {text}
    </Text>
  );
}

/**
 * The loading placeholder: title, a page of body at its line height and the comments heading, using the page's
 * own styles so text lands where the grey stood.
 */
function PostSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  const widths = ['96%', '92%', '98%', '88%', '94%', '72%'] as const;
  return (
    <View style={styles.body} accessibilityLabel={t('common.loading')}>
      <SkeletonText size={typography.sizes.title} lineHeight={TITLE_LINE} width="64%" />
      <View>
        {Array.from({ length: 12 }, (_, i) => (
          <SkeletonText key={i} size={typography.sizes.text} lineHeight={BODY_LINE} width={widths[i % widths.length]} />
        ))}
      </View>
      {/* "Report this post", under it on anybody else's. */}
      <View>
        <Skeleton width={14} height={14} radius={radii.xs} />
        <SkeletonText size={typography.sizes.text} width={112} />
      </View>
      <SkeletonText size={typography.sizes.text} width={96} style={styles.commentsTitleSkeleton} />
      <CommentsSkeleton />
    </View>
  );
}

/** display(28) sets 1.12. */
const TITLE_LINE = Math.round(typography.sizes.title * typography.displayLineHeight);
const BODY_LINE = 24;

/** The face in the byline: as big as the wall's. */
const BYLINE_FACE = 28;
/** How far the rays of its day reach past it, and the room to the name, which keeps clear of them. */
const BYLINE_RAYS = 6;
const BYLINE_GAP = spacing.ms;

/** "Report this post" is drawn one line of the small words tall, about this. */

const styles = StyleSheet.create({
  flex: { flex: 1 },
  byline: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  bylineFace: { gap: BYLINE_GAP },
  bylineWords: { flexShrink: 1 },
  author: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  when: { fontSize: typography.sizes.text },
  reads: { alignItems: 'center', gap: spacing.xs },
  readsText: { fontSize: typography.sizes.text },
  // The row runs to the page's edges as on the wall, whose pills keep their own gutter.
  actions: { marginHorizontal: -layout.gutter },
  screen: { flex: 1, paddingHorizontal: layout.gutter },
  missing: { flex: 1, justifyContent: 'center' },
  // What scrolls reaches the page's edges, so nothing that stands out past the gutter is cut there.
  page: { marginHorizontal: -layout.gutter },
  gutter: { paddingHorizontal: layout.gutter },
  body: { paddingBottom: spacing.xl, gap: spacing.md },
  title: { ...display(typography.sizes.title) },
  postBody: { fontSize: typography.sizes.text, lineHeight: BODY_LINE },
  commentsTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.sm },
  commentsTitleSkeleton: { marginTop: spacing.sm },
  closed: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingTop: spacing.ms, borderTopWidth: StyleSheet.hairlineWidth },
  closedText: { flexShrink: 1, fontSize: typography.sizes.text },
});
