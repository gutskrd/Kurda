/**
 * The system shows one such change at a time: a sheet or a full page asked for while a sheet is still sliding away is
 * dropped. Here a sheet says when it is on the screen and when it starts to leave, and what wants to open waits.
 */

/** How long the system needs to take away a sheet that left without its slide's end being told. */
const SETTLE_MS = 600;

let leaving = 0;
let up = 0;
const waiting = new Set<() => void>();
const waitingForNone = new Set<() => void>();

const openAll = (from: Set<() => void>): void => {
  const next = [...from];
  from.clear();
  for (const open of next) open();
};

function letIn(): void {
  if (leaving > 0) return;
  openAll(waiting);
  if (up === 0) openAll(waitingForNone);
}

const closers = new Set<() => void>();

/** A sheet is on the screen, on its way in or out included; the returned call says it no longer is. `close` sends it away. */
export function sheetOnScreen(close: () => void = () => undefined): () => void {
  up += 1;
  closers.add(close);
  return () => {
    up -= 1;
    closers.delete(close);
    letIn();
  };
}

/** Sends away the sheets on the screen, for a page that would open under them. */
export function closeSheets(): void {
  for (const close of [...closers]) close();
}

/** Whether a sheet is on the screen. */
export const sheetIsUp = (): boolean => up > 0;

/** A sheet starts to leave; the returned call says it has gone, and counts once. */
export function startLeaving(): () => void {
  leaving += 1;
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    leaving -= 1;
    letIn();
  };
}

/** A sheet was taken away at once, with nobody left to say when the system is done with it. */
export function leftAtOnce(): void {
  setTimeout(startLeaving(), SETTLE_MS);
}

/**
 * Runs `open` once no sheet is leaving, and returns its cancel. It waits a frame first, since the sheet that makes room
 * may only say so later in the same update.
 */
export const whenClear = (open: () => void): (() => void) => nextFrame(open, () => leaving === 0, waiting);

/** As `whenClear`, for what cannot stand over a sheet either: it waits until none is on the screen. */
export const whenNoSheet = (open: () => void): (() => void) => nextFrame(open, () => up === 0 && leaving === 0, waitingForNone);

function nextFrame(open: () => void, ready: () => boolean, line: Set<() => void>): () => void {
  const frame = requestAnimationFrame(() => {
    if (ready()) open();
    else line.add(open);
  });
  return () => {
    cancelAnimationFrame(frame);
    line.delete(open);
  };
}
