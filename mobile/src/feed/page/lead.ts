import { openingPoll } from '../mixed';
import { sidesOf } from '../postSides';
import type { HomePageItem } from './useHomePages';

/**
 * Home opens on today with the first post already under it, wherever there is room: which of the pages that follow goes
 * there. The first that fits is taken, so polls and answers to others in front do not leave the place empty.
 */

/** How far down a page is looked for: about as many as come at once. */
const AMONG = 8;

/** How high each kind of page has to be, clear of the tab bar, to be read and answered whole. A day has the friends' own over it there, and takes a whole screen. */
const LEAST = { loading: 200, state: 400, rest: 320, learn: 400, post: 300, sides: 400, asked: 560, day: Infinity } as const;

export type LeadPage = HomePageItem | { type: 'state'; key: string; loading: boolean };

function leastOf(page: LeadPage): number {
  if (page.type === 'state') return page.loading ? LEAST.loading : LEAST.state;
  if (page.type !== 'post') return LEAST[page.type];
  if (openingPoll(page.post) || page.post.quoted) return LEAST.asked;
  return sidesOf(page.post) ? LEAST.sides : LEAST.post;
}

/** Where in `pages` the one that goes under today is, for this much `room`; -1 where none fits. */
export const leadOf = (pages: readonly LeadPage[], room: number): number => pages.slice(0, AMONG).findIndex((page) => room >= leastOf(page));

/** Whether a post would most likely stand under today, asked before the posts are known. */
export const leads = (room: number): boolean => room >= LEAST.post;
