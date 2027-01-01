import { useMemo, useRef } from 'react';
import { placeMessages, type ThreadPlace } from '@kurda/shared';
import { asBefore } from '../api/asBefore';
import { useI18n } from '../i18n/I18nContext';
import { useDayStart } from '../i18n/useClock';

/**
 * Where each message of a thread, oldest first, sits: its day, its place in its run, whether it says the time. One that
 * sits as it did keeps the very same place, so that a new message draws itself and its neighbour, not the whole thread.
 */
export function usePlaces(thread: Parameters<typeof placeMessages>[0]): ReadonlyMap<string, ThreadPlace> {
  const { t, locale } = useI18n();
  const today = useDayStart();
  const before = useRef<ReadonlyMap<string, ThreadPlace>>(new Map());
  return useMemo(() => {
    const places = placeMessages(thread, new Date(today), { locale, today: t('chat.day.today'), yesterday: t('chat.day.yesterday'), earlier: t('chat.day.earlier') });
    for (const [id, place] of places) places.set(id, asBefore(before.current.get(id), place));
    before.current = places;
    return places;
  }, [thread, today, locale, t]);
}
