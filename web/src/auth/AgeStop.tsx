import { useState } from 'react';
import { MIN_SIGNUP_AGE } from '@kurda/shared';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { shareOrCopy } from '../lib/shareOrCopy';
import { ageStopLine } from './ageStopMemory';
import { AuthCard } from './AuthCard';

/** The three things a parent does in the phone app, in order. */
const STEPS: readonly MessageKey[] = ['age.parent.step.signIn', 'age.parent.step.add', 'age.parent.step.code'];

/** Where a parent reads how a child profile works: the privacy policy's part on children. */
function childProfilesPage(): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hevalo.app';
  return `${origin}/privacy#children`;
}

/**
 * What somebody too young for an account sees instead: Hevalo over the card as on the sign-up page it replaces, why
 * there is no account, how a parent makes them a child profile in the phone app, a message to send that parent, and the
 * part of the site that needs no account. Where a country sets the age above 13 the page names it, and where no child
 * profile covers the years between, it leaves the parent's steps out. It gives no way to try the age question again.
 * Nothing is asked of the child, and the message goes only where the child chooses to send it.
 */
export function AgeStop({ accountClosed = false }: { accountClosed?: boolean }): React.JSX.Element {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [line] = useState(ageStopLine);
  const here = line.minimumAge > MIN_SIGNUP_AGE;
  const lead = accountClosed
    ? t('age.stop.closed')
    : !here
      ? t('age.parent.lead')
      : line.parentMakes
        ? t('age.here.refusedParent', { age: line.minimumAge })
        : t('age.here.refused', { age: line.minimumAge });

  async function share(): Promise<void> {
    const text = t('age.parent.shareMessage', { link: childProfilesPage() });
    const outcome = await shareOrCopy({ text });
    if (outcome === 'shared' || outcome === 'dismissed') return;
    // A refused clipboard leaves nothing to say: the steps are on the page to read aloud or show.
    setCopied(outcome === 'copied');
  }

  return (
    <div className="auth-wrap">
      <AuthCard>
        <div className="age-stop">
          <h1>{line.parentMakes ? t('age.parent.title') : t('age.here.title')}</h1>
          <p className="age-stop-lead" role="status">
            {lead}
          </p>
          {line.parentMakes && (
            <>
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
            </>
          )}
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
