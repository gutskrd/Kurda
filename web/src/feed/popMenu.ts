/**
 * A small menu opened from its button, as the post menu opens: kept inside the window, its first item focused, closed
 * by a press outside or by Escape with focus back on the button. Escape is held here, so a dialog the menu sits in
 * (the composer) stays open.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { keepInView } from '../reports/keepInView';

export function usePopMenu(): {
  open: boolean;
  toggle: () => void;
  close: () => void;
  wrapRef: React.RefObject<HTMLSpanElement | null>;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  listRef: React.RefObject<HTMLSpanElement | null>;
  onKeyDown: (e: React.KeyboardEvent) => void;
} {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (open && listRef.current) keepInView(listRef.current);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
    const onDown = (e: PointerEvent): void => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  /** Closes with focus back on the button, since the item pressed is about to go. */
  const close = useCallback(() => {
    buttonRef.current?.focus();
    setOpen(false);
  }, []);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== 'Escape' || !open) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    },
    [open, close],
  );
  return { open, toggle, close, wrapRef, buttonRef, listRef, onKeyDown };
}
