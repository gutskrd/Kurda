import { useLocation } from 'react-router-dom';
import { OpenApp } from '../components/OpenApp';
import { usePageMeta, useT } from '../i18n/I18nProvider';
import { StoreButtons } from '../landing/StoreButtons';

/**
 * The page for a link into the app: a post, a profile or a riddle somebody shared, a friend code, or an address from when
 * Hevalo was used in the browser. It opens the same place in the app, and says where the app comes from.
 */
export function InTheApp(): React.JSX.Element {
  const t = useT();
  const { pathname, search } = useLocation();
  usePageMeta(t('open.title'), t('open.body'));
  return (
    <div className="container container-narrow open-page">
      <img className="open-icon" src="/logo.png" alt="" width={112} height={112} />
      <h1 className="page-title">{t('open.title')}</h1>
      <p className="page-sub">{t('open.body')}</p>
      <OpenApp to={`${pathname}${search}`} />
      <StoreButtons />
    </div>
  );
}
