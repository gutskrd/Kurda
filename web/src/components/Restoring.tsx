import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';
import { ErrorState, Loading } from './states';

/**
 * What stands in for a page while the saved session is checked: the loader, or, while Hevalo cannot be reached, that it
 * cannot, with Try again. The check also runs again by itself, so the page arrives once the connection does.
 */
export function Restoring({ label }: { label: string }): React.JSX.Element {
  const t = useT();
  const { unreachable, retryRestore } = useAuth();
  if (!unreachable) return <Loading label={label} />;
  return (
    <div className="container container-narrow restoring-unreachable">
      <ErrorState message={t('error.offline')} onRetry={retryRestore} />
    </div>
  );
}
