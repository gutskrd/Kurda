import { useCallback, useEffect, useRef, useState } from 'react';
import { onSnack, type Snack } from '../lib/snack';
import { FootStack } from '../lib/footStack';
import { useSwipeAway } from '../lib/swipeAway';
import { BookmarkIcon, BookmarkOffIcon } from './icons';

/** How long a snack stays: longer when it offers a next step, so there is time to reach Undo. */
export const SNACK_MS = 3000;
export const SNACK_ACTION_MS = 6000;
/** The drop out of sight behind the bar (social.css `snack-out`). */
const LEAVE_MS = 240;

/**
 * The one snack showing (lib/snack.ts), a slim card of glass that springs up from behind a phone's bar of places and
 * drops back behind it, at the top of the column of notices there (lib/footStack.tsx), or sits at the foot of the page
 * where there is no bar. A new snack takes the place of the one
 * showing. It leaves by itself unless the pointer or focus rests on it, a flick down sends it at once, and the
 * always-present live region reads each one out as it comes. Mounted once in the shell.
 */
export function SnackBar(): React.JSX.Element {
  const [snack, setSnack] = useState<{ id: number; snack: Snack } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false);
  const next = useRef(0);

  useEffect(
    () =>
      onSnack((incoming) => {
        next.current += 1;
        setLeaving(false);
        setSnack({ id: next.current, snack: incoming });
      }),
    [],
  );

  const leave = useCallback(() => setLeaving(true), []);
  // Flicked away, it has already left the screen under the finger, so it goes without the drop.
  const gone = useCallback(() => {
    setSnack(null);
    setLeaving(false);
    setHeld(false);
  }, []);
  const swipe = useSwipeAway<HTMLDivElement>(gone, 'down');

  useEffect(() => {
    if (!snack || held || leaving) return;
    const id = window.setTimeout(leave, snack.snack.action ? SNACK_ACTION_MS : SNACK_MS);
    return () => window.clearTimeout(id);
  }, [snack, held, leaving, leave]);

  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => {
      setSnack(null);
      setLeaving(false);
      setHeld(false);
    }, LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [leaving]);

  const shown = snack?.snack;
  return (
    <FootStack>
      <div className="snack-region" role="status" aria-live="polite">
        {shown && (
          <div
            key={snack.id}
            ref={swipe.ref}
            className={`snack${leaving ? ' is-leaving' : ''}`}
            {...swipe.handlers}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            data-testid="snack"
          >
            {shown.icon === 'saved' && <BookmarkIcon size={20} weight="fill" className="snack-icon" />}
            {shown.icon === 'unsaved' && <BookmarkOffIcon size={20} className="snack-icon" />}
            <span className="snack-text">{shown.text}</span>
            {shown.action && (
              <button
                type="button"
                className="snack-action"
                onClick={() => {
                  shown.action?.onPress();
                  leave();
                }}
              >
                {shown.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </FootStack>
  );
}
