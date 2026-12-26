/** On and off: the switch itself, and a card for a thing that is switched, which unfolds what belongs to it. */
import { useId, useState, type ReactNode } from 'react';
import { Icon } from './icons';

/** A switch, named by `label`. What it asks first (a confirm, a second check) is the caller's, so it moves only once `on` does. */
export function Switch({ on, label, onToggle, busy = false, disabled = false }: { on: boolean; label: string; onToggle: () => void; busy?: boolean; disabled?: boolean }): React.JSX.Element {
  return (
    <button type="button" role="switch" className={`switch${busy ? ' is-busy' : ''}`} aria-checked={on} aria-label={label} aria-busy={busy || undefined} disabled={busy || disabled} onClick={onToggle}>
      <span className="switch-knob" />
    </button>
  );
}

/**
 * One thing that can be switched: a quiet row while it is off, a card with its settings unfolded while it is on. A tap on
 * its name folds and unfolds it either way, so what is off can be read and changed too.
 */
export function SwitchCard({
  title,
  sub,
  on,
  label,
  onToggle,
  busy,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  on: boolean;
  /** The switch's name for a screen reader. */
  label: string;
  onToggle: () => void;
  busy?: boolean;
  children: ReactNode;
}): React.JSX.Element {
  const id = useId();
  const [open, setOpen] = useState(on);
  const [was, setWas] = useState(on);
  if (was !== on) {
    setWas(on);
    setOpen(on);
  }
  return (
    <li className={`switch-card${on ? ' is-on' : ''}`}>
      <div className="switch-card-head">
        <button type="button" className="switch-card-name" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span className="row-text">
            <span className="row-title">
              {title} <Icon name="chevronDown" size={16} />
            </span>
            {sub && <span className="row-sub">{sub}</span>}
          </span>
        </button>
        <Switch on={on} label={label} onToggle={onToggle} busy={busy} />
      </div>
      <div id={id} className={`fold${open ? ' is-open' : ''}`} inert={!open}>
        <div>
          <div className="switch-card-body">{children}</div>
        </div>
      </div>
    </li>
  );
}
