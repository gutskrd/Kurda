import { useRef } from 'react';
import type { CompanionStatus, CompanionWord } from '@kurda/shared';
import { Companion } from '../characters/Companion';

/**
 * The card on the pages an email opens, a sheet Hevalo looks into over its top edge as at a window, his forelegs out of
 * sight, reacting to what is typed (characters/Companion).
 */
export function AuthCard({
  status = 'idle',
  word,
  children,
}: {
  status?: CompanionStatus;
  word?: CompanionWord;
  children: React.ReactNode;
}): React.JSX.Element {
  const card = useRef<HTMLDivElement>(null);
  return (
    <div className="auth-stage">
      <Companion status={status} word={word} watch={card} low className="auth-companion" />
      <div ref={card} className="auth-card">
        {children}
      </div>
    </div>
  );
}
