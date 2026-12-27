import { dropOwnPictures } from './ownPictures';
import { reloadWindowWidget } from './reload';
import { readWindow, writeWindowDay, writeWindowLocale, writeWindowOwn } from './storage';
import { NOTHING_OWN, type WindowDay, type WindowOwn } from './window';

/**
 * Leaves "Hevalo's window" (window.ts) the learner's day whenever the app hears of it: Home's day arriving, a lesson
 * finished, a sign-out. The widget is redrawn only when something it shows has changed, and one write waits for the
 * one before it, so the last thing heard is the thing that stays.
 */

let queue: Promise<void> = Promise.resolve();

function next(step: () => Promise<boolean>): Promise<void> {
  queue = queue.then(step).then(
    (changed) => {
      if (changed) reloadWindowWidget();
    },
    () => undefined,
  );
  return queue;
}

const same = <T extends WindowDay | WindowOwn | null>(a: T, b: T): boolean => JSON.stringify(a) === JSON.stringify(b);

async function put(day: WindowDay | null, was: WindowDay | null): Promise<boolean> {
  if (same(was, day)) return false;
  await writeWindowDay(day);
  return true;
}

export function leaveWindowDay({ streak, activeOn, learnedOn, counts }: WindowDay): Promise<void> {
  return next(async () => put({ streak, counts, activeOn, learnedOn }, (await readWindow()).day));
}

/** A finished lesson: the streak as the results give it, before Home has asked again. Whether a number is shown stays as it was. */
export function leaveWindowLesson(streak: { current: number; lastActiveOn: string | null }): Promise<void> {
  return next(async () => {
    const was = (await readWindow()).day;
    return put({ streak: streak.current, counts: was?.counts ?? false, activeOn: streak.lastActiveOn, learnedOn: streak.lastActiveOn }, was);
  });
}

/** What somebody makes their own on the settings page. Pictures no longer among theirs are deleted. */
export function leaveWindowOwn(own: WindowOwn): Promise<void> {
  return next(async () => {
    const was = (await readWindow()).own;
    if (same(was, own)) return false;
    await writeWindowOwn(own);
    await dropOwnPictures(was.pictures.filter((name) => !own.pictures.includes(name)));
    return true;
  });
}

/** Signed out: nobody's day is left behind, nor their pictures and words. */
export async function clearWindowDay(): Promise<void> {
  await next(async () => put(null, (await readWindow()).day));
  await leaveWindowOwn(NOTHING_OWN);
}

export function leaveWindowLocale(locale: string): Promise<void> {
  return next(async () => {
    if ((await readWindow()).locale === locale) return false;
    await writeWindowLocale(locale);
    return true;
  });
}
