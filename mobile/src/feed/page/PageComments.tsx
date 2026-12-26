import type { StickerKind } from '@kurda/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../auth/AuthContext';
import { askFirst } from '../../comments/askFirst';
import { CommentComposer, CommentList } from '../../comments/CommentList';
import { howManyComments } from '../../comments/howMany';
import { useCommentThread, type CommentDraft } from '../../comments/useCommentThread';
import { useSeenWhenSent } from '../../comments/useSeenWhenSent';
import { repliesClosedKey } from '../../composer/ReplyRule';
import { useI18n } from '../../i18n/I18nContext';
import { formatNumber } from '../../i18n/format';
import { AudioPlayer } from '../../library/AudioPlayer';
import { addComment as answerPost } from '../../library/api';
import { useVoiceNote } from '../../library/VoiceRecorder';
import { uploadVoiceNote } from '../../library/voiceUpload';
import { addComment as answerPicture } from '../../memes/api';
import { ReportSheet, type ReportTarget } from '../../reports/ReportSheet';
import { BottomSheet, SheetScrollView } from '../../theme/BottomSheet';
import { type ScrollView } from '../../theme/Scroll';
import { showNotice } from '../../theme/notice';
import { SheetSlot } from '../../theme/SheetSlot';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, typography } from '../../theme/tokens';
import type { FeedItem } from '../types';

/**
 * A post's comments, rising over its page so the post stays in sight: the thread and the box to answer in, the same as
 * on the post's own page. A pull up gives them the whole screen.
 */

const HEIGHTS = [0.62, 1] as const;

export function PageComments({ item, onChanged, onClose }: { item: FeedItem; onChanged: (next: FeedItem) => void; onClose: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const written = item.targetType === 'library';
  const [draft, setDraft] = useState('');
  const [voice, setVoice] = useState<string | null>(null);
  const [count, setCount] = useState(item.commentCount);
  const [closed, setClosed] = useState(item.canReply === false);
  const [reporting, setReporting] = useState<{ target: ReportTarget; authorId: string | null; name?: string } | null>(null);
  const countBy = useCallback((delta: number) => setCount((n) => Math.max(0, n + delta)), []);
  const wordsBack = useCallback((back: CommentDraft) => {
    setDraft((now) => now || back.body || '');
    if (back.audioUrl) setVoice((now) => now ?? back.audioUrl ?? null);
  }, []);
  const thread = useCommentThread(written ? 'library' : 'images', item.id, countBy, wordsBack);
  const list = useRef<ScrollView>(null);
  useSeenWhenSent(thread, list);
  const voiceNote = useVoiceNote({ value: voice, onChange: setVoice });
  const load = thread.load;
  useEffect(() => void load(), [load]);

  const leave = (): void => {
    if (count !== item.commentCount) onChanged({ ...item, commentCount: count });
    onClose();
  };

  const submit = async (): Promise<void> => {
    const body = draft.trim();
    const spoken = voice;
    if ((!body && !spoken) || !(await askFirst(body, t))) return;
    setDraft('');
    setVoice(null);
    // A refused comment goes back into the box, so nothing written is lost.
    if (await say(body, spoken)) return;
    setDraft((now) => now || body);
    setVoice((now) => now ?? spoken);
  };

  const say = (body: string, spoken: string | null, sticker?: StickerKind): Promise<boolean> =>
    thread.send({ body: body || null, audioUrl: spoken, sticker }, async (parentId) => {
      if (!written) {
        const res = await answerPicture(client, item.id, sticker ? { sticker } : { body }, parentId);
        return res.ok ? { ok: true, comment: res.data } : { ok: false, title: t('comment.failed'), error: res.error };
      }
      let audioMediaId: string | undefined;
      if (spoken) {
        const up = await uploadVoiceNote(client, { uri: spoken }, t, locale);
        if (!up.ok) return { ok: false, title: t('library.voiceCommentFailed'), error: { message: up.error, limited: up.limited } };
        audioMediaId = up.audioMediaId;
      }
      const res = await answerPost(client, item.id, { body: body || undefined, audioMediaId, sticker, parentId });
      if (res.ok) return { ok: true, comment: res.data };
      if (res.error.code === 'REPLIES_CLOSED') {
        showNotice(t(repliesClosedKey(item.replyRule)));
        setClosed(true);
        return { ok: false, title: t('comment.failed'), error: res.error, told: true };
      }
      return { ok: false, title: t('comment.failed'), error: res.error };
    });

  return (
    <BottomSheet
      visible
      onClose={leave}
      title={howManyComments(count, formatNumber(count, locale), t)}
      detents={HEIGHTS}
      contentStyle={styles.sheet}
      testID="page-comments"
    >
      <SheetScrollView ref={list} style={styles.list} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <CommentList
          thread={thread}
          closed={closed}
          renderAudio={(url) => <AudioPlayer url={url} />}
          onReport={(c) =>
            setReporting({
              target: { type: written ? 'library_comment' : 'image_comment', commentId: c.id },
              authorId: c.authorRole === 'user' ? c.authorId : null,
              name: c.author?.username,
            })
          }
        />
      </SheetScrollView>
      {closed ? (
        <View style={[styles.closed, { borderTopColor: colors.separator }]}>
          <Text style={[styles.closedText, { color: colors.textSecondary }]}>{t(repliesClosedKey(item.replyRule))}</Text>
        </View>
      ) : (
        <View style={styles.box}>
          <CommentComposer
            thread={thread}
            value={draft}
            onChangeText={setDraft}
            onSubmit={() => void submit()}
            onSticker={(sticker) => void say('', null, sticker)}
            ready={!!draft.trim() || !!voice}
            placeholder={t(voice ? 'library.notePlaceholder' : 'comments.add')}
            maxLength={written ? 10000 : 2000}
            voice={written ? voiceNote : undefined}
          />
        </View>
      )}
      <SheetSlot>
        {reporting ? (
          <ReportSheet
            visible
            target={reporting.target}
            blockable={reporting.authorId ? { userId: reporting.authorId, name: reporting.name ?? null } : undefined}
            onClose={() => setReporting(null)}
          />
        ) : null}
      </SheetSlot>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // The box stands at the sheet's foot however few comments there are.
  sheet: { flexGrow: 1, paddingHorizontal: 0, gap: 0 },
  box: { paddingHorizontal: spacing.md },
  list: { flex: 1 },
  body: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  closed: { alignItems: 'center', paddingVertical: spacing.ms, borderTopWidth: StyleSheet.hairlineWidth },
  closedText: { fontSize: typography.sizes.text, textAlign: 'center' },
});
