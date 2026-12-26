/** A code of digits: six cells over one real field, so a paste, a password manager and a screen reader meet an ordinary input. */
import { useState, type Ref } from 'react';
import { Icon } from './icons';

/** Typing, being checked, just refused, or accepted. */
export type CodeState = 'idle' | 'checking' | 'wrong' | 'done';

const CELLS = 6;

/**
 * An outline moves along the cells as the digits land. A full code folds into "Checking", then into a green "Verified";
 * a refused one turns red, shakes once and empties for the next try.
 */
export function CodeField({
  id,
  value,
  onChange,
  state,
  describedBy,
  autoFocus,
  inputRef,
}: {
  id: string;
  value: string;
  /** With the digits alone, at most six. */
  onChange: (digits: string) => void;
  state: CodeState;
  describedBy?: string;
  autoFocus?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}): React.JSX.Element {
  // The caller empties a refused code; its digits stay in the red cells for the moment it takes to see which code it was.
  const [last, setLast] = useState('');
  const refused = state === 'wrong' && value === '';
  const shown = refused ? last : value;
  return (
    <div className={`code-field is-${state}`}>
      <input
        id={id}
        ref={inputRef}
        className="code-input"
        value={value}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, CELLS);
          if (next.length === CELLS) setLast(next);
          onChange(next);
        }}
        // The cells are filled in order, so the next digit always goes at the end.
        onSelect={(e) => {
          const end = e.currentTarget.value.length;
          if (e.currentTarget.selectionStart !== end && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) e.currentTarget.setSelectionRange(end, end);
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-invalid={state === 'wrong' ? true : undefined}
        aria-describedby={describedBy}
        autoFocus={autoFocus}
      />
      <div className="code-cells" aria-hidden="true">
        <span className="code-ring" style={{ '--at': Math.min(value.length, CELLS - 1) } as React.CSSProperties} />
        {Array.from({ length: CELLS }, (_, i) => (
          <span key={i} className={`code-cell${i === value.length ? ' is-next' : ''}`} style={{ '--at': i } as React.CSSProperties}>
            {shown[i] && (
              <span key={`${refused}`} className={refused ? 'is-leaving' : undefined}>
                {shown[i]}
              </span>
            )}
          </span>
        ))}
      </div>
      <div className="code-pill" aria-hidden="true">
        {state === 'done' ? (
          <>
            <Icon name="check" />
            Verified
          </>
        ) : (
          <>
            <span className="spinner" />
            Checking
          </>
        )}
      </div>
    </div>
  );
}
