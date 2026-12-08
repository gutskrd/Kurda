import { useEffect, useState } from 'react';
import { useT } from '../i18n/I18nProvider';

/** Whether the browser says it has a connection, kept up to date as it changes. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = (): void => setOnline(true);
    const off = (): void => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/**
 * A quiet pill under the top bar while the browser has no connection, as on the phone. Being offline is not a failure,
 * so it wears a raised neutral surface rather than an error's red; each page handles its own retries.
 */
export function OfflinePill(): React.JSX.Element {
  const t = useT();
  const online = useOnline();
  return (
    <div className="offline-pill-wrap" role="status" aria-live="polite">
      {online ? null : <span className="offline-pill">{t('net.offline.banner')}</span>}
    </div>
  );
}
