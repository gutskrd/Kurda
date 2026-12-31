import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { CheckIcon } from './icons';

type Variant = 'primary' | 'secondary' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

/** How long a button shows its check after the work is done, before its words come back. */
export const DONE_MS = 1200;

/** How long the reason a button cannot be pressed stays beside it. */
const WHY_MS = 2600;

function cls(variant: Variant, size: Size, block?: boolean, extra?: string): string {
  return [
    'btn',
    `btn-${variant}`,
    size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '',
    block ? 'btn-block' : '',
    extra ?? '',
  ]
    .filter(Boolean)
    .join(' ');
}

interface BaseProps {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  className?: string;
  children: React.ReactNode;
}

interface StateProps {
  /** Working on it: a spinner takes the words’ place, the button keeps its width, and presses wait. */
  busy?: boolean;
  /** It worked: a check is drawn where the words were for a moment (useDoneFlash), then the words come back. */
  done?: boolean;
  /**
   * Why it cannot be pressed yet. With `disabled`, the button stays in reach and a press shows this in a small bubble
   * beside it instead of doing nothing; screen readers hear it as the button’s description.
   */
  whyDisabled?: string | null;
  /** A press reached the button while it cannot be pressed: point at what is missing (useNudge). */
  onWhy?: () => void;
}

/**
 * The app’s button. Besides its three weights it can say what it is doing: busy, then done with a check, so an action
 * that takes a moment answers in the button that started it; and, while it cannot be pressed, why not.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  block,
  className,
  children,
  busy,
  done,
  whyDisabled,
  onWhy,
  disabled,
  onClick,
  'aria-describedby': describedBy,
  ...rest
}: BaseProps & StateProps & React.ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);
  const whyId = useId();
  const [whyShown, setWhyShown] = useState(0);
  // Only a button that can say what it is doing wraps its words, so every other button keeps its plain shape.
  const stateful = busy !== undefined || done !== undefined;
  const waiting = Boolean(busy || done);
  // While it works or shows its check it keeps its look, whatever comes after; the reason waits until then.
  const explains = Boolean(disabled && whyDisabled) && !waiting;
  const state = busy ? ' is-busy' : done ? ' is-done' : '';

  useEffect(() => {
    if (!explains) setWhyShown(0);
  }, [explains]);

  return (
    <>
      <button
        ref={ref}
        className={cls(variant, size, block, `${className ?? ''}${state}${explains ? ' is-why' : ''}`.trim())}
        // A reason keeps the button in reach, so it is marked rather than switched off.
        disabled={disabled && !explains && !waiting ? true : undefined}
        aria-disabled={explains || waiting ? true : undefined}
        aria-busy={busy ? true : undefined}
        aria-describedby={explains ? whyId : describedBy}
        onClick={(e) => {
          if (waiting) {
            // Also stops a form being sent twice, as a press on a submit button would.
            e.preventDefault();
            return;
          }
          if (explains) {
            e.preventDefault();
            setWhyShown((n) => n + 1);
            onWhy?.();
            return;
          }
          onClick?.(e);
        }}
        {...rest}
      >
        {stateful ? (
          <>
            <span className="btn-face">{children}</span>
            {busy && <span className="btn-spinner" aria-hidden="true" />}
            {done && (
              <span className="btn-check" aria-hidden="true">
                <CheckIcon size={22} weight="bold" />
              </span>
            )}
          </>
        ) : (
          children
        )}
      </button>
      {explains && (
        <span id={whyId} hidden>
          {whyDisabled}
        </span>
      )}
      {explains && whyShown > 0 && <WhyBubble key={whyShown} anchor={ref} text={whyDisabled!} onGone={() => setWhyShown(0)} />}
    </>
  );
}

/**
 * A word about a button in a small bubble pointing at it, such as why it cannot be pressed yet: above it where there is
 * room, else below. It sits over the page rather than in it, so nothing moves, and leaves by itself or on the next press elsewhere.
 */
export function WhyBubble({ anchor, text, onGone }: { anchor: React.RefObject<HTMLElement | null>; text: string; onGone: () => void }): React.JSX.Element | null {
  const bubble = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number; below: boolean } | null>(null);

  useLayoutEffect(() => {
    const button = anchor.current?.getBoundingClientRect();
    const own = bubble.current?.getBoundingClientRect();
    if (!button || !own) return;
    const margin = 8;
    const below = button.top - own.height - margin < margin;
    const left = Math.min(Math.max(button.left + button.width / 2 - own.width / 2, margin), window.innerWidth - own.width - margin);
    setPlace({ left, top: below ? button.bottom + margin : button.top - own.height - margin, below });
  }, [anchor]);

  useEffect(() => {
    const timer = window.setTimeout(onGone, WHY_MS);
    const away = (e: PointerEvent): void => {
      if (!anchor.current?.contains(e.target as Node)) onGone();
    };
    document.addEventListener('pointerdown', away);
    window.addEventListener('scroll', onGone, { passive: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', onGone, { capture: true });
    };
  }, [anchor, onGone]);

  return createPortal(
    <span
      ref={bubble}
      className={`btn-why${place?.below ? ' is-below' : ''}`}
      role="status"
      style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }}
    >
      {text}
    </span>,
    document.body,
  );
}

/** A moment of done: `flash()` sets it for `ms`, as a button’s check after its work succeeds. */
export function useDoneFlash(ms: number = DONE_MS): [boolean, () => void] {
  const [done, setDone] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  const flash = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setDone(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setDone(false);
    }, ms);
  }, [ms]);
  return [done, flash];
}

/**
 * A gentle pulse on what a disabled button is waiting for: `nudge()` restarts it, and `nudged` is the class to put on
 * that field (styles/ui.css), keyed by `turn` so a second press pulses it again.
 */
export function useNudge(): { nudged: string; turn: number; nudge: () => void } {
  const [turn, setTurn] = useState(0);
  const nudge = useCallback(() => setTurn((n) => n + 1), []);
  return { nudged: turn > 0 ? (turn % 2 ? 'is-nudged' : 'is-nudged-again') : '', turn, nudge };
}

export function LinkButton({
  to,
  state,
  variant = 'primary',
  size = 'md',
  block,
  className,
  children,
}: BaseProps & {
  to: string;
  /** Passed to the page it opens, as a Link's `state`. */
  state?: unknown;
}): React.JSX.Element {
  return (
    <Link to={to} state={state} className={cls(variant, size, block, className)}>
      {children}
    </Link>
  );
}
