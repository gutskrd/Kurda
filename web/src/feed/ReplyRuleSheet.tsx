/** The sheet that sets who may reply to and quote a post, from the composer and from the author's own post menu. */
import { useId } from 'react';
import { REPLY_RULES, type ReplyRule } from '@kurda/shared';
import { Button } from '../components/Button';
import { CheckIcon, GlobeIcon, UserIcon, UsersIcon } from '../components/icons';
import { Sheet } from '../components/Sheet';
import { useT } from '../i18n/I18nProvider';
import { RULE_CHOICE } from './replyRule';
import './postAnswers.css';

/** Each choice's glyph, as on the composer's chip. */
export function RuleIcon({ rule, size = 20 }: { rule: ReplyRule; size?: number }): React.JSX.Element {
  if (rule === 'friends') return <UsersIcon size={size} />;
  if (rule === 'author') return <UserIcon size={size} />;
  return <GlobeIcon size={size} />;
}

/**
 * The three choices as one radio group, each a full row with a check on the chosen one, then a word that the author
 * may always answer, and Done. A pick takes effect at once; Done and every other way out close the sheet.
 */
export function ReplyRuleSheet({
  open,
  value,
  onPick,
  onClose,
}: {
  open: boolean;
  value: ReplyRule;
  onPick: (rule: ReplyRule) => void;
  onClose: () => void;
}): React.JSX.Element {
  const t = useT();
  const id = useId();
  return (
    <Sheet open={open} onClose={onClose} label={t('reply.sheet.title')} className="reply-sheet">
      <h2 className="reply-sheet-title" id={`${id}-title`}>
        {t('reply.sheet.title')}
      </h2>
      <div className="reply-rules" role="radiogroup" aria-labelledby={`${id}-title`}>
        {REPLY_RULES.map((rule) => (
          <label key={rule} className={`reply-rule-row${rule === value ? ' is-on' : ''}`}>
            <input type="radio" name={`${id}-rule`} className="reply-rule-input" checked={rule === value} onChange={() => onPick(rule)} />
            <span className="reply-rule-icon" aria-hidden="true">
              <RuleIcon rule={rule} />
            </span>
            <span className="reply-rule-name">{t(RULE_CHOICE[rule])}</span>
            {rule === value && <CheckIcon size={18} className="reply-rule-check" />}
          </label>
        ))}
      </div>
      <p className="reply-sheet-note">{t('reply.sheet.note')}</p>
      <Button block onClick={onClose}>
        {t('common.done')}
      </Button>
    </Sheet>
  );
}
