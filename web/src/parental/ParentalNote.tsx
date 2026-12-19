import { Link } from 'react-router-dom';
import { closedHere, type ParentalSwitch, type SocialRuleState } from '@kurda/shared';
import { useSessionUser } from '../auth/AuthProvider';
import { GlobeIcon, ParentalIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { useSupervision } from './Supervision';

/** The rule of the country the person is using Hevalo from that keeps this part closed for them, or null. */
export function useClosedHere(control: ParentalSwitch): SocialRuleState | null {
  const rule = useSessionUser()?.here?.social ?? null;
  return closedHere(rule, control) ? rule : null;
}

/**
 * Whether this part of Hevalo is closed to the person signed in: switched off by a supervised teen's parent, or kept
 * from them by the country or state they are using it from. False for everyone else.
 */
export function useParentalOff(control: ParentalSwitch): boolean {
  const here = useClosedHere(control);
  const byParent = useSupervision().state?.controls[control] === false;
  return here !== null || byParent;
}

/** Why a part is closed where the person is, in one sentence that names the age it opens at, or says no age does. */
function useHereSentence(rule: SocialRuleState): string {
  const t = useT();
  if (rule.opensAt === null) return t('here.learningOnly');
  return t(rule.parentOpens ? 'here.closedParent' : 'here.closed', { age: rule.opensAt });
}

/** The way to a parent link, offered only where a parent's consent opens the part: a line in a note, a button in a place. */
function ConnectParentLink({ asButton = false }: { asButton?: boolean }): React.JSX.Element {
  const t = useT();
  return (
    <Link to="/app/settings/parental" className={asButton ? 'btn btn-secondary' : 'parental-note-link reach-line'}>
      {t('here.connectParent')}
    </Link>
  );
}

/**
 * What a teen sees in place of a closed part: one calm sentence with its glyph, and the way on. A country's rule
 * comes first, since a parent's switch cannot open what the law keeps closed. `compact` is the sentence alone, for
 * the room a single button had.
 */
export function ParentalNote({ control, className, compact = false }: { control: ParentalSwitch; className?: string; compact?: boolean }): React.JSX.Element {
  const t = useT();
  const rule = useClosedHere(control);
  const classes = `parental-note${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`;
  if (rule) return <HereNote rule={rule} classes={classes} compact={compact} />;
  return (
    <div className={classes} role="note">
      <ParentalIcon size={compact ? 18 : 20} className="parental-note-icon" />
      <p className="parental-note-text">
        {t('parental.off')}
        {!compact && (
          <>
            {' '}
            <Link to="/app/settings/parental" className="parental-note-link reach-line">
              {t('parental.seeControls')}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

function HereNote({ rule, classes, compact }: { rule: SocialRuleState; classes: string; compact: boolean }): React.JSX.Element {
  const sentence = useHereSentence(rule);
  return (
    <div className={classes} role="note">
      <GlobeIcon size={compact ? 18 : 20} className="parental-note-icon" />
      <p className="parental-note-text">
        {sentence}
        {!compact && rule.parentOpens && (
          <>
            {' '}
            <ConnectParentLink />
          </>
        )}
      </p>
    </div>
  );
}

/**
 * A whole closed place (Messages with chats off, Letters with letters off): the glyph in its soft circle, the same calm
 * sentence, and the way on. Shown instead of reading anything, so nothing is asked of the server only to be refused.
 */
export function ParentalOffPlace({ control, className }: { control: ParentalSwitch; className?: string }): React.JSX.Element {
  const t = useT();
  const rule = useClosedHere(control);
  if (rule) return <HerePlace rule={rule} className={className} />;
  return (
    <div className={`parental-off${className ? ` ${className}` : ''}`} role="status">
      <span className="parental-lead-glyph" aria-hidden="true">
        <ParentalIcon size={32} />
      </span>
      <p className="parental-off-text">{t('parental.off')}</p>
      <Link to="/app/settings/parental" className="btn btn-secondary">
        {t('parental.seeControls')}
      </Link>
    </div>
  );
}

function HerePlace({ rule, className }: { rule: SocialRuleState; className?: string }): React.JSX.Element {
  const sentence = useHereSentence(rule);
  return (
    <div className={`parental-off${className ? ` ${className}` : ''}`} role="status">
      <span className="parental-lead-glyph" aria-hidden="true">
        <GlobeIcon size={32} />
      </span>
      <p className="parental-off-text">{sentence}</p>
      {rule.parentOpens && <ConnectParentLink asButton />}
    </div>
  );
}
