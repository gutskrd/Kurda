/**
 * "Kurdish and you": how somebody lives with the language, in four answers that stand beside each other and never in an
 * order. Many Kurds understand every word and answer in another language, and many speak it and were never taught to read
 * it; both are at home here as much as anyone. Asked as the road is built, where it says which road level it means, and
 * chosen again for the profile, where only friends see it, in the person's own words ("Speak Kurdish to me").
 */
import type { RoadLevel } from './road-plan.js';

export const KURDISH_SIGNS = ['speak', 'hear', 'voice', 'start'] as const;
/** Speaks and reads; understands; speaks and does not read; is starting. */
export type KurdishSign = (typeof KURDISH_SIGNS)[number];

export function isKurdishSign(v: unknown): v is KurdishSign {
  return typeof v === 'string' && (KURDISH_SIGNS as readonly string[]).includes(v);
}

/** Where the road starts for each: whoever knows Kurdish by ear starts with the letters, and a reader may take the test. */
export const SIGN_LEVEL: Readonly<Record<KurdishSign, RoadLevel>> = { speak: 'talk', hear: 'some', voice: 'some', start: 'new' };

/** The answer a road already built stands for; `some` was asked as understanding. */
export const LEVEL_SIGN: Readonly<Record<RoadLevel, KurdishSign>> = { talk: 'speak', some: 'hear', new: 'start' };

/** Whether a friend can write to them in Kurdish and be understood. */
export const writeKurdishTo = (sign: KurdishSign | null | undefined): boolean => sign === 'speak' || sign === 'hear' || sign === 'voice';
