import { front } from '../../modules/hevalo-front';

/** By then a page closed by a button has slid away. */
const LEAVE_MS = 1200;
let open = 0;
let late: ReturnType<typeof setTimeout> | undefined;
const watching = new Set<() => void>();

/** Calls `listener` whenever another page or tab comes to the front. */
export function onPage(listener: () => void): () => void {
  watching.add(listener);
  return () => void watching.delete(listener);
}

/**
 * Told how many pages are open after every change. A sheet that rose in a page put the page below out of an iPhone's screen
 * reader's reach. Once the upper page has closed, the one now in front is put back: at once for a page pulled away by a
 * finger, and again when one closed by a button is gone.
 */
export function pagesOpen(count: number): void {
  const closed = count < open;
  open = count;
  for (const listener of watching) listener();
  if (!closed || !front) return;
  void front.settleAsync();
  clearTimeout(late);
  late = setTimeout(() => void front?.settleAsync(), LEAVE_MS);
}
