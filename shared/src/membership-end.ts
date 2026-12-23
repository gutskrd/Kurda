/**
 * The moment Hevalo+ ends, for an app left open: it reads the account again then, so what membership opens closes at its
 * end, and a plan that renewed meanwhile goes on without a gap. The server decides by its own clock at every request.
 */

/** A moment past the end, so the server's clock has passed it too. */
const MARGIN_MS = 2_000;
/** The longest single wait: a timer takes at most 24.8 days, and a phone asleep is late with a long one. */
const STEP_MS = 3_600_000;

/** Runs `act` once, just after `until`; not at all for an end already past or unknown. Returns the stop. */
export function atMembershipEnd(until: string | null | undefined, act: () => void): () => void {
  const end = until ? Date.parse(until) : NaN;
  if (!Number.isFinite(end) || end <= Date.now()) return () => undefined;
  let timer: ReturnType<typeof setTimeout>;
  const wait = (): void => {
    const left = end + MARGIN_MS - Date.now();
    if (left <= 0) act();
    else timer = setTimeout(wait, Math.min(left, STEP_MS));
  };
  wait();
  return () => clearTimeout(timer);
}
