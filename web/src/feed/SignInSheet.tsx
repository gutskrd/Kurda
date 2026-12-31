/** The app's invitation to join, as a sheet over the page, for a press a visitor cannot make yet; both ways in come back here. */
import { Link, useLocation } from 'react-router-dom';
import { Sheet } from '../components/Sheet';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

export function SignInSheet({ open, onClose, what }: { open: boolean; onClose: () => void; what: MessageKey }): React.JSX.Element {
  const t = useT();
  const location = useLocation();
  const from = location.pathname + location.search;
  return (
    <Sheet open={open} onClose={onClose} label={t('gate.title')} className="signin-sheet">
      <h2 className="signin-sheet-title">{t('gate.title')}</h2>
      <p className="muted">{t('gate.body', { what: t(what) })}</p>
      <div className="gate-actions">
        <Link to="/register" className="btn btn-primary" state={{ from }}>
          {t('auth.login.createAccount')}
        </Link>
        <Link to="/login" className="btn btn-secondary" state={{ from }}>
          {t('nav.login')}
        </Link>
      </div>
    </Sheet>
  );
}
