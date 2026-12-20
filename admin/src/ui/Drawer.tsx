/**
 * A panel over the page: a detail or form from the end side on a computer, and on a phone a sheet rising from the
 * bottom, with a handle to pull it back down. `bottom` is a sheet at every phone and tablet width (the console's own
 * More and account sheets). Same keyboard and focus rules as a dialog (modal.tsx).
 */
import { useId, useRef, type ReactNode } from 'react';
import { Layer, useModal } from './modal';
import { Icon } from './icons';

/** How far a sheet is pulled down before letting go closes it, or how fast a shorter flick must be (px per ms). */
const CLOSE_PULL = 96;
const CLOSE_FLICK = 0.55;

export function Drawer({
  open,
  onClose,
  title,
  side = 'end',
  children,
  footer,
  className,
  id,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Start: from the leading side; end: details and forms (a sheet on a phone); bottom: a sheet on any small screen. */
  side?: 'start' | 'end' | 'bottom';
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** For the button that opens it to name it (aria-controls). */
  id?: string;
}): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModal(ref, open, onClose);
  const pull = usePullToClose(ref, onClose);
  if (!open) return null;
  return (
    <Layer>
      <div className="layer-scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        id={id}
        className={`drawer drawer-${side}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="drawer-head" {...pull}>
          <span className="sheet-handle" aria-hidden="true" />
          <h2 id={titleId} className="drawer-title">
            {title}
          </h2>
          <button type="button" className="icon-button ghost" onClick={onClose} aria-label="Close" title="Close (Esc)">
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </div>
    </Layer>
  );
}

/**
 * Pulling a sheet down by its head follows the finger, and letting go far or fast enough closes it; otherwise it
 * settles back. Only where the sheet shows its handle (a phone), and only for a finger or pen: a mouse uses the ×.
 */
function usePullToClose(
  panel: React.RefObject<HTMLDivElement | null>,
  onClose: () => void,
): Pick<React.HTMLAttributes<HTMLDivElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'> {
  const drag = useRef<{ y: number; at: number; dy: number } | null>(null);

  const settle = (close: boolean): void => {
    const el = panel.current;
    drag.current = null;
    if (!el) return;
    if (close) {
      onClose();
      return;
    }
    el.style.transition = 'transform 0.22s cubic-bezier(0.23, 1, 0.32, 1)';
    el.style.transform = '';
  };

  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return;
      const handle = panel.current?.querySelector<HTMLElement>('.sheet-handle');
      if (!handle || handle.offsetParent === null) return;
      drag.current = { y: e.clientY, at: e.timeStamp, dy: 0 };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      const el = panel.current;
      if (!d || !el) return;
      d.dy = Math.max(0, e.clientY - d.y);
      el.style.transition = 'none';
      el.style.transform = `translateY(${d.dy}px)`;
    },
    onPointerUp: (e) => {
      const d = drag.current;
      if (!d) return;
      const speed = d.dy / Math.max(1, e.timeStamp - d.at);
      settle(d.dy > CLOSE_PULL || (d.dy > 24 && speed > CLOSE_FLICK));
    },
    onPointerCancel: () => settle(false),
  };
}
