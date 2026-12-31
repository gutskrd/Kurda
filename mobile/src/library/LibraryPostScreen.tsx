import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { type ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { useAuth } from '../auth/AuthContext';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { display } from '../theme/fonts';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { EmptyState } from '../theme/EmptyState';
import { describeError } from '../api/errors';
import { isGone, useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { VoicePlayer } from './VoicePlayer';
import { VoiceOnPaper } from '../feed/VoiceOnPaper';
import { someWait, speakersOf } from '../feed/voice/speakers';
import { VoiceButton } from '../feed/voice/VoiceFace';
import { addComment, getPost } from './api';
import { useReport } from '../reports/ask';
import { PostGiftOpen } from '../gifts/GiftUnwrap';
import { uploadVoiceNote } from './voiceUpload';
import { useVoiceNote } from './VoiceRecorder';
import { asFeedItem } from './asFeedItem';
import { FirstPostWelcome } from './FirstPostWelcome';
import { voiceOfPost, type LibraryPost } from './types';
import { useI18n } from '../i18n/I18nContext';
import { PostHeader, SourceCredit, postImages } from '../composer/PostExtras';
import { PostPictures } from '../composer/PostPictures';
import { drawnSheets, useDrawnAgain } from '../feed/DrawnSheet';
import { PostStrip, decorated, madeWhole, useStripType } from '../feed/PostPaper';
import { PostSheets, sheetsFor } from '../feed/PostSheets';
import { PostTags } from '../feed/postTags';
import { faceFamily, fontOf, pastLines } from '../writing/faces';
import { onPostSaved } from '../composer/postSaved';
import { CommentComposer, CommentList, CommentsSkeleton } from '../comments/CommentList';
import { useCommentDraft } from '../comments/draft';
import { useCommentThread, type CommentDraft } from '../comments/useCommentThread';
import { useSeenWhenSent } from '../comments/useSeenWhenSent';
import { askFirst } from '../comments/askFirst';
import { heldDim } from '../theme/MotionParts';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { DayFace } from '../roj/DayFace';
import { useDirection } from '../reports/direction';
import { noticeTime } from '../notifications/inbox';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useAccountGate } from '../auth/AccountGate';
import { useParentalOff } from '../parental/supervision';
import { useAccountHeld } from '../reports/HeldNotice';
import { getEngagement } from '../feed/api';
import { engaged, onEngaged } from '../feed/engaged';
import { PostActions } from '../feed/FeedCard';
import { NO_ENGAGEMENT, voiceAlone, type FeedItem, type PostEngagement } from '../feed/types';
import { PostScroll, overTheRest } from '../feed/PostScroll';
import { usePostDeeds } from '../feed/usePostDeeds';
import { usePostEngagement } from '../feed/usePostEngagement';
import { SidesCard } from '../feed/SidesCard';
import { formatCompact, formatNumber } from '../i18n/format';
import { HeldNote } from '../pictures/PictureReview';
import { shownName } from '../social/format';
import { MakerFaces, madeBy, useMakers } from '../social/Makers';
import { MentionText, PaperMentions } from '../social/MentionText';
import { useMentionsOf } from '../social/mentions';
import { PollBlock } from '../feed/PollBlock';
import { QuoteCard } from '../feed/QuoteCard';
import { repliesClosedKey } from '../composer/ReplyRule';
import { useFootBar } from '../navigation/footRoom';
import { useBarRoom } from '../navigation/tabBarLayout';
import { howManyComments } from '../comments/howMany';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { showNotice } from '../theme/notice';
import { FIRST_POST_ANSWERS, drawnOn, mentionInk, pageCount, pageHolds, paperOfPost, postSides, writtenPages, type AnySticker, type LetterDecor, type PostVoice, type ReplyRule } from '@kurda/shared';
import { SealedName } from '../social/SealedName';

/**
 * Read a written post: how often it was read, its title and body, an inline audio player when it has a narration, the
 * wall's row of react, comments, share and gift (from GET /posts/library/:id/engagement, as the website's page reads
 * them), and a comment thread with a composer. Its poll and the post it quotes sit under its words. Where its
 * author has closed replies to this reader, a quiet line with a lock takes the composer's place. Arriving from a gift's
 * notice (`openGift`), its author sees that gift open over the post.
 */
export function LibraryPostScreen({ postId, openGift, page = 0, onExit }: { postId: string; openGift?: string; page?: number; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const dir = useDirection();
  // The side a line starts on: the right in Soranî and Arabic.
  const edge = dir.row === 'row-reverse' ? 'flex-end' : 'flex-start';
  // What is being reported, and whose it is (the Hevalo team's own posts offer no block).
  const report = useReport();

  const [post, setPost] = useKept<LibraryPost | null>(`post:${postId}`, null);
  const [giftOpen, setGiftOpen] = useState(true);
  const [engagement, setEngagement] = useKept<PostEngagement | null>(`post:${postId}:engagement`, null);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  const { behind } = useBarRoom(spacing.md);
  const [draft, setDraft] = useCommentDraft('library', postId);
  const [voice, setVoice] = useState<PostVoice | null>(null);

  const countBy = useCallback(
    (delta: number) => setPost((prev) => (prev ? { ...prev, commentCount: Math.max(0, prev.commentCount + delta) } : prev)),
    [setPost],
  );
  // A comment cancelled, or refused on a retry: its words and voice note come back unless something new is there.
  const wordsBack = useCallback((back: CommentDraft) => {
    setDraft((now) => now || back.body || '');
    if (back.voice) setVoice((now) => now ?? back.voice ?? null);
  }, [setDraft]);
  const thread = useCommentThread('library', postId, countBy, wordsBack);
  const scroll = useRef<ScrollView>(null);
  const commentsAt = useRef(0);
  useSeenWhenSent(thread, scroll, commentsAt);
  const voiceNote = useVoiceNote({ value: voice, onChange: setVoice });
  const loadComments = thread.load;

  const loadAll = useCallback(async () => {
    setFailed(null);
    const [p, e] = await Promise.all([getPost(client, postId), getEngagement(client, { targetType: 'library', id: postId }), loadComments()]);
    if (!p.ok) {
      if (isGone(p.error)) setPost(null);
      setFailed(p.error);
      return;
    }
    setPost(p.data);
    // Numbers that did not come are shown as none rather than holding the post back.
    if (e.ok) engaged(`library:${postId}`, e.data.engagement);
    else setEngagement(NO_ENGAGEMENT);
  }, [client, postId, loadComments, setPost, setEngagement]);

  // The post in the wall's shape, so its row of actions is the wall's own.
  const item = useMemo(() => (post ? asFeedItem(post, engagement ?? NO_ENGAGEMENT) : null), [post, engagement]);
  // Pages of several kinds are turned one by one, each with the picture or the poll it holds.
  const holds = useMemo(() => (post ? pageHolds(post.decor, pageCount(post.body, post.decor)) : null), [post]);
  const pictured = !!post && !holds && (post.media?.length ?? 0) > 0;
  const spoken = post ? voiceOfPost(post) : null;
  const speakers = post ? speakersOf({ author: post.author ?? NOBODY, makers: post.makers, voice: spoken, voices: post.voices }) : [];
  // What is said and is the whole post stands on its paper.
  const alone = !!post && !!item && voiceAlone({ ...item, voice: spoken, poll: post.poll, quoted: post.quoted });
  const decor = post && pictured && decorated(post.decor) ? post.decor : null;
  // Without pictures the words are on their sheet, with the title unless something is drawn there.
  const sheets = useMemo(() => {
    if (!item || !post || pictured || !(item.title || item.excerpt || item.pages || drawnOn(post.decor))) return null;
    const images = postImages(post);
    const { poll } = post;
    return sheetsFor(post).map((sheet, i) => {
      const { picture, poll: asks } = holds?.[i] ?? {};
      return {
        ...sheet,
        ...(madeWhole(post, sheet.decor) ? { whole: true, prints: images } : null),
        ...(picture === undefined ? null : { picture: images[picture] }),
        ...(asks && poll ? { poll: (ink: string) => <PollBlock postId={post.id} poll={poll} ink={ink} /> } : null),
      };
    });
  }, [item, post, pictured, holds]);
  const sheet = sheets?.[0]?.decor;
  const titled = !sheet || drawnOn(sheet) || holds?.[0]?.picture !== undefined;
  // Its pictures and its words as two sides, where its writer made them so.
  // Made by hand from its first line, it can be watched being drawn again.
  const byHand = useMemo(
    () => (post ? drawnSheets({ decor: post.decor, title: post.title, words: writtenPages(post.body, post.decor).map(({ words }) => words), photos: postImages(post).length }) : []),
    [post],
  );
  const { watch, watching } = useDrawnAgain(byHand);
  const sided = useMemo(() => {
    if (!post) return null;
    const images = postImages(post);
    const sides = postSides({ decor: post.decor, pictures: images.length, words: post.title || post.body });
    return sides ? { sides, post: { id: post.id, title: post.title, text: post.body, paper: paperOfPost(post), images } } : null;
  }, [post]);
  const mentions = useMentionsOf('post', postId, post?.mentions);
  const called = useMemo(() => (mentions?.length ? { mentions } : null), [mentions]);
  const [holding, setHolding] = useState(false);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);
  useEffect(() => onEngaged((key, now) => key === `library:${postId}` && setEngagement(now)), [postId, setEngagement]);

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
    (body: string, spoken: PostVoice | null, sticker?: AnySticker) =>
      send({ body: body || null, voice: spoken, sticker }, async (parentId) => {
        // The voice note goes up first; the comment carries the id it comes back with.
        let audioMediaId: string | undefined;
        if (spoken?.url) {
          const up = await uploadVoiceNote(client, { uri: spoken.url, bars: spoken.bars }, t, locale);
          if (!up.ok) return { ok: false, title: t('library.voiceCommentFailed'), error: { message: up.error, limited: up.limited } };
          audioMediaId = up.audioMediaId;
        }
        const res = await addComment(client, postId, { body: body || undefined, audioMediaId, sticker, parentId });
        if (res.ok) return { ok: true, comment: res.data };
        // Its author closed replies since the page was read: said in a word, and the composer gives way to the line saying so.
        if (res.error.code === 'REPLIES_CLOSED') {
          showNotice(t(repliesClosedKey(post?.replyRule)));
          setPost((prev) => (prev ? { ...prev, canReply: false } : prev));
          return { ok: false, title: t('comment.failed'), error: res.error, told: true };
        }
        return { ok: false, title: t('comment.failed'), error: res.error };
      }),
    [send, client, postId, t, locale, post?.replyRule, setPost],
  );

  const submit = useCallback(async () => {
    const body = draft.trim();
    const spoken = voice;
    if (!body && !spoken) return;
    if (!(await askFirst(body, t))) return;
    setDraft('');
    setVoice(null);
    const sent = await say(body, spoken);
    // A refused comment goes back into the composer, so nothing written is lost.
    if (!sent) {
      setDraft((current) => current || body);
      setVoice((current) => current ?? spoken);
    }
  }, [draft, voice, say, setDraft, t]);

  const made = { author: post?.author ?? NOBODY, makers: post?.makers };
  const makers = useMakers(made);
  const owner = post?.author && !post.author.unavailable ? { name: shownName(post.author), photoUrl: post.author.avatarUrl } : undefined;
  const openAuthor = (): void => {
    if (makers) makers.open();
    else if (post?.author) navigation.navigate('UserProfile', { userId: post.author.id });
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

  const look = { color: colors.accentText };
  const plainWords = post?.body ? <MentionText text={post.body} {...called} look={look} style={[styles.postBody, dir.own, { color: colors.textPrimary }]} /> : null;
  const title = t(alone ? 'voice.name' : 'chat.preview.post');
  const header = post ? (
    <PostHeader
      title={title}
      onExit={onExit}
      post={{
        targetType: 'library',
        id: post.id,
        authorId: post.authorId,
        // The Hevalo team's own posts, and kept posts of an account that is gone, offer no profile and no block.
        authorName: post.authorRole === 'user' && post.author && !post.author.unavailable ? shownName(post.author) : undefined,
        title: post.title,
        excerpt: item?.excerpt,
        // Only a published post that nobody is still checking can be opened from its link.
        href: post.status === 'published' && post.review !== 'held' ? `/app/library/${post.id}` : undefined,
        replyRule: post.replyRule,
        mayWrite: post.mayWrite,
        mentions: post.mentions,
        makers: post.makers,
      }}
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
              <EmptyState scene="gone" title={t('library.notFound')} action={{ label: t('common.back'), onPress: onExit }} />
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
      <PaperMentions.Provider value={called}>
        <KeyboardFollow behind={behind}>
          {header}
          <View style={styles.screen}>
            {post === null ? (
              <PostSkeleton />
            ) : (
              <PostScroll scroll={scroll} style={styles.page} contentContainerStyle={[styles.body, styles.gutter]} scrollEnabled={!holding}>
                {/* A gotin has no title; its pictures come first on its own page, words under them. */}
                {post.title && !sided && titled ? (
                  <MentionText
                    text={post.title}
                    {...called}
                    look={look}
                    style={[styles.title, dir.own, decor || sheet ? [faceFamily(fontOf((decor ?? sheet)!.paper), post.title), pastLines(typography.sizes.title * PixelRatio.getFontScale())] : null, { color: colors.textPrimary }]}
                  />
                ) : null}
                {/* Who wrote it and when, as the wall says it: a tap opens their profile. */}
                {post.author?.unavailable && !makers ? (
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
                      {makers ? (
                        // Hidden from a screen reader, which reads the names beside them.
                        <Pressable onPress={openAuthor} {...decorative()} testID="post-makers" style={({ pressed }) => pressed && heldDim}>
                          <MakerFaces people={makers.people} size={BYLINE_FACE} ground={colors.background} />
                        </Pressable>
                      ) : (
                        <DayFace userId={post.author.id} name={shownName(post.author)} sign={post.author.day} size={BYLINE_FACE} onPress={openAuthor}>
                          <Avatar name={shownName(post.author)} size={BYLINE_FACE} photoUrl={post.author.avatarUrl} />
                        </DayFace>
                      )}
                      <Pressable
                        onPress={openAuthor}
                        accessibilityRole="button"
                        accessibilityLabel={makers ? madeBy(made, t) : t('friends.openProfile', { username: shownName(post.author) })}
                        testID="library-post-author"
                        style={({ pressed }) => [styles.byline, styles.bylineWords, { flexDirection: dir.row }, pressed && heldDim]}
                      >
                        <SealedName member={!makers && post.author.member}>
                          <Text style={[styles.author, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                            {madeBy(made, t)}
                          </Text>
                        </SealedName>
                        <Text style={[styles.when, { color: colors.textSecondary }]} numberOfLines={1}>
                          {noticeTime(post.publishedAt ?? post.createdAt, t, locale)}
                        </Text>
                      </Pressable>
                    </ReachGroup>
                  </View>
                ) : null}
                {/* Your own post while its pictures wait for a person: only you see it meanwhile. */}
                {post.review === 'held' ? <HeldNote body={(post.voices ? someWait(speakers) : post.voice && !post.voice.url) ? 'voice.held' : undefined} testID="post-held" /> : null}
                {sided ? (
                  <SidesCard {...sided} by={owner} onHold={setHolding} after={(cut) => (cut ? plainWords : null)} />
                ) : holds ? null : (
                  <PostPictures images={postImages(post)} start={page} by={owner} />
                )}
                {speakers.length === 0 ? null : alone ? (
                  <VoiceOnPaper speakers={speakers} paper={paperOfPost(post)} byItself />
                ) : (
                  <VoiceButton speakers={speakers} look={{ ink: colors.textPrimary, glyph: colors.background }} byItself />
                )}
                {/* Whole on its sheets, or over pictures on a strip of its paper's colour (feed/PostSheets.tsx, PostPaper.tsx). */}
                {sheets ? (
                  <PostSheets sheets={sheets} start={page} title={titled ? null : post.title} snug={Boolean(post.poll || post.quoted)} by={owner} testID="post-paper" />
                ) : sided ? null : decor && post.body ? (
                  <PostStrip decor={decor} testID="post-strip">
                    <StripWords decor={decor} text={post.body} />
                  </PostStrip>
                ) : post.body ? (
                  plainWords
                ) : null}
                {post.poll && !holds ? <PollBlock postId={post.id} poll={post.poll} /> : null}
                {post.quoted ? <QuoteCard quoted={post.quoted} /> : null}
                {post.sourceCredit ? <SourceCredit text={post.sourceCredit} /> : null}
                {post.tags?.length || watch ? <PostTags tags={post.tags ?? []} drawn={watch} /> : null}
                {/* Nobody is told that nobody has read them yet. */}
                {post.viewCount > 0 ? (
                  <View style={[styles.reads, { flexDirection: dir.row, alignSelf: edge }]}>
                    <Icon name="eye" size={16} color={colors.textSecondary} grows />
                    {/* Short ("3.4K reads"), and whole for a screen reader. */}
                    <Text
                      style={[styles.readsText, { color: colors.textSecondary }]}
                      numberOfLines={1}
                      accessibilityLabel={t(post.viewCount === 1 ? 'library.readOne' : 'library.reads', { count: formatNumber(post.viewCount, locale) })}
                    >
                      {t(post.viewCount === 1 ? 'library.readOne' : 'library.reads', { count: formatCompact(post.viewCount, locale) })}
                    </Text>
                  </View>
                ) : null}
                {item ? (
                  <View style={[styles.actions, overTheRest]}>
                    <PostRow item={item} onComment={() => require('comment') && thread.inputRef.current?.focus()} />
                  </View>
                ) : null}

                {greet && post.author ? <FirstPostWelcome name={shownName(post.author)} onSay={(word) => require('comment') && void say(word, null)} /> : null}
                {/* With nobody's answer yet, the greeting stands where the empty thread would say so. */}
                {greet && post.commentCount === 0 ? null : (
                  <View style={styles.comments} onLayout={(e) => (commentsAt.current = e.nativeEvent.layout.y)}>
                    <Text
                      style={[styles.commentsTitle, { color: colors.textSecondary }]}
                      accessibilityLabel={post.commentCount === 1 ? undefined : howManyComments(post.commentCount, formatNumber(post.commentCount, locale), t)}
                    >
                      {howManyComments(post.commentCount, formatCompact(post.commentCount, locale), t)}
                    </Text>
                    <CommentList
                      thread={thread}
                      renderAudio={(spoken) => <VoicePlayer voice={spoken} />}
                      onReport={(c) =>
                        report({
                          target: { type: 'library_comment', commentId: c.id },
                          blockable: c.authorRole === 'user' ? { userId: c.authorId, name: c.author?.username ?? null } : null,
                        })
                      }
                    />
                  </View>
                )}
              </PostScroll>
            )}

            {post?.canReply === false ? (
              <RepliesClosed rule={post.replyRule} />
            ) : (
              <CommentComposer
                thread={thread}
                value={draft}
                onChangeText={setDraft}
                onSubmit={() => void submit()}
                onSticker={(sticker) => void say('', null, sticker)}
                ready={!!draft.trim() || !!voice}
                placeholder={t(voice ? 'library.notePlaceholder' : 'comments.add')}
                maxLength={10000}
                voice={voiceNote}
              />
            )}
          </View>
        </KeyboardFollow>
      </PaperMentions.Provider>
      {/* the author's own gift on this post, from its notice: it opens in its light over the post */}
      {openGift && giftOpen ? <PostGiftOpen giftId={openGift} onDone={() => setGiftOpen(false)} /> : null}
      {makers?.sheet}
      {watching}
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
      <Icon name="lock" size={16} color={colors.textSecondary} grows />
      <Text style={[styles.closedText, dir.text, { color: colors.textSecondary }]}>{t(repliesClosedKey(rule))}</Text>
    </View>
  );
}

/** The wall's row under the post, its taps shown at once (feed/usePostEngagement.ts). */
function PostRow({ item, onComment }: { item: FeedItem; onComment: () => void }): React.JSX.Element {
  const engage = usePostEngagement(item);
  return <PostActions item={item} engage={engage} does={usePostDeeds(item, engage, onComment)} />;
}

/** A post's words on its strip, in its face and ink, a poem's line breaks kept. */
function StripWords({ decor, text }: { decor: LetterDecor; text: string }): React.JSX.Element {
  const dir = useDirection();
  const type = useStripType(decor, text, typography.sizes.text, BODY_LINE);
  const called = useContext(PaperMentions);
  return <MentionText text={text} {...called} look={mentionInk(decor.paper)} selectable style={[styles.postBody, dir.own, type]} testID="post-strip-words" />;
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
/** Until the post is read. */
const NOBODY = { id: '', username: '', avatarUrl: null };
/** The room to the name, which keeps clear of the ring round a face with a day. */
const BYLINE_GAP = spacing.ms;

/** "Report this post" is drawn one line of the small words tall, about this. */

const styles = StyleSheet.create({
  flex: { flex: 1 },
  byline: { maxWidth: '100%', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  bylineFace: { gap: BYLINE_GAP },
  // In large letters the time goes under the name.
  bylineWords: { flexShrink: 1, flexWrap: 'wrap', rowGap: 0 },
  author: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  when: { flexShrink: 1, fontSize: typography.sizes.text },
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
  comments: { gap: spacing.md },
  commentsTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.sm },
  commentsTitleSkeleton: { marginTop: spacing.sm },
  closed: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingTop: spacing.ms, borderTopWidth: StyleSheet.hairlineWidth },
  closedText: { flexShrink: 1, fontSize: typography.sizes.text },
});
