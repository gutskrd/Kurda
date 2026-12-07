import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { useT } from '../i18n/I18nProvider';
import { SETTINGS_HOME, settingsPath } from '../settings/catalogue';

/**
 * Asks a member to agree again after the Terms or the Privacy Policy changed in a way that matters (/me says
 * needsReconsent; the version is the date both pages show, @kurda/shared legal.ts). It stays out of the way on the two
 * pages and in Settings, so they can be read and the account deleted instead; closing it asks again on the next visit.
 */
export function ReconsentPrompt(): React.JSX.Element | null {
  const t = useT();
  const { status, user, client, refreshUser } = useAuth();
  const { pathname } = useLocation();
  const [later, setLater] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // A session that has just signed in holds the sign-in's answer, which does not say; /me does.
  const unknown = status === 'signedIn' && user !== null && user.needsReconsent === undefined ? user.id : null;
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!unknown || asked.current === unknown) return;
    asked.current = unknown;
    void refreshUser();
  }, [unknown, refreshUser]);

  const reading = /^\/(terms|privacy)\/?$/.test(pathname) || pathname.startsWith(SETTINGS_HOME);
  const open = status === 'signedIn' && user?.needsReconsent === true && user.kind !== 'child' && !later && !agreed && !reading;

  const agree = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    const res = await client.post('/me/consent', { acceptPolicy: true });
    setBusy(false);
    if (!res.ok) {
      setFailed(true);
      return;
    }
    setAgreed(true);
    void refreshUser();
  };

  return (
    <Modal open={open} onClose={() => setLater(true)} label={t('reconsent.title')}>
      <div className="reconsent">
        <h2 className="reconsent-title">{t('reconsent.title')}</h2>
        <p className="reconsent-body">{t('reconsent.body')}</p>
        <p className="reconsent-links">
          <Link className="doc-link reach-line" to="/terms">
            {t('footer.terms')}
          </Link>
          <Link className="doc-link reach-line" to="/privacy">
            {t('footer.privacy')}
          </Link>
        </p>
        {failed && (
          <p className="reconsent-error" role="alert">
            {t('reconsent.failed')}
          </p>
        )}
        <Button size="lg" block onClick={() => void agree()} disabled={busy}>
          {t('reconsent.agree')}
        </Button>
        <Link className="reconsent-leave reach-line" to={settingsPath('delete')}>
          {t('reconsent.leave')}
        </Link>
      </div>
    </Modal>
  );
}
