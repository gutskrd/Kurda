import { useEffect, useRef } from 'react';
import { SheetGrip } from '../components/Sheet';
import { lockPageScroll } from '../lib/scrollLock';
import { useSheetDrag } from '../lib/sheetDrag';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The composer's window: a centred panel on a wide screen, a sheet risen from the bottom on a phone. Not the shared
 * Modal, since every way out must go through `onRequestClose` to ask about unsaved words, and Post sits at the foot
 * just above the phone keyboard. Pulled down on a phone it closes too, or springs back when closing is not simple. Focus
 * moves to `initialFocus` on open, wraps inside, and returns on close; the page behind does not scroll.
 */
export function ComposerDialog({
  labelledBy,
  onRequestClose,
  asks,
  initialFocus,
  children,
}: {
  labelledBy: string;
  /** Escape or a backdrop click; the composer decides whether to ask. */
  onRequestClose: () => void;
  /** Whether a request to close would be answered with something else: a question about unsaved words, or a step back. */
  asks: boolean;
  initialFocus?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}): React.JSX.Element {
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onRequestClose);
  closeRef.current = onRequestClose;

  useEffect(() => {
    const restore = document.activeElement as HTMLElement | null;
    const unlock = lockPageScroll();
    (initialFocus?.current ?? panelRef.current)?.focus({ preventScroll: true });
    return () => {
      unlock();
      restore?.focus?.({ preventScroll: true });
    };
    // Once per opening, since the composer mounts fresh each time and `initialFocus` is a ref read on open.
  }, [initialFocus]);

  useKeyboardRoom(overlayRef);
  useSheetDrag(panelRef, true, onRequestClose, { slides: !asks });

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      closeRef.current();
      return;
    }
    if (e.key !== 'Tab' || !panelRef.current) return;
    const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      ref={overlayRef}
      className="cmp-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef.current();
      }}
    >
      <div
        className="cmp-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        ref={panelRef}
        onKeyDown={onKeyDown}
      >
        <SheetGrip />
        {children}
      </div>
    </div>
  );
}

/**
 * Keeps the overlay to the part of the screen the keyboard leaves, so the foot with Post sits just above the keys. A
 * phone's browser scrolls and shrinks only the visual viewport for its keyboard, which `visualViewport` reports.
 */
function useKeyboardRoom(ref: React.RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const view = typeof window !== 'undefined' ? window.visualViewport : null;
    const el = ref.current;
    if (!view || !el) return;
    const fit = (): void => {
      el.style.setProperty('--vv-top', `${Math.max(0, view.offsetTop)}px`);
      el.style.setProperty('--vv-h', `${view.height}px`);
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, [ref]);
}
