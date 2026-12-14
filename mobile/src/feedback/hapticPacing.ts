import type { HapticEvent as SharedHapticEvent } from '@kurda/shared';

/** The phone's view of the shared haptic pacing rules (@kurda/shared haptics.ts), so phone and web buzz alike. */
export { HAPTIC_EVENTS, PACING, createPacer, type Pacer, type PacingRules } from '@kurda/shared';

/** The shared moments, and the phone's own `press`: a soft thud for a press that means nothing more. */
export type HapticEvent = SharedHapticEvent | 'press';

/** A press is felt at most once in this long, and not this soon after any other buzz, so a run of taps never hums. */
export const PRESS_GAP_MS = 60;
