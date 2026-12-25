/**
 * Friends visiting a garden: a friend looks round it as it stands, leaves one of a few warm words, and may water one
 * thirsty thing, which pours a bucket into it and gives the helper two gems. Only the owner reads who came; nothing is
 * ranked or compared, and a garden nobody visits loses nothing.
 */
import type { GardenGlimpse } from './garden.js';

export const GARDEN_REACTIONS = ['lovely', 'cozy', 'flowers', 'grow'] as const;
export type GardenReactionKey = (typeof GARDEN_REACTIONS)[number];
export const isGardenReaction = (key: unknown): key is GardenReactionKey => typeof key === 'string' && (GARDEN_REACTIONS as readonly string[]).includes(key);

/** What watering a friend's thing pours into it, and what it gives the helper. */
export const VISIT_WATER_DROPS = 1;
export const VISIT_WATER_GEWHER = 2;
/** Waterings a helper gives in a day, and a garden takes, so help stays a kindness and never a chore or a farm. */
export const VISIT_HELPS_GIVEN = 5;
export const VISIT_HELPS_TAKEN = 10;

/** A friend's garden as a visitor sees it, with what they did there today. */
export interface FriendGarden {
  /** whose garden it is, for its title and the way back to their profile */
  name: string;
  username: string;
  garden: GardenGlimpse;
  /** the squares of the things that drink now, which the visitor may water */
  thirsty: Array<{ u: number; v: number }>;
  /** the warm word the visitor left today, or null */
  reaction: GardenReactionKey | null;
  /** whether the visitor watered this garden today */
  watered: boolean;
  /** waterings the visitor may still give today, anywhere */
  helpsLeft: number;
}

/** A visit's answer: the friend's garden, and the gems the visitor was just given for watering, 0 otherwise. */
export interface FriendGardenAnswer extends FriendGarden {
  gewher: number;
}

/** A visit the owner has not read yet: who came, what they said and whether they watered. */
export interface GardenVisitNote {
  /** the friend's account, so the owner can visit back */
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  reaction: GardenReactionKey | null;
  watered: boolean;
  at: string;
}
