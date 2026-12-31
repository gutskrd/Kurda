import { useEffect, useRef, useState, type RefObject } from 'react';
import { giftLoopStage, type GiftLoopTurn } from '@kurda/shared';

/**
 * Which living pictures on a page play: of those on screen, only the few most in view (shared GIFT_LOOP_LIMIT), so a
 * chat with many opened gifts in sight moves no more than a few at once.
 */
const stage = giftLoopStage();

/** Whether a gift that `wants` to play gets a turn, standing by how much of it is in view (`score`, 0 to 1). */
export function useGiftLoopTurn(wants: boolean, score: number): boolean {
  const [turn, setTurn] = useState(false);
  const held = useRef<GiftLoopTurn | null>(null);
  const latest = useRef(score);
  latest.current = score;
  useEffect(() => {
    if (!wants) return;
    const t = stage.join(latest.current, setTurn);
    held.current = t;
    return () => {
      t.leave();
      held.current = null;
      setTurn(false);
    };
  }, [wants]);
  useEffect(() => held.current?.update(score), [score]);
  return wants && turn;
}

/**
 * How much of a living picture shows, in quarters, which ranks it against the others in view (none while the page is
 * hidden); and whether it has shown at all, after which its parts are worth fetching.
 */
export function useLoopSight(ref: RefObject<Element | null>): { share: number; seen: boolean } {
  const [share, setShare] = useState(0);
  const [seen, setSeen] = useState(false);
  const [shown, setShown] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== 'function') {
      setShare(1);
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        const next = entry?.isIntersecting ? Math.max(0.01, Math.round(entry.intersectionRatio * 4) / 4) : 0;
        setShare(next);
        if (next > 0) setSeen(true);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  useEffect(() => {
    const onChange = (): void => setShown(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return { share: shown ? share : 0, seen };
}
