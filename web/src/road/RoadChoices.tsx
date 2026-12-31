import { useId } from 'react';
import { CheckIcon } from '../components/icons';

export interface RoadOption<T> {
  value: T;
  label: string;
  note?: string;
  /** the note's language, for a note written in Kurdish whatever the interface */
  noteLang?: string;
}

/**
 * One part of the road to choose, as real radios drawn as cards: a label, a line under it, and a check on the one
 * chosen. `chips` lays them out in a row without their lines, for the sheet that changes the road later.
 */
export function RoadChoices<T extends string | number>({
  legend,
  value,
  options,
  onChange,
  chips = false,
}: {
  legend: string;
  value: T | null;
  options: readonly RoadOption<T>[];
  onChange: (next: T) => void;
  chips?: boolean;
}): React.JSX.Element {
  const name = `road${useId()}`;
  return (
    <fieldset className={`road-choices${chips ? ' is-chips' : ''}`}>
      <legend className={chips ? 'road-choices-legend' : 'sr-only'}>{legend}</legend>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <label key={o.value} className={`road-choice${on ? ' is-on' : ''}`}>
            <input type="radio" className="road-choice-input" name={name} value={String(o.value)} checked={on} onChange={() => onChange(o.value)} />
            <span className="road-choice-text">
              <span className="road-choice-label">{o.label}</span>
              {o.note && !chips && (
                <span className="road-choice-note" lang={o.noteLang} dir={o.noteLang ? 'auto' : undefined}>
                  {o.note}
                </span>
              )}
            </span>
            {!chips && <span className="road-choice-mark">{on && <CheckIcon size={18} weight="bold" />}</span>}
          </label>
        );
      })}
    </fieldset>
  );
}
