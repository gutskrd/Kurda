/** The poll under a new post's words: its choices, how long it stays open, and the way to take it off again. */
import { useEffect, useId, useRef, useState } from 'react';
import { POLL_CHOICE_MAX, POLL_DAYS, POLL_MAX_CHOICES, POLL_MIN_CHOICES, type PollDays, type PollDraft } from '@kurda/shared';
import { CloseButton } from '../components/CloseButton';
import { CloseIcon, PlusIcon } from '../components/icons';
import { type Translate, useDigits, useT } from '../i18n/I18nProvider';
import { textDir } from './textDir';

/** How near a choice's limit its count shows. */
const COUNT_FROM = 10;

function daysLabel(days: PollDays, t: Translate): string {
  if (days === 1) return t('composer.poll.oneDay');
  if (days === 7) return t('composer.poll.oneWeek');
  return t('composer.poll.days', { n: days });
}

/**
 * Two choices to start, up to four; the third and fourth can be taken away again, and a new one takes the focus. Each
 * choice is held to its limit as it is typed, with what is left shown near it. The question is the post's own words.
 */
export function PollEditor({
  poll,
  onChange,
  onRemove,
  onKeyDown,
  firstRef,
}: {
  poll: PollDraft;
  onChange: (next: PollDraft) => void;
  onRemove: () => void;
  /** Ctrl or Cmd+Enter posts from a choice as from the words. */
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  /** The first choice, for the composer to focus when the poll opens under words already written. */
  firstRef?: React.RefObject<HTMLInputElement | null>;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const id = useId();
  const fields = useRef<Array<HTMLInputElement | null>>([]);
  const [focusAt, setFocusAt] = useState<number | null>(null);

  useEffect(() => {
    if (focusAt === null) return;
    fields.current[focusAt]?.focus();
    setFocusAt(null);
  }, [focusAt]);

  const setChoice = (i: number, text: string): void => onChange({ ...poll, choices: poll.choices.map((c, j) => (j === i ? text : c)) });

  function addChoice(): void {
    if (poll.choices.length >= POLL_MAX_CHOICES) return;
    onChange({ ...poll, choices: [...poll.choices, ''] });
    setFocusAt(poll.choices.length);
  }

  function removeChoice(i: number): void {
    onChange({ ...poll, choices: poll.choices.filter((_, j) => j !== i) });
    // Focus stays in the poll, on the choice before the one taken away.
    setFocusAt(i - 1);
  }

  return (
    <div className="cmp-poll" role="group" aria-labelledby={`${id}-label`}>
      <div className="cmp-poll-head">
        <span className="cmp-poll-title" id={`${id}-label`}>
          {t('poll.label')}
        </span>
        <CloseButton className="cmp-poll-remove" label={t('composer.poll.remove')} onClick={onRemove} />
      </div>
      <ol className="cmp-poll-choices">
        {poll.choices.map((choice, i) => {
          const left = POLL_CHOICE_MAX - choice.length;
          const label = t('composer.poll.choice', { n: i + 1 });
          // The first two are the least a poll has; any past them can be taken away again.
          const removable = i >= POLL_MIN_CHOICES;
          return (
            <li key={i} className="cmp-poll-choice">
              <span className="cmp-poll-field">
                <input
                  ref={(el) => {
                    fields.current[i] = el;
                    if (i === 0 && firstRef) firstRef.current = el;
                  }}
                  dir={textDir(choice)}
                  className="input cmp-input cmp-poll-input"
                  value={choice}
                  maxLength={POLL_CHOICE_MAX}
                  placeholder={label}
                  aria-label={label}
                  aria-describedby={left <= COUNT_FROM ? `${id}-left-${i}` : undefined}
                  onChange={(e) => setChoice(i, e.target.value)}
                  onKeyDown={onKeyDown}
                />
                {left <= COUNT_FROM && (
                  <span className="cmp-count cmp-poll-count">
                    <span aria-hidden="true">{digits(left)}</span>
                    <span className="sr-only" id={`${id}-left-${i}`}>
                      {t('composer.charsLeft', { n: left })}
                    </span>
                  </span>
                )}
              </span>
              {removable && (
                <button type="button" className="cmp-tool cmp-poll-drop" aria-label={t('composer.poll.removeChoice', { n: i + 1 })} onClick={() => removeChoice(i)}>
                  <CloseIcon size={18} />
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {poll.choices.length < POLL_MAX_CHOICES && (
        <button type="button" className="link-button cmp-poll-add" onClick={addChoice}>
          <PlusIcon size={18} />
          {t('composer.poll.addChoice')}
        </button>
      )}
      <fieldset className="cmp-kind cmp-poll-length">
        <legend className="cmp-poll-legend">{t('composer.poll.length')}</legend>
        {POLL_DAYS.map((days) => (
          <label key={days} className={`cmp-kind-option${poll.days === days ? ' is-on' : ''}`}>
            <input type="radio" name={`${id}-days`} checked={poll.days === days} onChange={() => onChange({ ...poll, days })} />
            {daysLabel(days, t)}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

/** An edited post's poll, shown as it stands: once posted it cannot be changed, only kept. */
export function PollLocked({ choices }: { choices: readonly string[] }): React.JSX.Element {
  const t = useT();
  const id = useId();
  return (
    <div className="cmp-poll is-locked" role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-why`}>
      <div className="cmp-poll-head">
        <span className="cmp-poll-title" id={`${id}-label`}>
          {t('poll.label')}
        </span>
      </div>
      <ol className="cmp-poll-choices">
        {choices.map((choice, i) => (
          <li key={i} className="cmp-poll-choice is-locked" dir="auto">
            {choice}
          </li>
        ))}
      </ol>
      <p className="cmp-hint cmp-poll-why" id={`${id}-why`}>
        {t('composer.poll.locked')}
      </p>
    </div>
  );
}
