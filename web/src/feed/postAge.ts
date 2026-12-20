/** How old a post is, as a card's header says it and as its tooltip spells it out. */
import { dayLabel, dateTag } from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';
import { lastSeen } from '../social/time';

/** How long ago, briefly: "5m ago", "3h ago" or "2d ago" within a week, then the date; the full time is the title. */
export function postAge(iso: string, t: Translate, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (Date.now() - d.getTime() < 7 * 24 * 60 * 60 * 1000) return lastSeen(iso, t);
  return dayLabel(d, new Date(), { locale, today: t('feed.today'), yesterday: t('feed.yesterday') });
}

export function fullDate(iso: string, locale: string): string | undefined {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? undefined : d.toLocaleString(dateTag(locale), { dateStyle: 'long', timeStyle: 'short' });
}
