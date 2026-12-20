import type { Translate } from '../i18n/I18nProvider';
import type { InboxNote, NoteView } from '../reports/notifications';
import { dateTag } from '@kurda/shared';

/**
 * The reminders before Hevalo+ charges: a free week ending, a year or six months renewing, or a monthly plan's yearly
 * note, each with the day it happens. Changing or cancelling is done in the phone's app store, so the website's notice
 * points nowhere; without a readable day the server's own line is shown. The one note after a first week-long streak
 * opens the Hevalo+ page from that moment.
 */
export function plusNotification(note: InboxNote, t: Translate, locale: string): NoteView | null {
  const data = note.data;
  if (!data || typeof data !== 'object') return null;
  if (data.kind === 'plus_week') return { title: t('notify.plusWeek.title'), body: t('notify.plusWeek.body'), to: '/app/plus?from=week' };
  if (data.kind !== 'plus_trial_ends' && data.kind !== 'plus_renews' && data.kind !== 'plus_anniversary') return null;
  const at = typeof data.at === 'string' ? new Date(data.at) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const date = at.toLocaleDateString(dateTag(locale), { dateStyle: 'long' });
  if (data.kind === 'plus_trial_ends') return { title: t('notify.plusTrialEnds.title', { date }), body: t('notify.plusTrialEnds.body') };
  if (data.kind === 'plus_anniversary') return { title: t('notify.plusAnniversary.title', { date }), body: t('notify.plusAnniversary.body') };
  const title = data.plan === 'halfyear' ? t('notify.plusRenewsHalf.title', { date }) : t('notify.plusRenews.title', { date });
  return { title, body: t('notify.plusRenews.body') };
}
