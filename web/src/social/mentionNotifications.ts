import { ROJ_NOW } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';
import type { InboxNote, NoteView } from '../reports/notifications';

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null);

const LINE: Record<string, MessageKey> = { post: 'notify.mention.post', comment: 'notify.mention.comment', bio: 'notify.mention.bio' };

/** The words of a comment, an answer or a reaction, each a title and the line under it. */
const ABOUT_POST: Record<string, readonly [MessageKey, MessageKey]> = {
  let_in: ['notify.letIn.title', 'notify.letIn.body'],
  commented: ['notify.commented.title', 'notify.commented.body'],
  answered: ['notify.answered.title', 'notify.answered.body'],
  post: ['notify.reactedPost.title', 'notify.reactedPost.body'],
  day: ['notify.reactedDay.title', 'notify.reactedDay.body'],
  joint_ask: ['notify.jointAsked.title', 'notify.jointAsked.body'],
  joint_joined: ['notify.jointJoined.title', 'notify.jointJoined.body'],
  joint_declined: ['notify.jointDeclined.title', 'notify.jointDeclined.body'],
  joint_posted: ['notify.jointPosted.title', 'notify.jointPosted.body'],
};

/** Those told by their kind alone. */
const AS_NAMED: ReadonlySet<unknown> = new Set(['commented', 'answered', 'let_in', 'joint_ask', 'joint_joined', 'joint_declined', 'joint_posted']);

/** Being let in, a comment, an answer, a reaction or news of a post made together, in the reader's language, opening the person or the post; a reaction on a day opens nothing here. */
export function postNotification(note: InboxNote, t: Translate): NoteView | null {
  const data = note.data;
  if (!data || typeof data !== 'object') return null;
  const name = str(data.fromName);
  const reacted = data.kind === 'reacted';
  const about = reacted ? str(data.where) : AS_NAMED.has(data.kind) ? (data.kind as string) : null;
  const words = about ? ABOUT_POST[about] : undefined;
  const emoji = str(data.emoji);
  if (!name || !words || (reacted && !emoji)) return null;
  const post = str(data.postId);
  return {
    title: t(words[0], { name, ...(emoji ? { emoji: emoji === ROJ_NOW ? '🤳' : emoji } : {}) }),
    body: t(words[1]),
    to: post ? `/app/${data.postType === 'image' ? 'dimen' : 'library'}/${post}` : about === 'let_in' ? `/app/users/${str(data.fromUserId) ?? ''}` : undefined,
  };
}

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
