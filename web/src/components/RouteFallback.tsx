import { useT } from '../i18n/I18nProvider';

/**
 * Stands in for a page while its code arrives: a heading and the line under it, in the page's own classes. It appears
 * after a moment (`.skeleton-region`, ui.css), so a fast answer never flashes grey; its space is held from the start.
 */
export function RouteFallback(): React.JSX.Element {
  const t = useT();
  return (
    <div className="container route-fallback skeleton-region" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{t('common.loading')}</span>
      <div className="page-header" aria-hidden="true">
        <div className="page-title">
          <span className="skeleton skeleton-line" style={{ width: '38%' }} />
        </div>
        <p className="page-sub">
          <span className="skeleton skeleton-line" style={{ width: '62%' }} />
        </p>
      </div>
    </div>
  );
}
