import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { AuthCard } from '../auth/AuthCard';
import { Button } from '../components/Button';
import { useT } from '../i18n/I18nProvider';
import { useChallenge } from '../auth/useChallenge';

export function ForgotPassword(): React.JSX.Element {
  const t = useT();
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const challenge = useChallenge('reset');

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    const captchaToken = await challenge.token();
    // The endpoint never reveals whether an account exists, so the same confirmation always shows.
    await requestPasswordReset(email, captchaToken ?? undefined);
    challenge.spend();
    setBusy(false);
    // The server quietly sends nothing without the check, so a request that had none is not shown as sent.
    if (challenge.present && !captchaToken) setFailed(true);
    else setSent(true);
  }

  return (
    <div className="auth-wrap">
      <AuthCard status={sent ? 'success' : busy ? 'busy' : 'idle'}>
        <div className="auth-head">
          <h1>{t('auth.reset.title')}</h1>
          <p>{t('auth.reset.forgotHelp')}</p>
        </div>

        {sent ? (
          <>
            <div className="msg msg-success" role="status">
              {t('auth.forgot.sent', { email })}
            </div>
            <Link to="/login" className="btn btn-secondary btn-block">
              {t('auth.forgot.backToSignIn')}
            </Link>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            {failed && (
              <div className="msg msg-error" role="alert">
                {t('auth.challenge.failed')}
              </div>
            )}
            <div className="field">
              <label className="field-label" htmlFor="email">
                {t('auth.email')}
              </label>
              <input
                id="email"
                className="input"
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
                autoFocus
              />
            </div>
            {challenge.box}
            <Button type="submit" block busy={busy} aria-label={busy ? t('auth.sending') : undefined}>
              {t('auth.reset.sendLink')}
            </Button>
            <p className="auth-alt" style={{ border: 0, paddingTop: 16 }}>
              {t('auth.forgot.remembered')} <Link to="/login">{t('auth.signIn')}</Link>
            </p>
          </form>
        )}
      </AuthCard>
    </div>
  );
}
