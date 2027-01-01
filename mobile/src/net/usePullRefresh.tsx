import { useEffect, useMemo, useState } from 'react';
import { refreshFelt } from '../feedback/haptics';
import { RefreshControl } from '../theme/RefreshControl';
import { useBox } from '../theme/useBox';
import { useSteady } from '../theme/useSteady';

/**
 * Pull to refresh with the app's shared control, tint and haptic (`refreshFelt`), for a list's or scroller's
 * `refreshControl`. The spinner turns until `reload` settles, whether or not it succeeds; failures are the
 * screen's to show. Nothing is updated after the screen unmounts.
 */
export function usePullRefresh(reload: () => unknown, tint?: string): React.JSX.Element {
  const [refreshing, setRefreshing] = useState(false);
  const live = useBox(true);
  useEffect(() => {
    live.set(true);
    return () => live.set(false);
  }, [live]);
  const pulled = useSteady(() => {
    setRefreshing(true);
    void Promise.resolve()
      .then(reload)
      .catch(() => undefined)
      .finally(() => {
        if (live.get()) setRefreshing(false);
      });
  });
  const onRefresh = useMemo(() => refreshFelt(pulled), [pulled]);
  return <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tint} />;
}
