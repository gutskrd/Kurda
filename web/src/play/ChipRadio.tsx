import { useId } from 'react';
import '../styles/stories.css';

export interface ChipOption<T extends string | number> {
  value: T;
  label: string;
  /** A second, quieter line ("~2 min"). */
  hint?: string;
  /** The label's language when it is not the page's (a Kurdish word among choices in the reader's language). */
  lang?: string;
}

/** Up to this many choices read as one segmented switch; more are a grid of equal chips. */
const SEGMENTS = 4;
/** About how many letters a phone-wide switch holds across its segments: a longer word would not fit its share. */
const SEGMENT_ROOM = 30;

/** A switch when the words fit their equal shares, else the choices stack one under another, all the same width. */
function layoutOf(options: ReadonlyArray<{ label: string }>): 'is-segmented' | 'is-stacked' | null {
  if (options.length < 2 || options.length > SEGMENTS) return null;
  const longest = Math.max(...options.map((o) => Math.max(...o.label.split(/\s+/).map((w) => w.length))));
  return longest * options.length <= SEGMENT_ROOM ? 'is-segmented' : 'is-stacked';
}

/**
 * A choice of presets as native radios in a fieldset, drawn as equal chips at least 44px tall: the group is named, and the
 * arrow keys move the choice (mirrored right to left).
 */
export function ChipRadio<T extends string | number>({
  label,
  value,
  options,
  onChange,
  name,
  className,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<ChipOption<T>>;
  onChange: (next: T) => void;
  /** Defaults to a unique one; give one when two groups must not share. */
  name?: string;
  className?: string;
}): React.JSX.Element {
  const auto = useId();
  const groupName = name ?? auto;
  const layout = layoutOf(options);
  return (
    <fieldset className={`chip-radio${layout ? ` ${layout}` : ''}${className ? ` ${className}` : ''}`} role="radiogroup">
      <legend className="chip-radio-legend">{label}</legend>
      <div className="chip-radio-options">
        {options.map((o) => (
          <label key={String(o.value)} className={`chip-radio-option${o.value === value ? ' is-on' : ''}`}>
            <input
              type="radio"
              name={groupName}
              value={String(o.value)}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            <span className="chip-radio-label" lang={o.lang}>
              {o.label}
            </span>
            {o.hint && <span className="chip-radio-hint">{o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
