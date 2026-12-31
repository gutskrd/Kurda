import { useEffect, useState } from 'react';

/**
 * A round's clock: the milliseconds left of what the server last said remained, worked out from the wall clock on each
 * tick rather than counted down, so a tab the browser slowed in the background shows the true time on its return.
 * `sync` is the server's latest state; each new one sets the deadline again. Null or zero is a clock that has stopped.
 */
export function useCountdown(remainingMs: number | null | undefined, sync: unknown): number {
  const [base, setBase] = useState(() => ({ sync, remainingMs, at: Date.now() }));
  const [now, setNow] = useState(base.at);
  // A new reading from the server sets the deadline in this render, so the clock never shows a stale figure first.
  let current = base;
  if (base.sync !== sync || base.remainingMs !== remainingMs) {
    current = { sync, remainingMs, at: Date.now() };
    setBase(current);
  }
  const deadline = current.at + Math.max(0, remainingMs ?? 0);
  const running = (remainingMs ?? 0) > 0;
  useEffect(() => {
    if (!running) return;
    const tick = (): void => setNow(Date.now());
    const timer = setInterval(() => {
      tick();
      if (Date.now() >= deadline) clearInterval(timer);
    }, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline, running]);
  return Math.max(0, deadline - Math.max(now, current.at));
}

/** A clock's reading as m:ss, for a pill; under a minute it is still m:ss, so the figure never changes shape. */
export function clockText(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
