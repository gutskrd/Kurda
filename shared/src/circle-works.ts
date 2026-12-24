/**
 * What a circle that learns together builds (together.ts): small things from a Kurdish village, raised piece by piece by
 * the days its people learn, and then standing in the garden of everyone who built it. The circle chooses each one out
 * of two; every learning day of anyone in it lays one piece, and an unfinished work waits for as long as it takes.
 */
import { togetherTarget, type TogetherView } from './together.js';

/** A spring, a stone bridge, a swing, a leaf shelter, a loom, a dovecote, a lamb pen and a little castle. */
export const CIRCLE_WORKS = ['kani', 'pir', 'colan', 'kepir', 'tevn', 'kevokxane', 'koz', 'kela'] as const;
export type CircleWorkKey = (typeof CIRCLE_WORKS)[number];

export const isCircleWork = (key: unknown): key is CircleWorkKey => typeof key === 'string' && (CIRCLE_WORKS as readonly string[]).includes(key);

/** Hours the others have to choose once someone has; then the building starts with what was chosen. */
export const WORK_CHOICE_HOURS = 24;

/** The same number for the same words on every machine (FNV-1a). */
function numberOf(words: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/**
 * The two things a circle chooses between next, given what it has `built`: what it has not built yet comes first, then
 * what fewest of its people `had` built in another circle, in an order of the circle's own; the one it passed over comes
 * round again. Once all are built, any may be built again, for whoever joined since.
 */
export function workOffers(circleId: string, built: readonly string[], had: readonly string[] = []): [CircleWorkKey, CircleWorkKey] {
  const round = Math.floor(built.length / CIRCLE_WORKS.length);
  const times = (list: readonly string[], key: CircleWorkKey): number => list.filter((k) => k === key).length;
  const own = (key: CircleWorkKey): number => numberOf(`${circleId}:${round}:${key}`);
  const order = [...CIRCLE_WORKS].sort((a, b) => times(built, a) - times(built, b) || times(had, a) - times(had, b) || own(a) - own(b));
  return [order[0]!, order[1]!];
}

/** One person's choice between the two, and since when they have been in the circle. */
export interface WorkChoice {
  kind: CircleWorkKey;
  at: Date;
  joinedAt: Date;
}

/**
 * What the circle has settled on, or null while it is still choosing: settled once everyone in it has chosen or the
 * others have had their day to. Most choices win, and in a tie the one who joined last decides, so the newest is heard.
 * `ready` settles at once, as when enough pieces already wait.
 */
export function settledWork(choices: readonly WorkChoice[], people: number, now: Date, ready = false): CircleWorkKey | null {
  if (choices.length === 0) return null;
  const first = Math.min(...choices.map((c) => c.at.getTime()));
  if (!ready && choices.length < people && now.getTime() < first + WORK_CHOICE_HOURS * 3_600_000) return null;
  const count = (kind: CircleWorkKey): number => choices.filter((c) => c.kind === kind).length;
  const most = Math.max(...choices.map((c) => count(c.kind)));
  const tied = choices.filter((c) => count(c.kind) === most);
  return tied.reduce((a, b) => (b.joinedAt > a.joinedAt ? b : a)).kind;
}

/** The pieces a work takes: about a week's learning days of the people who start it. */
export const workPieces = (shares: readonly number[]): number => togetherTarget('days', shares);

/** A circle's work as one of its people sees it. */
export interface TogetherWork {
  /** which of the circle's works this is, from 1 */
  n: number;
  /** the two things to choose between */
  offers: [CircleWorkKey, CircleWorkKey];
  /** who chose what so far, by person */
  choices: Array<{ id: string; kind: CircleWorkKey }>;
  /** what is being built, or null while the circle is still choosing */
  kind: CircleWorkKey | null;
  pieces: number;
  of: number;
  /** finished, and waiting for this learner to take theirs to the garden */
  built: boolean;
  /** the gems that come with it: none for who laid no piece of it, or had the circle's gems of that week already */
  gems: number;
}

/** What taking a finished work home answers: everything anew, what it was, and the gems it brought. */
export type TogetherCollectAnswer = TogetherView & { kind: CircleWorkKey; granted: number };
