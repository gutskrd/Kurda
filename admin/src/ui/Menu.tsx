/**
 * A "More" menu for a row's actions beyond its main one. A real menu for the keyboard: arrows move, Escape closes and
 * returns to the button, a click outside closes. On a phone it is an action sheet at the bottom, under the thumb, with
 * a Cancel below it.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useMediaQuery } from './hooks';
import { Icon } from './icons';
import { Layer } from './modal';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

export function ActionMenu({
  items,
  label = 'More actions',
  buttonText,
}: {
  items: ReadonlyArray<MenuItem>;
  /** The button's accessible name: "More actions for heval". */
  label?: string;
  /** Visible text on the button; an icon alone when left out. */
  buttonText?: string;
}): React.JSX.Element | null {
  const [open, setOpen] = useState(false);
  const sheet = useMediaQuery('(max-width: 760px)', false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const sheetBox = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (e: PointerEvent): void => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !sheetBox.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (items.length === 0) return null;

  const close = (refocus = true): void => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  const onKey = (e: React.KeyboardEvent): void => {
    const all = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      all[(at + 1) % all.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      all[(at - 1 + all.length) % all.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      all[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      all[all.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  const list = (
    <div ref={menu} id={id} className="menu" role="menu" aria-label={label} onKeyDown={onKey}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          className={`menu-item${item.tone === 'danger' ? ' is-danger' : ''}`}
          disabled={item.disabled}
          onClick={() => {
            close();
            item.onSelect();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="menu-wrap">
      <button
        ref={button}
        type="button"
        className={buttonText ? 'menu-button' : 'icon-button menu-button'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={buttonText ? undefined : label}
        title={buttonText ? undefined : label}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {buttonText}
        <Icon name={buttonText ? 'chevronDown' : 'more'} />
      </button>
      {open && !sheet && list}
      {open && sheet && (
        <Layer>
          <div className="layer-scrim" aria-hidden="true" />
          <div ref={sheetBox} className="menu-sheet">
            <p className="menu-sheet-title" aria-hidden="true">
              {label}
            </p>
            {list}
            <button type="button" className="menu-cancel" onClick={() => close()}>
              Cancel
            </button>
          </div>
        </Layer>
      )}
    </div>
  );
}
