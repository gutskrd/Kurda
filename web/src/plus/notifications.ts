import type { Translate } from '../i18n/I18nProvider';
import type { InboxNote, NoteView } from '../reports/notifications';

/**
 * The reminders before Hevalo+ charges: a free week ending, or a year renewing, each with the day it happens. Changing or
 * cancelling is done in the phone's app store, so the website's notice points nowhere; without a readable day the
 * server's own line is shown.
 */
export function plusNotification(note: InboxNote, t: Translate, locale: string): NoteView | null {
  const data = note.data;
  if (!data || typeof data !== 'object') return null;
  if (data.kind !== 'plus_trial_ends' && data.kind !== 'plus_renews') return null;
  const at = typeof data.at === 'string' ? new Date(data.at) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const date = at.toLocaleDateString(locale, { dateStyle: 'long' });
  return data.kind === 'plus_trial_ends'
    ? { title: t('notify.plusTrialEnds.title', { date }), body: t('notify.plusTrialEnds.body') }
    : { title: t('notify.plusRenews.title', { date }), body: t('notify.plusRenews.body') };
}
