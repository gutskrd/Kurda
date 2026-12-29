/** One voice is heard at a time in the whole app: whoever begins to play, or to record, stops the one before. */
let playing: (() => void) | null = null;

/** `stop` is the voice heard from now on; the one before it is stopped. */
export function takeTurn(stop: () => void): void {
  if (playing !== stop) playing?.();
  playing = stop;
}

/** The voice that plays, if any, stops: somebody is about to speak. */
export function hushVoices(): void {
  playing?.();
  playing = null;
}

/** `stop` is gone with its screen. */
export function leaveTurn(stop: () => void): void {
  if (playing === stop) playing = null;
}
