/**
 * Toasts: "Saved", "Couldn't save — …", said once and then gone. A polite live region for news and an assertive one
 * for failures, so a screen reader is interrupted only when something did not happen; a failure stays twice as long.
 * A toast may carry one action, such as Undo, and then stays long enough to reach it. On a phone they rise above the
 * tab bar or a page's own bottom bar (--chrome-bottom).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';
import { Layer } from './modal';

export type ToastTone = 'success' | 'error' | 'info';

/** One thing to do about the news: "Undo", "Open". */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
  action?: ToastAction;
}

interface ToastApi {
  show: (message: string, tone?: ToastTone, action?: ToastAction) => void;
  success: (message: string, action?: ToastAction) => void;
  error: (message: string) => void;
  info: (message: string, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** How long a toast stays: long enough to read twice, a failure longer. */
export const TOAST_MS: Record<ToastTone, number> = { success: 5000, info: 5000, error: 10000 };
/** A toast with an action stays this long, so the action can still be reached after reading. */
export const TOAST_ACTION_MS = 8000;

export function ToastProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    setItems((all) => all.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const show = useCallback(
    (message: string, tone: ToastTone = 'info', action?: ToastAction) => {
      const id = next.current++;
      // At most three on screen: the oldest makes way.
      setItems((all) => [...all.slice(-2), { id, tone, message, action }]);
      timers.current.set(id, window.setTimeout(() => dismiss(id), action ? Math.max(TOAST_ACTION_MS, TOAST_MS[tone]) : TOAST_MS[tone]));
    },
    [dismiss],
  );

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => window.clearTimeout(t));
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (m, action) => show(m, 'success', action),
      error: (m) => show(m, 'error'),
      info: (m, action) => show(m, 'info', action),
    }),
    [show],
  );

  const render = (tone: 'polite' | 'assertive'): React.JSX.Element => (
    <div
      className="toast-region"
      role={tone === 'assertive' ? 'alert' : 'status'}
      aria-live={tone}
      aria-atomic="false"
      data-tone={tone}
    >
      {items
        .filter((t) => (t.tone === 'error') === (tone === 'assertive'))
        .map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <Icon name={t.tone === 'error' ? 'alert' : t.tone === 'success' ? 'check' : 'info'} />
            <span className="toast-text">{t.message}</span>
            {t.action && <ToastActionButton action={t.action} onDone={() => dismiss(t.id)} />}
            <button type="button" className="icon-button ghost" onClick={() => dismiss(t.id)} aria-label="Dismiss" title="Dismiss">
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
    </div>
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Outside the app root, which goes inert while a dialog is open. */}
      <Layer>
        <div className="toasts">
          {render('polite')}
          {render('assertive')}
        </div>
      </Layer>
    </ToastContext.Provider>
  );
}

function ToastActionButton({ action, onDone }: { action: ToastAction; onDone: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      className="toast-action"
      onClick={() => {
        onDone();
        action.onClick();
      }}
    >
      {action.label}
    </button>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
