/** How many of the chosen gift each recipient is given, in the gift sheet's footer. */
import { useId, useRef, useState } from 'react';
import { numberText, typedGiftQuantity } from '@kurda/shared';
import { MinusIcon, PlusIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';

/**
 * Minus, a number field and plus in one pill, from one to `most`. The field takes digits alone, selects what it holds
 * on focus so a new number replaces it, and turns anything over the most into the most, saying so; empty or nought is
 * no number yet, which holds the send, and becomes one when the field is left. Each end stays focusable at a limit, so
 * a keyboard is not thrown out of the pill, and a step is said.
 */
export function QuantityField({
  value,
  most,
  disabled,
  onChange,
  onSettled,
}: {
  /** null while what is typed is empty or nought */
  value: number | null;
  most: number;
  disabled: boolean;
  onChange: (next: number | null) => void;
  /** an empty or nought field was left and became one */
  onSettled: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const hint = useId();
  const fmt = (n: number): string => numberText(n, locale, { useGrouping: false });
  // What the field holds while it is typed in, shown only while it still says the count.
  const [draft, setDraft] = useState<string | null>(null);
  const [capped, setCapped] = useState(false);
  const [said, setSaid] = useState('');
  // A click into the field would put the caret down over the selection made on focus.
  const keepSelection = useRef(false);
  const fewer = disabled || value === null || value <= 1;
  const more = disabled || (value !== null && value >= most);
  const step = (next: number): void => {
    setDraft(null);
    setCapped(false);
    setSaid(fmt(next));
    onChange(next);
  };
  const type = (text: string): void => {
    const typed = typedGiftQuantity(text, most);
    setDraft(typed.capped ? null : typed.digits);
    setCapped(typed.capped);
    onChange(typed.value);
  };
  return (
    <div className="gift-qty-field">
      <div className="gift-qty" role="group" aria-label={t('gift.quantity.label')}>
        <button
          type="button"
          className="gift-qty-step"
          aria-label={t('gift.quantity.fewer')}
          aria-disabled={fewer}
          onClick={() => !fewer && step(value - 1)}
        >
          <MinusIcon size={18} />
        </button>
        <input
          className="gift-qty-count"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={t('gift.quantity.label')}
          aria-describedby={capped ? hint : undefined}
          aria-invalid={value === null}
          readOnly={disabled}
          value={draft !== null && typedGiftQuantity(draft, most).value === value ? draft : value === null ? '' : fmt(value)}
          onFocus={(e) => {
            keepSelection.current = true;
            e.currentTarget.select();
          }}
          onMouseUp={(e) => {
            if (keepSelection.current) e.preventDefault();
            keepSelection.current = false;
          }}
          onChange={(e) => type(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && !more) step((value ?? 0) + 1);
            else if (e.key === 'ArrowDown' && !fewer) step(value - 1);
            else if (e.key === 'Enter') e.currentTarget.blur();
            else return;
            e.preventDefault();
          }}
          onBlur={() => {
            setDraft(null);
            if (value !== null) return;
            onChange(1);
            onSettled();
          }}
        />
        <button
          type="button"
          className="gift-qty-step"
          aria-label={t('gift.quantity.more')}
          aria-disabled={more}
          onClick={() => !more && step((value ?? 0) + 1)}
        >
          <PlusIcon size={18} />
        </button>
        <span className="sr-only" aria-live="polite">
          {said}
        </span>
      </div>
      {capped && (
        <p className="gift-qty-hint" id={hint} role="status">
          {t('gift.quantity.most', { count: fmt(most) })}
        </p>
      )}
    </div>
  );
}
