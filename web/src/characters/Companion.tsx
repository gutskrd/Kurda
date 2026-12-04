import { useEffect, useId, useRef } from 'react';
import type { CompanionStatus, CompanionTone, CompanionWord } from '@kurda/shared';
import { CompanionPlayer } from '@kurda/shared/src/characters/companion-player';
import '@kurda/shared/src/characters/companion.css';

/**
 * Hevalo beside a form (@kurda/shared characters/companion): he watches the fields in `watch`, covers his eyes for a
 * password, and reacts to `status` (thinking while sending, puzzled at a mistake, a hop and `word` on success); while
 * `low` only his head and neck show over the card, looking in. Decorative, since the form says everything in words.
 */
export function Companion({
  status,
  word,
  watch,
  tone = 'playful',
  low = false,
  className,
}: {
  status: CompanionStatus;
  word?: CompanionWord;
  watch: React.RefObject<HTMLElement | null>;
  tone?: CompanionTone;
  low?: boolean;
  className?: string;
}): React.JSX.Element {
  const host = useRef<HTMLSpanElement>(null);
  const player = useRef<CompanionPlayer | null>(null);
  const prefix = `cp${useId().replace(/[^\w-]/g, '')}`;
  // As he is when he first comes up; later changes are played as they come.
  const lowAtFirst = useRef(low);

  useEffect(() => {
    if (!host.current) return undefined;
    const p = new CompanionPlayer(host.current, { tone, prefix, low: lowAtFirst.current });
    p.watch(watch.current);
    player.current = p;
    return () => {
      p.destroy();
      player.current = null;
    };
  }, [tone, prefix, watch]);

  useEffect(() => {
    player.current?.status(status, word);
  }, [status, word]);

  useEffect(() => {
    player.current?.keepLow(low);
  }, [low]);

  return <span ref={host} className={className ? `companion ${className}` : 'companion'} aria-hidden="true" />;
}
