import { useEffect, useMemo, useRef, useState } from 'react';
import { refreshFelt } from '../feedback/haptics';
import { RefreshControl } from '../theme/RefreshControl';
import { useNewest } from '../theme/useNewest';

/**
 * Pull to refresh with the app's shared control, tint and haptic (`refreshFelt`), for a list's or scroller's
 * `refreshControl`. The spinner turns until `reload` settles, whether or not it succeeds; failures are the
 * screen's to show. Nothing is updated after the screen unmounts.
 */
export function usePullRefresh(reload: () => unknown, tint?: string): React.JSX.Element {
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(reload);
  useNewest(latest, reload);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const onRefresh = useMemo(
    () =>
      refreshFelt(() => {
        setRefreshing(true);
        void Promise.resolve()
          .then(() => latest.current())
          .catch(() => undefined)
          .finally(() => {
            if (live.current) setRefreshing(false);
          });
      }),
    [],
  );
  return <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tint} />;
}
