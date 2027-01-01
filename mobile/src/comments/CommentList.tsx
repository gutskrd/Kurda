import { isStickerKind, type AnySticker, type PostVoice } from '@kurda/shared';
import { memo, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import { SendButton } from '../chat/SendButton';
import { SentSticker, stickerOf } from '../chat/SentSticker';
import { StickerButton } from '../chat/StickerButton';
import { useKeepSticker } from '../letters/favouriteStickers';
import { useInSheet } from '../theme/SheetSlot';
import { MIN_TOUCH_TARGET, decorative, reachSlop } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { useFootBar } from '../navigation/footRoom';
import type { VoiceNote } from '../library/VoiceRecorder';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useAgo } from '../notifications/useAgo';
import { Avatar } from '../profile/Avatar';
import { EmptyState } from '../theme/EmptyState';
import { ClayButton, ErrorRetry } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { BarField, BarSlot } from '../theme/BarField';
import { PageFoot } from '../theme/PageFoot';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { authorOf, rowKey, type ThreadComment } from './thread';
import type { CommentThread } from './useCommentThread';
import { pressedDim } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { useDirection } from '../reports/direction';
import { UnsentNote } from '../chat/UnsentNote';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { ParentalNote } from '../parental/ParentalNote';
import { useParentalOff } from '../parental/supervision';
import { shownName } from '../social/format';
import { MentionPeople, useMentioning } from '../social/MentionPeople';
import { MentionText } from '../social/MentionText';
import { useMentionsOf, usePeopleActions, useTakeOut, withActions } from '../social/mentions';
import { haptic } from '../feedback/haptics';
import { showActions, type SheetAction } from '../theme/actionSheet';
import * as Clipboard from 'expo-clipboard';
import { CommentLike } from './CommentLike';
import { SealedName } from '../social/SealedName';
import { openPerson } from '../social/openPerson';

/**
 * A post's comments with one level of replies and the composer for both, matching the web thread
 * (web/src/library/Comments): author, time, reply, delete-your-own and a heart. Copy and Report come from holding a
 * comment, as in every messaging app, so the line under it stays for answering. Replies are indented one step however
 * deep they go, since deeper indents are unreadable on a phone. Each branch loads when opened. What is typed in the box
 * beside it draws none of them again, as long as the page gives it the same functions each time.
 */
export const CommentList = memo(function CommentList({
  thread,
  onReport,
  renderAudio,
}: {
  thread: CommentThread;
  /** Somebody else's comment, to the page's own report sheet. */
  onReport: (c: ThreadComment) => void;
  /** A voice comment's player (library comments only, so pictures need not load the audio module). */
  renderAudio?: (voice: PostVoice) => ReactNode;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const { top, replies } = thread.state;
  if (top === null) return thread.failed ? <ErrorRetry message={thread.failed} onRetry={() => void thread.load()} /> : <CommentsSkeleton />;
  if (top.length === 0) return <EmptyState scene="frog" title={t('comments.empty')} part />;

  // A reply's own replies sit beside it, under the same comment, one step in.
  const branch = (id: string): React.JSX.Element[] =>
    (replies[id] ?? []).flatMap((r) => [
      <CommentRow key={rowKey(r)} comment={r} nested thread={thread} onReport={onReport} renderAudio={renderAudio} />,
      ...branch(r.id),
    ]);

  return (
    <View>
      {top.map((c) => (
        <View key={rowKey(c)}>
          <CommentRow comment={c} thread={thread} onReport={onReport} renderAudio={renderAudio} />
          {replies[c.id] ? <View style={dir.row === 'row-reverse' ? styles.repliesRight : styles.replies}>{branch(c.id)}</View> : null}
        </View>
      ))}
      {/* Older comments a page at a time, asked for rather than loaded under a reader who has stopped. */}
      {thread.older === 'more' ? (
        <ClayButton label={t('comments.more')} variant="outline" onPress={() => void thread.loadOlder()} style={styles.olderComments} testID="comments-more" />
      ) : (
        <PageFoot state={thread.older} onRetry={() => void thread.loadOlder()} />
      )}
    </View>
  );
});

const AVATAR = 32;
const STICKER = 116;
const REPLY_AVATAR = 24;

function CommentRow({
  comment: c,
  nested = false,
  thread,
  onReport,
  renderAudio,
}: {
  comment: ThreadComment;
  nested?: boolean;
  thread: CommentThread;
  onReport: (c: ThreadComment) => void;
  renderAudio?: (voice: PostVoice) => ReactNode;
}): React.JSX.Element {
  const { user } = useAuth();
  // A guest may read a thread; answering in it is the account's.
  const { require } = useAccountGate();
  // The box under the thread already says why a held account cannot answer, so no Reply leads to it again.
  const held = useAccountHeld();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const ago = useAgo(c.failed || c.pending ? null : c.createdAt);
  // In Soranî and Arabic a comment starts on the right; what somebody wrote keeps its own direction.
  const dir = useDirection();
  const edge = dir.row === 'row-reverse' ? 'flex-end' : 'flex-start';
  const navigation = useNavigation<RootNavigation>();
  const author = authorOf(c, user);
  const removed = c.status === 'removed';
  const sticker = removed ? null : stickerOf(c);
  const keepSticker = useKeepSticker();
  const keeping = isStickerKind(sticker) ? keepSticker(sticker) : null;
  const mine = c.authorId === user?.id;
  const place = thread.surface === 'library' ? 'comment' : 'image_comment';
  const mentions = useMentionsOf(place, c.id, c.mentions);
  const takeOut = useTakeOut(place, c.id, c.mentions);
  const people = usePeopleActions();
  const size = nested ? REPLY_AVATAR : AVATAR;
  const loading = thread.loadingReplies.includes(c.id);
  /*
   * The picture and the text beside it split the gap between them. A reply's picture sits just under its parent's
   * line, whose Reply reaches down to meet it, so it reaches up only half that gap. hitSlop uses physical left
   * and right, so the sides follow the row direction.
   */
  const mirrored = dir.row === 'row-reverse';
  const faceTop = nested ? SEAM : undefined;
  const faceSlop = reachSlop(size, size, { limit: mirrored ? { left: SEAM, top: faceTop } : { right: SEAM, top: faceTop } });
  const replySlop = mirrored ? { ...ACTION_SLOP, right: SEAM } : { ...ACTION_SLOP, left: SEAM };

  // What holding the comment offers: its words to copy or its sticker to keep, and Report on someone else's or Delete on your own.
  const options: CommentOption[] =
    c.pending || removed
      ? []
      : [
          ...(c.body?.trim() ? [{ name: 'copy', label: t('chat.copy'), onPress: () => void Clipboard.setStringAsync(c.body ?? '') }] : []),
          ...(keeping ? [{ name: 'keep', label: t(keeping.on ? 'letters.sticker.unfavourite' : 'letters.sticker.favourite'), onPress: keeping.toggle }] : []),
          ...(takeOut ? [{ name: 'mention', label: t('mention.takeOut'), onPress: takeOut }] : []),
          ...(mine
            ? [{ name: 'delete', label: t('common.delete'), destructive: true, onPress: () => thread.confirmDelete(c) }]
            : [{ name: 'report', label: t('moderation.reportComment'), destructive: true, onPress: () => onReport(c) }]),
        ];
  const openOptions = (list: CommentOption[]) => {
    haptic('hold');
    showActions({ actions: list, cancel: t('common.cancel') });
  };

  // Your own name opens your own profile tab, not the page others see you on.
  const openProfile = () =>
    mine ? navigation.popTo('Tabs', { screen: 'Profile' }) : openPerson(navigation, author.id, author);

  // An older server says only where to play it.
  const spoken = removed ? null : (c.voice ?? (c.audioUrl ? { url: c.audioUrl, ms: 0, bars: '' } : null));
  const audio = spoken && renderAudio ? renderAudio(spoken) : null;
  const text = removed ? t('comments.removed') : (c.body ?? (c.audioMediaId || spoken ? t('comments.voice') : ''));
  // A voice-only comment cannot be played here, so the text says so with the speaker icon.
  const voiceOnly = !removed && !c.body && Boolean(c.audioMediaId || spoken);

  return (
    <View style={[styles.comment, { flexDirection: dir.row }, c.pending && !c.failed ? styles.pending : null]}>
      {author.unavailable ? (
        // Kept words of a suspended or banned account: no face, no name, nothing to open.
        <Avatar name="" size={size} photoUrl={null} />
      ) : (
        // The picture also opens the profile, for a thumb; screen readers get the name alone, not the same button twice.
        <Pressable
          onPress={openProfile}
          disabled={c.pending}
          hitSlop={faceSlop}
          {...decorative()}
          testID={`comment-face-${c.id}`}
          style={({ pressed }) => pressed && heldDim}
        >
          <Avatar name={shownName(author)} size={size} photoUrl={author.avatarUrl} />
        </Pressable>
      )}
      <View style={styles.main}>
        <View style={[styles.byline, { flexDirection: dir.row }]}>
          {author.unavailable ? (
            <Text style={[styles.name, styles.who, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
              {t('account.unavailableByline')}
            </Text>
          ) : (
            <Pressable
              onPress={openProfile}
              disabled={c.pending}
              hitSlop={BYLINE_SLOP}
              accessibilityRole="button"
              accessibilityLabel={t('friends.openProfile', { username: shownName(author) })}
              style={({ pressed }) => [styles.who, pressed && heldDim]}
            >
              <SealedName member={author.member}>
                <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                  {shownName(author)}
                </Text>
              </SealedName>
            </Pressable>
          )}
          <Text style={[styles.age, { color: colors.textSecondary }]} numberOfLines={1}>
            {c.failed ? '' : c.pending ? t('comments.posting') : ago}
          </Text>
        </View>
        {audio}
        {audio && c.voiceWaits ? <Text style={[styles.waits, dir.text, { color: colors.textSecondary }]}>{t(mine ? 'voice.held' : 'picture.held.chip')}</Text> : null}
        {!audio || c.body ? (
          <Pressable
            onLongPress={options.length > 0 ? () => openOptions(options) : undefined}
            disabled={options.length === 0}
            {...withActions({}, [...options, ...(removed ? [] : people(c.body, mentions))])}
            testID={`comment-words-${c.id}`}
          >
            {sticker ? (
              <View style={{ alignSelf: edge }}>
                <SentSticker kind={sticker} size={STICKER} landing={c.pending === true} />
              </View>
            ) : voiceOnly ? (
              <View style={[styles.voice, { flexDirection: dir.row }]}>
                <Icon name="speaker" size={16} color={colors.textPrimary} grows />
                <Text style={[styles.body, styles.voiceText, dir.text, { color: colors.textPrimary }]}>{text}</Text>
              </View>
            ) : (
              <MentionText
                text={text}
                mentions={removed ? undefined : mentions}
                look={{ color: colors.accentText }}
                onHold={options.length > 0 ? () => openOptions(options) : undefined}
                style={[styles.body, removed ? dir.text : dir.own, { color: removed ? colors.textSecondary : colors.textPrimary }]}
              />
            )}
          </Pressable>
        ) : null}

        {c.failed ? <UnsentNote waits={c.waits} onRetry={() => thread.retry(c)} onDiscard={() => thread.discard(c)} style={{ alignSelf: edge }} /> : null}
        {/* Nothing to answer, take back or like until the server has it. */}
        {!c.pending && !removed ? (
          <View style={[styles.actions, { flexDirection: dir.row }]}>
            {held ? null : (
              <Pressable
                onPress={() => require('comment') && thread.reply(c)}
                hitSlop={replySlop}
                accessibilityRole="button"
                testID={`comment-reply-${c.id}`}
                style={({ pressed }) => [styles.action, pressed && heldDim]}
              >
                <Text style={[styles.actionText, { color: colors.textSecondary }]}>{t('comments.reply')}</Text>
              </Pressable>
            )}
            {mine ? (
              <Pressable
                onPress={() => thread.confirmDelete(c)}
                hitSlop={ACTION_SLOP}
                accessibilityRole="button"
                testID={`comment-delete-${c.id}`}
                style={({ pressed }) => [styles.action, pressed && heldDim]}
              >
                <Text style={[styles.actionText, { color: colors.danger }]}>{t('common.delete')}</Text>
              </Pressable>
            ) : null}
            {/* At the far end of the line from Reply, where a thumb finds a heart. */}
            <View style={mirrored ? styles.actionApartLeft : styles.actionApart}>
              <CommentLike comment={c} surface={thread.surface} hitSlop={ACTION_SLOP} />
            </View>
          </View>
        ) : null}

        {c.replyCount > 0 && !thread.state.replies[c.id] ? (
          <Pressable
            onPress={() => void thread.showReplies(c.id)}
            disabled={loading}
            hitSlop={MORE_SLOP}
            accessibilityRole="button"
            accessibilityState={{ busy: loading }}
            // Shown short ("View 3.4K replies"), said whole.
            accessibilityLabel={!loading && c.replyCount > 1 ? t('comments.showReplies', { count: formatNumber(c.replyCount, locale) }) : undefined}
            testID={`comment-more-${c.id}`}
            style={({ pressed }) => [styles.more, { flexDirection: dir.row, alignSelf: edge }, pressed && heldDim]}
          >
            <View style={[styles.moreRule, { backgroundColor: colors.separator }]} />
            <Text style={[styles.actionText, { color: colors.textSecondary }]}>
              {loading
                ? t('common.loading')
                : c.replyCount === 1
                  ? t('comments.showOneReply')
                  : t('comments.showReplies', { count: formatCompact(c.replyCount, locale) })}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * The comment composer, kept above the keyboard by the page (`KeyboardFollow`) and above the home indicator.
 * While replying it names the person, with an ✕ to go back to commenting on the post. `children` sits above the
 * field (the library's voice recorder).
 */
export function CommentComposer({
  thread,
  value,
  onChangeText,
  onSubmit,
  ready,
  placeholder,
  maxLength,
  voice,
  onSticker,
  onGift,
}: {
  thread: CommentThread;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  /** There is something to send. */
  ready: boolean;
  placeholder: string;
  maxLength: number;
  /** Where a comment may be spoken: the microphone stands in Send's place until there is something to send. */
  voice?: VoiceNote;
  /** Sends a sticker as the comment: its button stands there until there is something to send. */
  onSticker: (kind: AnySticker) => void;
  /** Opens a gift for the post's writer, where there may be one: its button stands beside the box. */
  onGift?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  // In Soranî and Arabic the words start on the right and Send sits on the left, as in a chat.
  const dir = useDirection();
  const room = useBarRoom(spacing.md);
  // A sheet keeps clear of the screen's foot by itself.
  const inSheet = useInSheet();
  const bottom = inSheet ? 0 : room.bottom;
  const footBar = useFootBar(inSheet ? 0 : room.behind);
  const field = inSheet ? colors.controlTrack : colors.glassFill;
  const { isGuest, require } = useAccountGate();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  const { user } = useAuth();
  const { replyingTo: target, inputRef: box } = thread;
  const naming = useMentioning(value, onChangeText);
  /* A guest sees where a comment would go, and tapping it offers an account rather than a field that would be refused. */
  if (isGuest) {
    return (
      <View onLayout={footBar} style={[styles.composerWrap, { paddingBottom: bottom }]}>
        <Pressable
          onPress={() => require('comment')}
          accessibilityRole="button"
          accessibilityLabel={placeholder}
          testID="comment-composer-guest"
          style={({ pressed }) => [styles.composer, dir.row === 'row-reverse' ? styles.composerRtl : null, { flexDirection: dir.row, backgroundColor: field, opacity: pressed ? pressedDim : 1 }]}
        >
          <Text style={[styles.closed, dir.text, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {placeholder}
          </Text>
          <BarSlot>
            <View style={styles.send}>
              <Icon name="lock" size={20} color={colors.textSecondary} />
            </View>
          </BarSlot>
        </Pressable>
      </View>
    );
  }
  // A held account reads the thread as usual; the box waits until a person has checked the account, or while a parent
  // has commenting turned off.
  if (held || postsOff) {
    return (
      <View onLayout={footBar} style={[styles.composerWrap, { paddingBottom: bottom }]}>
        {held ? <HeldNotice style={styles.held} /> : <ParentalNote part="posts" style={styles.held} />}
      </View>
    );
  }
  return (
    <View onLayout={footBar} style={[styles.composerWrap, { paddingBottom: bottom }]}>
      {target ? (
        <View style={[styles.replying, { flexDirection: dir.row }]}>
          <Text style={[styles.replyingText, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
            {t('comments.replyingTo', { name: target.name })}
          </Text>
          <Pressable
            onPress={thread.cancelReply}
            hitSlop={(MIN_TOUCH_TARGET - 24) / 2}
            accessibilityRole="button"
            accessibilityLabel={t('comments.cancelReply')}
            style={({ pressed }) => [styles.cancel, pressed && heldDim]}
          >
            <Icon name="close" size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}
      {voice?.note}
      {/* A minor's comments are read only by them and their friends, so they are told before they write one. */}
      {user?.minor === true ? (
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('comments.friendsOnly')}</Text>
      ) : null}
      <MentionPeople of={naming} style={styles.naming} />
      {/* Out of the way while a recording runs, but there, so its words and the keyboard are kept. */}
      <View style={[styles.beside, { flexDirection: dir.row }, voice?.recording && styles.away]}>
        <View style={[styles.composer, styles.box, dir.row === 'row-reverse' ? styles.composerRtl : null, { flexDirection: dir.row, backgroundColor: field }]}>
          <BarField
            ref={box}
            hint={placeholder}
            accessibilityLabel={target ? t('comments.replyingTo', { name: target.name }) : placeholder}
            value={value}
            onChangeText={onChangeText}
            {...naming.field}
            maxLength={maxLength}
          />
          <BarSlot>
            {ready ? null : <StickerButton onPick={onSticker} testID="comment-sticker" />}
            {/* The one send control every field in the app has. */}
            {ready ? <SendButton ready onPress={onSubmit} label={t('comments.post')} /> : voice?.button}
          </BarSlot>
        </View>
        {onGift ? (
          <BarSlot style={styles.gift}>
            <Pressable onPress={onGift} accessibilityRole="button" accessibilityLabel={t('post.gift')} testID="comment-gift" style={({ pressed }) => [styles.send, pressed && heldDim]}>
              <Icon name="gift" size={26} color={colors.textPrimary} />
            </Pressable>
          </BarSlot>
        ) : null}
      </View>
    </View>
  );
}

/** The loading placeholder: three grey comments laid out like real ones. */
export function CommentsSkeleton(): React.JSX.Element {
  const dir = useDirection();
  return (
    <View>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.comment, { flexDirection: dir.row }]}>
          <Skeleton width={AVATAR} height={AVATAR} radius={radii.pill} />
          <View style={styles.main}>
            <SkeletonText size={typography.sizes.text} width={i === 1 ? 72 : 96} />
            <SkeletonText size={typography.sizes.text} width={i === 1 ? '54%' : '80%'} />
          </View>
        </View>
      ))}
    </View>
  );
}

/*
 * A thread is the app's densest stack of controls, so no two reaches overlap (where they do, the later one takes
 * the tap): each reaches into a gap only as far as its neighbour leaves, and up to 44 where there is room.
 *
 * - Reply and Report are 24 tall and 16 apart; they reach 12 up and 8 down (44), and 8 toward each other.
 * - The next comment starts 12 below the last line: that line reaches 8 of it and the next name 4. The name
 *   reaches
 *   12 down into the text below it and 4 to either side.
 * - "Show replies" is 18 below Reply; each reaches 8 toward the other, so 40 tall.
 */
/** A comment option, named for screen readers, whose hold is not a gesture they make. */
type CommentOption = SheetAction & { name: string };

/** Half the 8 between a picture and the text beside it. */
const SEAM = spacing.sm / 2;
const ACTION_SLOP = { top: 12, bottom: 8, left: 8, right: 8 };
const BYLINE_SLOP = { top: SEAM, bottom: 12, left: SEAM, right: SEAM };
const MORE_SLOP = { top: 8, bottom: 8 };

const styles = StyleSheet.create({
  olderComments: { alignSelf: 'center', marginTop: spacing.md },
  comment: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.ms },
  pending: { opacity: 0.6 },
  main: { flex: 1, gap: 2 },
  byline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  who: { flexShrink: 1 },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  age: { fontSize: typography.sizes.text },
  body: { fontSize: typography.sizes.text },
  waits: { fontSize: typography.sizes.text },
  voice: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  voiceText: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: spacing.md, paddingTop: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  actionApart: { marginLeft: 'auto' },
  actionApartLeft: { marginRight: 'auto' },
  actionText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  more: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, paddingVertical: spacing.xs, alignSelf: 'flex-start' },
  moreRule: { width: 24, height: StyleSheet.hairlineWidth },
  // Under the words of the comment they answer, not under its picture.
  replies: { marginLeft: AVATAR + spacing.sm },
  repliesRight: { marginRight: AVATAR + spacing.sm },
  composerWrap: { gap: spacing.sm, paddingTop: spacing.sm },
  held: { marginHorizontal: spacing.md },
  // Across the whole page, its own room being what parts it from the field.
  naming: { marginBottom: -spacing.sm, marginHorizontal: -layout.gutter },
  replying: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  replyingText: { flex: 1, fontSize: typography.sizes.text },
  note: { paddingHorizontal: spacing.md, fontSize: typography.sizes.text },
  cancel: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: radii.lg, paddingRight: spacing.xs, paddingVertical: 2 },
  away: { display: 'none' },
  // In the middle of the field's own room above and below.
  gift: { marginBottom: 2 },
  beside: { alignItems: 'flex-end', gap: spacing.xs },
  box: { flex: 1 },
  // Send's room on the left.
  composerRtl: { paddingLeft: spacing.xs, paddingRight: 0 },
  // As the field stands, for somebody who may not write in it.
  closed: { flex: 1, fontSize: typography.sizes.text, lineHeight: 22, paddingVertical: 11, paddingHorizontal: spacing.md },
  send: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
