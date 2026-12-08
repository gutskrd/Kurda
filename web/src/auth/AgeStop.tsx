import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { AuthCard } from './AuthCard';

const STOP_KEY = 'hevalo.ageStop';

/** The three things a parent does in the phone app, in order. */
const STEPS: readonly MessageKey[] = ['age.parent.step.signIn', 'age.parent.step.add', 'age.parent.step.code'];

/**
 * Remembers for this browser session that sign-up stopped on age, so a reload or Back keeps the explanation rather
 * than offering an empty form to retry with another year. Session storage, so a different person tomorrow is asked
 * afresh; without storage the stop lasts as long as the page.
 */
export type AgeStopKind = 'refused' | 'closed';

export function rememberAgeStop(kind: AgeStopKind): void {
  try {
    sessionStorage.setItem(STOP_KEY, kind);
  } catch {
    // Private mode or storage disabled: the in-page state is enough.
  }
}

export function ageStopRemembered(): AgeStopKind | null {
  try {
    const kind = sessionStorage.getItem(STOP_KEY);
    return kind === 'refused' || kind === 'closed' ? kind : null;
  } catch {
    return null;
  }
}

/** Where a parent reads how a child profile works: the privacy policy's part on children. */
function childProfilesPage(): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hevalo.app';
  return `${origin}/privacy#children`;
}

/**
 * What somebody under 13 sees instead of an account: Hevalo over the card as on the sign-up page it replaces, why there
 * is no account, how a parent makes them a child profile in the phone app, a message to send that parent, and the part
 * of the site that needs no account. It gives no way to try the age question again. Nothing is asked of the child, and
 * the message goes only where the child chooses to send it.
 */
export function AgeStop({ accountClosed = false }: { accountClosed?: boolean }): React.JSX.Element {
  const t = useT();
  const [copied, setCopied] = useState(false);

  async function share(): Promise<void> {
    const text = t('age.parent.shareMessage', { link: childProfilesPage() });
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        // Dismissing the sheet is a choice; a browser that refuses to share falls through to copying.
        if ((err as { name?: string } | null)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // A refused clipboard leaves nothing to say: the steps are on the page to read aloud or show.
      setCopied(false);
    }
  }

  return (
    <div className="auth-wrap">
      <AuthCard>
        <div className="age-stop">
          <h1>{t('age.parent.title')}</h1>
          <p className="age-stop-lead" role="status">
            {accountClosed ? t('age.stop.closed') : t('age.parent.lead')}
          </p>
          <h2 className="age-stop-how">{t('age.parent.how')}</h2>
          <ol className="age-stop-steps">
            {STEPS.map((step) => (
              <li key={step}>{t(step)}</li>
            ))}
          </ol>
          <button type="button" className="btn btn-primary btn-block" onClick={() => void share()}>
            {t('age.parent.share')}
          </button>
          <p className="age-stop-copied" role="status">
            {copied ? t('age.parent.copied') : ''}
          </p>
          <p className="age-stop-meanwhile">{t('age.parent.meanwhile')}</p>
          <Link to="/app/alphabet" className="btn btn-secondary btn-block">
            {t('age.stop.alphabet')}
          </Link>
          {accountClosed ? null : <p className="age-stop-kept">{t('age.parent.nothingKept')}</p>}
        </div>
      </AuthCard>
    </div>
  );
}
