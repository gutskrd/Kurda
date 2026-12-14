/**
 * Newroz in the garden, each March by the learner's own calendar: the village fire beside the garden as its wood is
 * gathered, on the nights it burns and in the days it glows after; the fire bowl kept by everyone who learns during the
 * festival; and Kawa's anvil and the dahol, sold from the first Newroz on. Nothing about it runs out or can be missed for
 * good: the fire comes back every year, and the pieces stay in the shop.
 */
import type { GardenKey } from './garden.js';
import type { GardenPictureName } from './garden-pictures.js';

/** The festival's days in March: the wood is gathered from the 14th, the fire is lit on the 20th and glows until the 27th. */
export const NEWROZ = { month: 3, gathers: 14, lit: 20, glows: 22, ends: 27 } as const;

/** The fire's stage: 0 its wood gathered, 1 ablaze, 2 glowing. */
export type NewrozStage = 0 | 1 | 2;

/** The festival on a day, as the garden tells the apps. */
export interface GardenFestival {
  key: 'newroz';
  year: number;
  stage: NewrozStage;
  /** gardens tended during this year's festival so far, everyone's, counted every few minutes */
  gardens: number;
}

/** The festival on a learner's day (YYYY-MM-DD) and the fire's stage, or null on any other day of the year. */
export function newrozOn(day: string): { year: number; stage: NewrozStage } | null {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  if (month !== NEWROZ.month || date < NEWROZ.gathers || date > NEWROZ.ends) return null;
  return { year, stage: date < NEWROZ.lit ? 0 : date < NEWROZ.glows ? 1 : 2 };
}

/** The first day of a year's festival, from which its gardens are counted. */
export const newrozStart = (year: number): string => `${year}-0${NEWROZ.month}-${NEWROZ.gathers}`;

/** The fire's picture at a stage. */
export const newrozFirePicture = (stage: NewrozStage): GardenPictureName => `newroz-${stage}` as GardenPictureName;

/** The pieces that came with the first Newroz, and the day they went on sale for good. */
export const NEWROZ_PIECES: readonly GardenKey[] = ['anvil', 'dahol'];
export const NEWROZ_PIECES_FROM = '2027-03-14';

/** Whether a kind may be sold on a day: everything, except the Newroz pieces before the first Newroz. An unknown day sells them not. */
export const soldOn = (key: GardenKey, day: string | undefined): boolean => !NEWROZ_PIECES.includes(key) || (day !== undefined && day >= NEWROZ_PIECES_FROM);
