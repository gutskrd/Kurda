import { useEffect, useSyncExternalStore } from 'react';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useI18n } from '../i18n/I18nContext';

/**
 * Whether the page in front says by itself that there is no connection, so that the app's own note at the foot
 * (net/OfflineBanner.tsx) does not say it a second time, over the page's words.
 */

let sayers = 0;
const watchers = new Set<() => void>();
const count = (by: 1 | -1): void => {
  sayers += by;
  for (const watcher of [...watchers]) watcher();
};

/** For a piece that says so while `on`; one on a covered page or another tab does not count. */
export function useSaysOffline(on: boolean): void {
  const says = useScreenAwake() && on;
  useEffect(() => {
    if (!says) return undefined;
    count(1);
    return () => count(-1);
  }, [says]);
}

/** The same for a page's own line about what went wrong, while that line is the one about the connection. */
export function useOfflineLine(line: string | null | undefined): void {
  const { t } = useI18n();
  useSaysOffline(!!line && line === t('error.offline'));
}

export function useOfflineSaidHere(): boolean {
  return useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => void watchers.delete(watcher);
    },
    () => sayers > 0,
  );
}
