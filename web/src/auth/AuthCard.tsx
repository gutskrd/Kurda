import { useRef } from 'react';
import type { CompanionStatus, CompanionWord } from '@kurda/shared';
import { Companion } from '../characters/Companion';

/**
 * The account pages' card, a sheet Hevalo looks into over its top edge as at a window, his forelegs out of sight,
 * reacting to what is typed (characters/Companion). `compact` draws him smaller for pages with more under the form, such
 * as confirming an address.
 */
export function AuthCard({
  status = 'idle',
  word,
  compact = false,
  children,
}: {
  status?: CompanionStatus;
  word?: CompanionWord;
  compact?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const card = useRef<HTMLDivElement>(null);
  return (
    <div className={`auth-stage${compact ? ' is-compact' : ''}`}>
      <Companion status={status} word={word} watch={card} low className="auth-companion" />
      <div ref={card} className="auth-card">
        {children}
      </div>
    </div>
  );
}
