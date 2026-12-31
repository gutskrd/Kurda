import { StyleSheet } from 'react-native';
import type { ReactNode } from 'react';
import type { ApiError } from '../api/types';
import { spacing } from '../theme/tokens';
import { ErrorRetry } from '../theme/glass';
import { SkeletonList } from '../theme/Skeleton';
import { useBackOnline } from './backOnline';
import { useSaysOffline } from './saysOffline';
import { useIsOnline } from './useNetworkStatus';
import { deriveAsyncState } from './asyncState';
import { useI18n } from '../i18n/I18nContext';
import { EmptyState } from '../theme/EmptyState';

/**
 * Renders a data screen's loading, offline, error-with-retry, empty or ready state, so no screen shows an endless
 * spinner or a blank page. Connectivity is read live; a network error and being offline both show the offline
 * state with a retry, which is made by itself once the connection is back.
 */
export function AsyncBoundary({
  loading,
  error,
  isEmpty,
  onRetry,
  empty,
  skeleton,
  known,
  children,
}: {
  loading: boolean;
  error?: ApiError | null;
  isEmpty?: boolean;
  onRetry?: () => void;
  /** The screen's own empty state; without one it says only that nothing is here yet. */
  empty?: ReactNode;
  /** Loading placeholder; defaults to a list skeleton. */
  skeleton?: ReactNode;
  /** What the phone itself knows of the page, shown in place of the offline note while it has no connection, which the app says at its foot. */
  known?: ReactNode;
  /** Content once ready. Pass a function when it reads loaded data, since it is only called in the ready state. */
  children: React.ReactNode | (() => React.ReactNode);
}): React.JSX.Element {
  const online = useIsOnline();
  const { t } = useI18n();
  const state = deriveAsyncState({ loading, online, error: error ?? null, isEmpty, t });
  useBackOnline(() => onRetry?.(), state.kind === 'offline');
  useSaysOffline(state.kind === 'offline' && !online && !known);

  switch (state.kind) {
    case 'loading':
      return <>{skeleton ?? <SkeletonList style={styles.skeleton} />}</>;

    case 'offline':
      if (known && !online) return <>{known}</>;
      return (
        <EmptyState
          scene="stork"
          title={t('net.offline.title')}
          body={t('net.offline.body')}
          both
          {...(onRetry ? { action: { label: t('common.retry'), onPress: onRetry } } : {})}
        />
      );

    case 'error':
      return state.retryable && onRetry ? (
        <ErrorRetry message={state.message} onRetry={onRetry} />
      ) : (
        <EmptyState scene="stork" title={t('net.loadFailed')} body={state.message} />
      );

    case 'empty':
      return <>{empty ?? <EmptyState scene="ladybird" title={t('civak.empty')} />}</>;

    case 'ready':
      return <>{typeof children === 'function' ? children() : children}</>;
  }
}

const styles = StyleSheet.create({
  skeleton: { padding: spacing.lg },
});
