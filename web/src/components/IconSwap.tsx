import type { ReactNode } from 'react';

/**
 * Two icons in one place that trade with a quick blur, so a change of state (shared, playing, open) reads as one icon
 * turning into the other rather than a hard cut. Both stay drawn so the button never changes size; the hidden one is
 * faded out, and ui.css holds the motion.
 */
export function IconSwap({ swapped, from, to }: { swapped: boolean; from: ReactNode; to: ReactNode }): React.JSX.Element {
  return (
    <span className="icon-swap" data-swapped={swapped ? '' : undefined} aria-hidden>
      <span className="icon-swap-face">{from}</span>
      <span className="icon-swap-face">{to}</span>
    </span>
  );
}
