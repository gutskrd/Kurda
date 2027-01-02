import { Easing } from 'react-native';
import { keyed, type Round } from './round';

/**
 * A glint drawn as still frames of a band of light on its way across a thing: each is up for a moment in its turn, so the
 * eye sees the band pass and nothing is drawn again. A round for each frame, all equally long: the wait before the first
 * shows, the pass, and the rest after it.
 */
export function glintRounds(frames: number, { waitMs, stepMs, restMs }: { waitMs: number; stepMs: number; restMs: number }): Round[] {
  const ms = waitMs + (frames + 2) * stepMs + restMs;
  return Array.from({ length: frames }, (_, frame) => {
    const from = waitMs + frame * stepMs;
    // Up within a step and down within two, soonest at the start of the one and the end of the other.
    const shown = [[0, 0], [0.5, 0.75], [1, 1], [2, 0.75], [3, 0]] as const;
    return keyed(ms, [{ at: 0, opacity: 0 }, ...shown.map(([steps, opacity]) => ({ at: (from + steps * stepMs) / ms, opacity })), { at: 1, opacity: 0 }]);
  });
}

/** A slanted band of light crossing a thing from one side of it to the other now and then, as strong as `strength` on its way. */
export function shineRound({ waitMs, crossMs, from, to, strength }: { waitMs: number; crossMs: number; from: number; to: number; strength: number }): Round {
  const ms = waitMs + crossMs;
  const at = (share: number): number => (waitMs + share * crossMs) / ms;
  const crossing = Array.from({ length: 17 }, (_, step) => step / 16);
  const eased = Easing.inOut(Easing.quad);
  return keyed(
    ms,
    [
      { at: 0, x: from, opacity: 0 },
      ...crossing.map((share) => ({ at: at(share), x: from + (to - from) * eased(share), opacity: strength * Math.min(1, eased(share) / 0.12, (1 - eased(share)) / 0.12) })),
    ].map((key) => ({ ...key, lean: -20 })),
    { quick: true },
  );
}
