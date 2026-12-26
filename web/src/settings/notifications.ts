import type { Translate } from '../i18n/I18nProvider';
import type { InboxNote, NoteView } from '../reports/notifications';

/** The Hevalo team's free username change, leading to the page where it is used. */
export function ticketNotification(note: InboxNote, t: Translate): NoteView | null {
  if (note.data?.kind !== 'username_ticket') return null;
  return { title: t('notify.usernameTicket.title'), body: t('notify.usernameTicket.body'), to: '/app/settings/account' };
}
