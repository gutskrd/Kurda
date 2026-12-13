/**
 * A poll on a post: the post's words ask, two to four short choices answer, and it stays open for a day, three days or a
 * week. Everyone votes once and sees the counts after voting, when it closes, or always when it is their own. The API
 * checks a poll with `checkPoll` and both apps build it with the same rules, so the composer and the server agree.
 */
import { stripControlChars } from './sanitize.js';

// As post-composer's `cleanPostText` and `postTextLength`, here so the composer can build on this module without a cycle.
const cleanPostText = (text: string | null | undefined): string => (text ? stripControlChars(text).trim() : '');
const postTextLength = (text: string | null | undefined): number => cleanPostText(text).length;

export const POLL_MIN_CHOICES = 2;
export const POLL_MAX_CHOICES = 4;
/** A choice is a few words, so the bars stay one line on a phone in either script. */
export const POLL_CHOICE_MAX = 40;
/** How long a poll may stay open, in days. */
export const POLL_DAYS = [1, 3, 7] as const;
export type PollDays = (typeof POLL_DAYS)[number];
export const DEFAULT_POLL_DAYS: PollDays = 1;

/** A poll as a request sends it: the choices in order and how long it stays open. */
export interface PollInput {
  choices: string[];
  /** left out, a day */
  days?: PollDays;
}

/** Why a poll cannot go up; `problem` is the 422 `POLL_INVALID` answer's reason. */
export type PollProblem = 'count' | 'empty' | 'too-long' | 'repeated' | 'days';

export type PollCheck = { ok: true; value: { choices: string[]; days: PollDays } } | { ok: false; problem: PollProblem };

export function isPollDays(value: unknown): value is PollDays {
  return typeof value === 'number' && (POLL_DAYS as readonly number[]).includes(value);
}

/** A choice compared as people read it, so "Erê" and " erê " count as the same answer. */
const sameChoice = (text: string): string => cleanPostText(text).toLocaleLowerCase('ku');

/** A poll as sent, checked and cleaned as it will be kept, or the first reason it cannot be. */
export function checkPoll(raw: unknown): PollCheck {
  if (!raw || typeof raw !== 'object') return { ok: false, problem: 'count' };
  const { choices, days } = raw as { choices?: unknown; days?: unknown };
  if (!Array.isArray(choices) || choices.length < POLL_MIN_CHOICES || choices.length > POLL_MAX_CHOICES) return { ok: false, problem: 'count' };
  if (choices.some((c) => typeof c !== 'string' || !postTextLength(c))) return { ok: false, problem: 'empty' };
  const texts = (choices as string[]).map(cleanPostText);
  if (texts.some((c) => c.length > POLL_CHOICE_MAX)) return { ok: false, problem: 'too-long' };
  if (new Set(texts.map(sameChoice)).size !== texts.length) return { ok: false, problem: 'repeated' };
  if (days !== undefined && !isPollDays(days)) return { ok: false, problem: 'days' };
  return { ok: true, value: { choices: texts, days: (days as PollDays | undefined) ?? DEFAULT_POLL_DAYS } };
}

/** A poll being written: the choices typed so far, blanks included, and how long it will stay open. */
export interface PollDraft {
  choices: string[];
  days: PollDays;
}

/** A new poll in the composer: two empty choices and a day. */
export function emptyPollDraft(): PollDraft {
  return { choices: ['', ''], days: DEFAULT_POLL_DAYS };
}

/**
 * The poll a draft will post: blank choices after the first two are let go, so an unused third box does not stop Post.
 * Null when the draft has no poll.
 */
export function pollRequest(draft: PollDraft | null | undefined): PollInput | null {
  if (!draft) return null;
  const choices = draft.choices.filter((c, i) => i < POLL_MIN_CHOICES || postTextLength(c) > 0).map(cleanPostText);
  return { choices, days: draft.days };
}

/** Why a draft's poll cannot be posted yet, or null; the same reasons the server gives. */
export function pollDraftProblem(draft: PollDraft | null | undefined): PollProblem | null {
  const request = pollRequest(draft);
  if (!request) return null;
  const checked = checkPoll(request);
  return checked.ok ? null : checked.problem;
}

/** A draft's poll read back from the device, or null for anything that is not one. */
export function parsePollDraft(raw: unknown): PollDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const { choices, days } = raw as { choices?: unknown; days?: unknown };
  if (!Array.isArray(choices)) return null;
  const texts = choices.filter((c): c is string => typeof c === 'string').slice(0, POLL_MAX_CHOICES);
  while (texts.length < POLL_MIN_CHOICES) texts.push('');
  return { choices: texts, days: isPollDays(days) ? days : DEFAULT_POLL_DAYS };
}

/**
 * A poll as one reader is sent it (`poll` on a post and on a wall card). `votes` per choice and `total` are null until
 * the reader may see them: after voting, once it has closed, or on their own poll.
 */
export interface PostPollView {
  choices: Array<{ text: string; votes: number | null }>;
  /** everyone who has voted, shown under the poll in every state */
  voters: number;
  /** ISO time it closes or closed */
  endsAt: string;
  ended: boolean;
  /** the choice this reader voted for, by index; null when they have not */
  mine: number | null;
  /** this reader may vote now: signed in, not its author, not yet voted, and still open */
  canVote: boolean;
}

/** `POST /library/posts/:id/poll/vote` with `{ choice }`, a choice's index; answered with the poll as `PostPollView`. */
export interface PollVoteRequest {
  choice: number;
}

/** Whether the counts are shown to this reader. */
export function pollResultsShown(poll: Pick<PostPollView, 'choices'>): boolean {
  return poll.choices.every((c) => c.votes !== null);
}

/**
 * Whole percentages for the bars that add up to exactly 100 (largest remainder), so three equal choices read 34, 33, 33
 * rather than 33, 33, 33. All zero when nobody has voted.
 */
export function pollPercents(votes: readonly number[]): number[] {
  const total = votes.reduce((a, b) => a + b, 0);
  if (total === 0) return votes.map(() => 0);
  const exact = votes.map((v) => (v * 100) / total);
  const whole = exact.map(Math.floor);
  let left = 100 - whole.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    whole[i]! += 1;
    left -= 1;
  }
  return whole;
}

/** The leading choices once a poll's counts are shown: every index with the most votes, empty when nobody voted. */
export function pollLeaders(votes: readonly number[]): number[] {
  const most = Math.max(0, ...votes);
  return most === 0 ? [] : votes.flatMap((v, i) => (v === most ? [i] : []));
}

/** How long a poll has left, in the largest whole unit, for "2 days left"; null once it has closed. */
export function pollTimeLeft(endsAt: string | Date, now: number = Date.now()): { unit: 'day' | 'hour' | 'minute'; n: number } | null {
  const ms = new Date(endsAt).getTime() - now;
  if (!(ms > 0)) return null;
  const minutes = Math.ceil(ms / 60_000);
  if (minutes >= 24 * 60) return { unit: 'day', n: Math.floor(minutes / (24 * 60)) };
  if (minutes >= 60) return { unit: 'hour', n: Math.floor(minutes / 60) };
  return { unit: 'minute', n: minutes };
}
