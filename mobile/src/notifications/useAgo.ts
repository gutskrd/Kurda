import { useI18n } from '../i18n/I18nContext';
import { useClock } from '../i18n/useClock';
import { noticeTime } from './inbox';

/** How long ago something was, in the reader's words, moving on by itself; empty for what has no time. */
export function useAgo(iso: string | null | undefined): string {
  const { t, locale } = useI18n();
  return useClock((now) => (iso ? noticeTime(iso, t, locale, now) : ''));
}
