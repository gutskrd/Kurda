/**
 * A voice that was playing as its screen was left goes on where the reader went: in the post they opened to read, and
 * again on Home on their way back. Only the same voice, only straight away, and never for somebody who had stopped it.
 */

/** The next screen has this long to come up with the voice on it. */
const TAKEN_UP_MS = 4000;

let left: { url: string; at: number; since: number } | null = null;
const waiting = new Set<() => void>();

/** Its screen was left with `url` playing at second `at`. */
export function leaveVoice(url: string, at: number): void {
  left = { url, at, since: Date.now() };
  for (const take of [...waiting]) take();
}

/** The second to go on from, once, if `url` was just left playing. */
export function takeVoice(url: string): number | null {
  if (!left || left.url !== url || Date.now() - left.since > TAKEN_UP_MS) return null;
  const { at } = left;
  left = null;
  return at;
}

/** The screen arrived at can be up before the other says it was left. */
export function onVoiceLeft(take: () => void): () => void {
  waiting.add(take);
  return () => void waiting.delete(take);
}

let ended: string | null = null;

/** The voice last heard to its end: coming back to its post does not start it again, turning back to its page does. */
export const heardOut = (): string | null => ended;
export function setHeardOut(url: string | null): void {
  ended = url;
}
