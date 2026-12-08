import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { WhyBubble } from './Button';
import { CheckIcon } from './icons';

/** How long a press must last to confirm. */
export const HOLD_MS = 800;

/** How quickly an unfinished hold drains back once let go, from full. */
const DRAIN_MS = 320;

/** A hold let go before this much of the fill is read as a tap, and answered with how to use the button. */
const TAP_SHARE = 0.3;

/**
 * A button for a spend or an ending that should not happen by a slip: it fills from the reading side while held and
 * acts once full; let go early and it drains back. Space or Enter held fill it the same way. A screen reader’s own
 * activation, which cannot hold, acts at once, since choosing the button there is already deliberate.
 */
export function HoldButton({
  children,
  onConfirm,
  tone = 'primary',
  busy = false,
  done = false,
  disabled = false,
  block,
  className,
  holdMs = HOLD_MS,
}: {
  /** The words on it, which say what holding it does (“Send 120 Zêr”). */
  children: React.ReactNode;
  onConfirm: () => void;
  /** `danger` for an ending, such as deleting the account. */
  tone?: 'primary' | 'danger';
  /** The work it started is under way: a spinner in place of the words. */
  busy?: boolean;
  /** The work is done: the check stays drawn. */
  done?: boolean;
  disabled?: boolean;
  block?: boolean;
  className?: string;
  holdMs?: number;
}): React.JSX.Element {
  const t = useT();
  const hintId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const confirmed = useRef(onConfirm);
  confirmed.current = onConfirm;
  const [tip, setTip] = useState(0);
  const frame = useRef<number | null>(null);
  const progress = useRef(0);
  const [holding, setHolding] = useState(false);
  const [full, setFull] = useState(false);
  const off = disabled || busy || done;

  const paint = (p: number): void => {
    progress.current = p;
    fill.current?.style.setProperty('--hold', String(p));
  };

  const stop = (): void => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  // A run of frames from the current fill to `to`, so a hold resumed while draining starts where it stands.
  const run = useCallback(
    (to: 0 | 1, ms: number, then?: () => void) => {
      stop();
      const from = progress.current;
      const span = Math.abs(to - from) * ms;
      if (span <= 0) {
        paint(to);
        then?.();
        return;
      }
      let began: number | null = null;
      const tick = (now: number): void => {
        began ??= now;
        const k = Math.min(1, (now - began) / span);
        paint(from + (to - from) * k);
        if (k < 1) frame.current = requestAnimationFrame(tick);
        else {
          frame.current = null;
          then?.();
        }
      };
      frame.current = requestAnimationFrame(tick);
    },
    [],
  );

  useEffect(() => stop, []);

  // Back to empty when the work it started ends without leaving it done.
  useEffect(() => {
    if (!busy && !done && full) {
      setFull(false);
      paint(0);
    }
  }, [busy, done, full]);

  const confirm = (): void => {
    setHolding(false);
    setFull(true);
    paint(1);
    confirmed.current();
  };

  const begin = (): void => {
    if (off || full) return;
    setHolding(true);
    run(1, holdMs, confirm);
  };

  const release = (): void => {
    if (!holding) return;
    setHolding(false);
    if (progress.current >= 1) return;
    if (progress.current < TAP_SHARE) setTip((n) => n + 1);
    run(0, DRAIN_MS);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={[
          'btn',
          'hold-btn',
          tone === 'danger' ? 'btn-danger hold-danger' : 'btn-primary',
          block ? 'btn-block' : '',
          holding ? 'is-holding' : '',
          full ? 'is-full' : '',
          busy ? 'is-busy' : done ? 'is-done' : '',
          className ?? '',
        ]
          .filter(Boolean)
          .join(' ')}
        disabled={disabled}
        aria-disabled={busy || done ? true : undefined}
        aria-busy={busy ? true : undefined}
        aria-describedby={hintId}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          // Kept, so the hold goes on when a finger drifts a little off the button.
          e.currentTarget.setPointerCapture?.(e.pointerId);
          begin();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={(e) => {
          if (e.key !== ' ' && e.key !== 'Enter') return;
          // The press is the hold itself, so the browser must not also click.
          e.preventDefault();
          if (!e.repeat) begin();
        }}
        onKeyUp={(e) => {
          if (e.key !== ' ' && e.key !== 'Enter') return;
          e.preventDefault();
          release();
        }}
        onClick={(e) => {
          // A click with no pointer or key behind it is a screen reader choosing the button: it acts at once.
          if (e.detail === 0 && !holding && !off && !full) confirm();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span ref={fill} className="hold-fill" aria-hidden="true" />
        <span className="btn-face">{children}</span>
        {busy && <span className="btn-spinner" aria-hidden="true" />}
        {done && (
          <span className="btn-check" aria-hidden="true">
            <CheckIcon size={22} weight="bold" />
          </span>
        )}
      </button>
      <span id={hintId} hidden>
        {t('press.holdHint')}
      </span>
      {tip > 0 && <WhyBubble key={tip} anchor={button} text={t('press.holdHint')} onGone={() => setTip(0)} />}
    </>
  );
}
