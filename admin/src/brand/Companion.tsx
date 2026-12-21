import { useEffect, useId, useRef } from 'react';
import type { CompanionStatus } from '@kurda/shared';
import { CompanionPlayer } from '@kurda/shared/src/characters/companion-player';
import '@kurda/shared/src/characters/companion.css';

/** How long Hevalo is pleased before the next step opens, unless motion is turned down. */
export const HAPPY_MS = 650;

/**
 * Hevalo behind the sign-in card (@kurda/shared characters/companion): the website's reactions at a smaller size and
 * without words. Only his head and neck come up over the card, so nothing of him lies on the form; he watches the boxes
 * in `watch`, closes his eyes for a password and takes the form's `status`. His eyes never follow the pointer or a
 * finger: the console stays calm. Decorative, as the form says in words whatever he shows.
 */
export function Companion({
  status,
  watch,
  className,
}: {
  status: CompanionStatus;
  watch: React.RefObject<HTMLElement | null>;
  className?: string;
}): React.JSX.Element {
  const host = useRef<HTMLSpanElement>(null);
  const player = useRef<CompanionPlayer | null>(null);
  const prefix = `cp${useId().replace(/[^\w-]/g, '')}`;

  useEffect(() => {
    if (!host.current) return undefined;
    const p = new CompanionPlayer(host.current, { tone: 'calm', prefix, low: true, followPointer: false });
    p.watch(watch.current);
    player.current = p;
    return () => {
      p.destroy();
      player.current = null;
    };
  }, [prefix, watch]);

  useEffect(() => {
    player.current?.status(status);
  }, [status]);

  return <span ref={host} className={className ? `companion ${className}` : 'companion'} aria-hidden="true" />;
}
