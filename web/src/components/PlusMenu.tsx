import { useEffect, useId, useRef, useState } from 'react';
import { PlusIcon } from './icons';

/** One way on from the "+": its words, its picture, and what it does. */
export interface PlusMenuItem {
  key: string;
  label: string;
  /** The picture in its disc. */
  art: React.ReactNode;
  run: () => void;
}

/**
 * A "+" that opens into its ways: it turns into a ✕ and each way comes out of it in a column, its name on a pill beside
 * its disc, one after another. Arrow keys move between the ways; Escape, the ✕ or a press outside close it and focus
 * goes back to the "+". `children` are the words beside the "+" on a wide screen.
 */
export function PlusMenu({
  label,
  items,
  className,
  children,
  onWarm,
}: {
  /** What the ways are for ("Post something"), for the button and its list. */
  label: string;
  items: readonly PlusMenuItem[];
  className?: string;
  children?: React.ReactNode;
  /** Called on hover or focus, so what a way opens can start loading early. */
  onWarm?: () => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
      const ways = [...(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      if (ways.length === 0) return;
      e.preventDefault();
      const at = ways.indexOf(document.activeElement as HTMLElement);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? ways.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + ways.length) % ways.length;
      ways[next]?.focus();
    };
    const onDown = (e: PointerEvent): void => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <span className={`plus-menu${open ? ' is-open' : ''}`} ref={wrap}>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((o) => !o)}
        onPointerEnter={onWarm}
        onFocus={onWarm}
      >
        <span className="plus-menu-turn" aria-hidden="true">
          <PlusIcon size={18} weight="bold" />
        </span>
        {children}
      </button>
      {open && (
        <div className="plus-menu-ways" role="menu" id={listId} aria-label={label} ref={list}>
          {items.map((item, i) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              className="plus-menu-way"
              style={{ '--i': i } as React.CSSProperties}
              onClick={() => {
                setOpen(false);
                button.current?.focus();
                item.run();
              }}
            >
              <span className="plus-menu-name">{item.label}</span>
              <span className="plus-menu-disc" aria-hidden="true">
                {item.art}
              </span>
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
