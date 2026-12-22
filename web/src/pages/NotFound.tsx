import { LinkButton } from '../components/Button';
import { useDigits, useT } from '../i18n/I18nProvider';
import { StateArt } from '../components/states';

/** The page for an address that leads nowhere; `home` is where its button goes, the app's own start inside the app. */
export function NotFound({ home = '/' }: { home?: string }): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  return (
    <div className="container" style={{ padding: '72px 24px 96px', textAlign: 'center' }}>
      {/* Hevalo puzzled at the page that is not there, as over any page that could not be shown. */}
      <StateArt puzzled />
      <p className="eyebrow">{digits(404)}</p>
      <h1 className="display" style={{ marginTop: 8, fontSize: 'var(--text-title)' }}>
        {t('notFound.title')}
      </h1>
      <p className="lead" style={{ margin: '16px auto 30px', maxWidth: '44ch' }}>
        {t('notFound.body')}
      </p>
      <LinkButton to={home} size="lg">
        {t('notFound.backHome')}
      </LinkButton>
    </div>
  );
}
