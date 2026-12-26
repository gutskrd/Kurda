import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';
import type { InboxNote, NoteView } from '../reports/notifications';

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null);

const LINE: Record<string, MessageKey> = { post: 'notify.mention.post', comment: 'notify.mention.comment', bio: 'notify.mention.bio' };

/**
 * Being mentioned, in the reader's language, opening the post (also for a comment under it) or the profile the name stands
 * on. Without the name of who did it the server's own line is shown.
 */
export function mentionNotification(note: InboxNote, t: Translate): NoteView | null {
  const data = note.data;
  if (!data || typeof data !== 'object' || data.kind !== 'mention') return null;
  const name = str(data.fromName);
  const line = LINE[str(data.where) ?? ''];
  if (!name || !line) return null;
  const post = str(data.postId);
  const by = str(data.fromUserId);
  const to = post ? `/app/${data.postType === 'image' ? 'dimen' : 'library'}/${post}` : by ? `/app/users/${by}` : null;
  return to ? { title: t('notify.mention.title'), body: t(line, { name }), to } : null;
}
