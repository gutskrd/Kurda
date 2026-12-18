import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { checkUsername, isBelowMinimumAge, signupRefusalOf, type CompanionStatus } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { AuthCard } from '../auth/AuthCard';
import { arrivalPause, holdArrival } from '../auth/arrival';
import { useFieldProblem, type AuthField } from '../auth/fieldProblem';
import { Button } from '../components/Button';
import { PasswordInput } from '../components/PasswordInput';
import { useI18n, useT } from '../i18n/I18nProvider';
import { LanguagePicker } from '../i18n/LanguagePicker';
import { BirthMonthFields, EMPTY_BIRTH_MONTH, birthMonthOf } from '../auth/BirthMonthFields';
import { AgeStop } from '../auth/AgeStop';
import { ageStopRemembered, rememberAgeStop, type AgeStopKind } from '../auth/ageStopMemory';
import { rememberAfterSignup } from '../auth/afterSignup';
import { UsernameField } from '../auth/UsernameField';
import { cleanEmail, emailFault, newPasswordFault } from '../auth/validators';
import { usernameRefusalText } from '../lib/usernameText';
import { peekRoadDraft } from '../road/draft';
import { RoadCard } from '../road/RoadCard';
import { useChallenge } from '../auth/useChallenge';

/** The fields this form can mark: the three the server refuses over, and the birth month and year. */
type Field = AuthField | 'birth';

/**
 * Create an account (/register). A refusal about one field is said under it, which is marked, shaken and focused
 * (auth/fieldProblem.ts). The username and password rules show under their fields from the start; the username field
 * lowercases as you type and names disallowed characters before anything is sent (auth/UsernameField.tsx). An address
 * that may already have an account is not a field problem and shows above the form.
 *
 * Under a guest's session (/try/save, try/GuestScope.tsx) the same form saves their progress: the account made is the
 * guest's own, claimed with everything learned on it.
 */
export function Register(): React.JSX.Element {
  const { register, user } = useAuth();
  const claiming = user?.guest === true;
  const navigate = useNavigate();
  const location = useLocation();
  const { locale, setLocale } = useI18n();
  const t = useT();

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [birth, setBirth] = useState(EMPTY_BIRTH_MONTH);
  const [error, setError] = useState<string | null>(null);
  /** The server's code for the refusal, where it calls for a way on rather than a fix to the form. */
  const [errorCode, setErrorCode] = useState<string | null>(null);
  // A road built on /start waits in this browser; the account is what keeps it.
  const [road] = useState(peekRoadDraft);
  const problems = useFieldProblem<Field>({ email: 'email', username: 'username', password: 'password' });
  const [busy, setBusy] = useState(false);
  // Read once: an earlier refusal in this browser keeps the form away for the days it is remembered (auth/ageStopMemory.ts).
  const [stopped, setStopped] = useState<AgeStopKind | null>(ageStopRemembered);
  const [inside, setInside] = useState(false);
  const held = useRef<(() => void) | null>(null);
  useEffect(() => () => held.current?.(), []);
  /*
   * The human check, a third party's, starts only once a birth month of 13 or over is chosen, so nothing is fetched for
   * a child, and is solved while the rest is filled in. The server still asks its token of every sign-up.
   */
  const born = birthMonthOf(birth);
  const oldEnough = born !== null && !isBelowMinimumAge({ year: born.birthYear, month: born.birthMonth });
  const challenge = useChallenge(claiming ? 'claim' : 'signup', oldEnough);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    problems.clear();
    // The rules the server would refuse by, every field at fault said at once, in the form's order.
    const name = checkUsername(username);
    const chosen = birthMonthOf(birth);
    const found: Array<readonly [Field, string]> = [];
    const emailWrong = emailFault(email, t);
    if (emailWrong) found.push(['email', emailWrong]);
    if (!name.ok) found.push(['username', usernameRefusalText(name.reason, name.reason === 'invalid-chars' ? name.chars : undefined, t)]);
    const passwordWrong = newPasswordFault(password, t);
    if (passwordWrong) found.push(['password', passwordWrong]);
    if (!chosen) found.push(['birth', t('age.required')]);
    if (!name.ok || !chosen || found.length > 0) {
      problems.showAll(found);
      return;
    }
    setBusy(true);
    const captchaToken = await challenge.token();
    // Once made, the page stays a moment for Hevalo, then leaves by itself.
    const release = holdArrival();
    held.current = release;
    // The chosen language is the account's from the start, so the confirmation email uses it.
    const err = await register({ email: cleanEmail(email), username: name.value, password, locale, ...chosen, ...(captchaToken ? { captchaToken } : {}) });
    challenge.spend();
    if (err) release?.();
    setBusy(false);
    if (err?.code === 'UNDER_MINIMUM_AGE') {
      // No account was made; the explanation replaces the form and stays.
      rememberAgeStop('refused', Date.now(), signupRefusalOf(err.details));
      setStopped('refused');
    } else if (err?.field) {
      problems.show(err.field, err.message);
    } else if (err) {
      // Refused with no token to show: the check is the likelier cause, and the reader can do something about it.
      setError(err.code === 'SIGNUP_REJECTED' && challenge.present && !captchaToken ? t('auth.challenge.failed') : err.message);
      setErrorCode(err.code ?? null);
    } else {
      // A friend's invite or a story quiz that sent them here opens once the email is confirmed (pages/VerifyEmail).
      rememberAfterSignup((location.state as { from?: unknown } | null)?.from);
      setInside(true);
      if (release) await arrivalPause();
      release?.();
      navigate('/app', { replace: true });
    }
  }

  if (stopped) return <AgeStop accountClosed={stopped === 'closed'} />;

  const companion: CompanionStatus = inside ? 'success' : busy ? 'busy' : error || problems.any ? 'error' : 'idle';
  const emailProblem = problems.of('email');
  const usernameProblem = problems.of('username');
  const passwordProblem = problems.of('password');

  return (
    <div className="auth-wrap">
      <AuthCard status={companion} word="welcome">
        <div className="auth-head">
          <h1>{claiming ? t('try.save.title') : road ? t('register.road.title') : t('auth.register.title')}</h1>
          <p>{claiming ? t('try.save.body') : road ? t('register.road.body') : t('auth.register.freeToStart')}</p>
        </div>
        {road && (
          <div className="register-road">
            <RoadCard road={road} goal={road.goal} />
          </div>
        )}

        <form onSubmit={submit} noValidate>
          {/* Said calmly with both ways on (sign in, new password), and as vague as the server about whether the address is registered. */}
          {error && errorCode === 'REGISTRATION_FAILED' ? (
            <div className="msg" role="alert">
              {error}
              <span className="msg-actions">
                <Link to="/login" state={location.state} className="btn btn-secondary btn-sm">
                  {t('nav.login')}
                </Link>
                <Link to="/forgot-password" className="btn btn-ghost btn-sm">
                  {t('auth.reset.title')}
                </Link>
              </span>
            </div>
          ) : (
            error && (
              <div className="msg msg-error" role="alert">
                {error}
              </div>
            )
          )}

          <div className={problems.fieldClass('email')}>
            <label className="field-label" htmlFor="email">
              {t('auth.email')}
            </label>
            <input
              id="email"
              className="input"
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                problems.clear('email');
              }}
              autoComplete="email"
              placeholder="you@example.com"
              required
              autoFocus
              aria-invalid={emailProblem ? true : undefined}
              aria-describedby={emailProblem ? 'email-hint email-error' : 'email-hint'}
            />
            <span className="field-hint" id="email-hint">
              {t('auth.register.emailHint')}
            </span>
            {emailProblem && (
              <span className="field-problem" id="email-error" role="alert">
                {emailProblem}
              </span>
            )}
          </div>

          <UsernameField
            id="username"
            label={t('auth.username')}
            value={username}
            onChange={(next) => {
              setUsername(next);
              problems.clear('username');
            }}
            problem={usernameProblem}
            urgent
            placeholder={t('auth.register.usernameHelp')}
            about={t('auth.register.usernameSeen')}
            className={problems.fieldClass('username')}
          />

          <div className={problems.fieldClass('password')}>
            <label className="field-label" htmlFor="password">
              {t('auth.password')}
            </label>
            <PasswordInput
              id="password"
              value={password}
              onChange={(next) => {
                setPassword(next);
                problems.clear('password');
              }}
              autoComplete="new-password"
              invalid={Boolean(passwordProblem)}
              describedBy={passwordProblem ? 'password-hint password-error' : 'password-hint'}
            />
            <span className="field-hint" id="password-hint">
              {t('auth.passwordHint')}
            </span>
            {passwordProblem && (
              <span className="field-problem" id="password-error" role="alert">
                {passwordProblem}
              </span>
            )}
          </div>

          <BirthMonthFields
            value={birth}
            onChange={(next) => {
              setBirth(next);
              problems.clear('birth');
            }}
            disabled={busy}
            problem={problems.of('birth')}
            className={problems.fieldClass('birth', 'field birth-month')}
          />

          {/* Asked here so the new account, and its welcome email, are in the chosen language from the start. */}
          <div className="field">
            <LanguagePicker value={locale} onChange={setLocale} help={t('language.chooseHelp')} disabled={busy} />
          </div>

          {challenge.box}

          <Button type="submit" block busy={busy} aria-label={busy ? t('auth.register.submitting') : undefined}>
            {claiming ? t('try.offer.save') : t('auth.register.submit')}
          </Button>

          {/* The sentence names two documents, so it links to both. */}
          <p className="oauth-note">
            {t('auth.register.terms')}{' '}
            <Link to="/terms" className="doc-link">{t('footer.terms')}</Link>
            {' · '}
            <Link to="/privacy" className="doc-link">{t('footer.privacy')}</Link>
          </p>
        </form>

        <p className="auth-alt">
          {t('auth.register.haveAccount')}{' '}
          <Link to="/login" state={location.state}>
            {t('auth.register.signIn')}
          </Link>
        </p>
      </AuthCard>
    </div>
  );
}
