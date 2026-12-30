import { useT } from '../i18n/I18nProvider';

/** Opens `to`, an address on this site, at the same place in the phone app (its own `hevalo://` addresses, mobile/App.tsx). */
export function OpenApp({ to = '/' }: { to?: string }): React.JSX.Element {
  const t = useT();
  return (
    <a className="btn btn-primary btn-lg open-app" href={`hevalo://${to.replace(/^\/+/, '')}`}>
      {t('open.button')}
    </a>
  );
}
