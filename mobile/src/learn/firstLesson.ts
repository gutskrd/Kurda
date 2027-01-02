import { offersJump, type RoadPlan } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { sessionPath } from '../lesson/paths';
import { linkIsHeld } from '../navigation/heldLink';
import { expectPage } from '../navigation/pageComing';
import { heldRoadDraft } from '../road/draft';
import { findNext, type Found } from './findNext';

/**
 * A new account, or a guest who has just pressed Start learning, opens its first lesson once the signed-in screens
 * are up, as the website sends a new account to /app/learn/next. Set where the account comes into being, taken once
 * by the app root. Which lesson that is, and the lesson itself, are asked for meanwhile: five questions one after
 * another would be the longest wait anybody has in Hevalo, and the first.
 */
let waiting = false;

interface LookUp {
  found: Promise<Found>;
  at: number;
  /** The lesson, once it is known and asked for; null when there is none or it could not be told. */
  lesson: Promise<{ id: string; courseId: string } | null>;
}
let lookUp: LookUp | null = null;

/** What was looked up longer ago than this is asked for anew. */
const FRESH_MS = 10_000;
/** How long the lesson is waited for before the page that says what it is doing opens instead. */
const PATIENCE_MS = 1500;

export function openFirstLessonNext(): void {
  waiting = true;
  lookUp = null;
  expectPage();
}

/** Whether the first lesson is about to open, for what covers the tabs until it has. */
export const firstLessonComing = (): boolean => waiting;

/** Whether the first lesson is wanted now; asking clears it, so it opens once. */
export function takeFirstLesson(): boolean {
  const was = waiting;
  waiting = false;
  return was;
}

type Learner = { road?: Pick<RoadPlan, 'level'> | null } | null;

/** One whose road says they already know some Kurdish lands on it instead, where it offers the test to skip what they know. */
export function startsOnRoad(user: Learner): boolean {
  const level = heldRoadDraft()?.level ?? user?.road?.level;
  return level !== undefined && offersJump(level);
}

/** Looks the first lesson up while the signed-in screens are still being built; nothing when something else opens first. */
export function lookUpFirstLesson(client: ApiClient, user: Learner): void {
  if (!waiting || lookUp || linkIsHeld() || startsOnRoad(user)) return;
  const found = findNext(client);
  const lesson = async (): Promise<Awaited<LookUp['lesson']>> => {
    const { step } = await found;
    if (!step || step.kind === 'review') return null;
    await client.askAhead([sessionPath(step.lessonId)]);
    return { id: step.lessonId, courseId: step.courseId };
  };
  // Whatever goes wrong here is met again, and said, by the page that looks for itself.
  lookUp = { found, at: Date.now(), lesson: lesson().catch(() => null) };
}

/** What is being looked up, for the page that would ask the same (NextLessonScreen); once. */
export function takeLookUp(): Promise<Found> | null {
  const mine = lookUp;
  lookUp = null;
  return mine && Date.now() - mine.at < FRESH_MS ? mine.found : null;
}

/** Where the first lesson opens: at its own address once it is found, or on the page that finds it when that takes long. */
export async function firstLessonPath(): Promise<string> {
  const late = new Promise<null>((done) => setTimeout(() => done(null), PATIENCE_MS));
  const lesson = lookUp && (await Promise.race([lookUp.lesson, late]));
  if (!lesson) return '/app/learn/next';
  lookUp = null;
  return `/app/learn/lesson/${lesson.id}?courseId=${encodeURIComponent(lesson.courseId)}`;
}
