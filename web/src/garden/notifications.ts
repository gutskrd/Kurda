import type { Translate } from '../i18n/I18nProvider';
import type { InboxNote, NoteView } from '../reports/notifications';

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null);

/**
 * A friend’s visit to the reader’s garden (`garden_visit`: watered a flower, or left a kind word) in the reader’s
 * language, opening the garden where the visit is listed. Without the friend’s name the server’s line is shown.
 */
export function gardenNotification(note: InboxNote, t: Translate): NoteView | null {
  const data = note.data;
  if (!data || typeof data !== 'object' || data.kind !== 'garden_visit') return null;
  const name = str(data.fromName);
  if (!name) return null;
  if (data.what === 'watered') return { title: t('notify.gardenWatered.title'), body: t('notify.gardenWatered.body', { name }), to: '/app/garden' };
  if (data.what === 'word') return { title: t('notify.gardenWord.title'), body: t('notify.gardenWord.body', { name }), to: '/app/garden' };
  return null;
}
