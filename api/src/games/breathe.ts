/** How long one piece of work may hold the process, in milliseconds, before whoever else waits is served. */
const AT_ONCE_MS = 8;

let since = 0;

/** Called in every round of a long loop: once the work around it has held the process long enough, what waits goes first. */
export async function breathe(): Promise<void> {
  if (performance.now() - since < AT_ONCE_MS) return;
  await new Promise((next) => setImmediate(next));
  since = performance.now();
}
