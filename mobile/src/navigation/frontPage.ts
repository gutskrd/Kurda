import { settleFront } from '../a11y/frontReach';

let open = 0;
const watching = new Set<() => void>();

/** Calls `listener` whenever another page or tab comes to the front. */
export function onPage(listener: () => void): () => void {
  watching.add(listener);
  return () => void watching.delete(listener);
}

/**
 * Told how many pages are open after every change. A sheet that rose in a page put the page below out of an iPhone's screen
 * reader's reach. Once the upper page has closed, the one now in front is put back.
 */
export function pagesOpen(count: number): void {
  const closed = count < open;
  open = count;
  for (const listener of watching) listener();
  if (closed) settleFront();
}
