/** One voice is heard at a time in the whole app: whoever begins to play, or to record, stops the one before. */
let playing: (() => void) | null = null;

/** `stop` is the voice heard from now on; the one before it is stopped. */
export function takeTurn(stop: () => void): void {
  if (playing !== stop) playing?.();
  playing = stop;
}

const hushes = new Set<() => void>();

/** Hears each time somebody is about to speak, for what speaks without taking a turn (characters/reactions.ts). */
export function onHush(listener: () => void): () => void {
  hushes.add(listener);
  return () => hushes.delete(listener);
}

/** The voice that plays, if any, stops: somebody is about to speak. */
export function hushVoices(): void {
  playing?.();
  playing = null;
  for (const l of hushes) l();
}

/** `stop` is gone with its screen. */
export function leaveTurn(stop: () => void): void {
  if (playing === stop) playing = null;
}
