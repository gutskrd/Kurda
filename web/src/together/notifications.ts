import type { Translate } from '../i18n/I18nProvider';
import type { InboxNote, NoteView } from '../reports/notifications';

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null);

/**
 * Learning together's news in the reader's language (an ask to join a circle, a work finished or a goal met, a cheer), each opening the
 * Learn together page. Without the friend's name where one belongs, the server's own line is shown.
 */
export function togetherNotification(note: InboxNote, t: Translate): NoteView | null {
  const data = note.data;
  if (!data || typeof data !== 'object') return null;
  const to = '/app/together';
  if (data.kind === 'together_built') return { title: t('notify.togetherBuilt.title'), body: t('notify.togetherBuilt.body'), to };
  if (data.kind === 'together_reached') return { title: t('notify.togetherReached.title'), body: t('notify.togetherReached.body'), to };
  const name = str(data.fromName);
  if (!name) return null;
  if (data.kind === 'together_ask') return { title: t('notify.togetherAsked.title'), body: t('notify.togetherAsked.body', { name }), to };
  if (data.kind === 'together_cheer') return { title: t('notify.togetherCheered.title'), body: t('notify.togetherCheered.body', { name }), to };
  return null;
}
