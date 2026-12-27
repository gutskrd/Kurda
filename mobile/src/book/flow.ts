/** How a chapter is laid out on pages: its pieces in order, as many on a page as fit there. */

export interface Placed {
  id: string;
  /** Begins a page. */
  fresh?: boolean;
  /** The room left above it, except at a page's top. */
  gap?: number;
  /** A heading, which is never the last on its page. */
  heads?: boolean;
}

/** The pieces of each page. One higher than a page has a page of its own, which scrolls. */
export function pagesOf<P extends Placed>(pieces: readonly P[], heights: ReadonlyMap<string, number>, room: number): P[][] {
  const pages: P[][] = [];
  let page: P[] = [];
  let filled = 0;
  for (let i = 0; i < pieces.length; ) {
    // A heading goes with what it heads.
    let end = i + 1;
    while (end < pieces.length && pieces[end - 1]!.heads && !pieces[end]!.fresh) end += 1;
    const group = pieces.slice(i, end);
    const high = heightOf(group, heights);
    const gap = page.length > 0 ? (group[0]!.gap ?? 0) : 0;
    if (page.length > 0 && (group[0]!.fresh || filled + gap + high > room)) {
      pages.push(page);
      page = [];
      filled = 0;
    }
    filled += high + (page.length > 0 ? gap : 0);
    page.push(...group);
    i = end;
  }
  if (page.length > 0) pages.push(page);
  return pages;
}

/** How high these stand on a page of their own. */
export function heightOf(pieces: readonly Placed[], heights: ReadonlyMap<string, number>): number {
  return pieces.reduce((sum, p, i) => sum + (heights.get(p.id) ?? 0) + (i > 0 ? (p.gap ?? 0) : 0), 0);
}

/** An end of a sentence with the space after it: a mark inside a quotation goes on ("Hêdî!" says Hamo). */
const SENTENCE_END = /([.!?؟…])(["”’»]?)\s+(?=(\S))/g;

/** A long text in paragraphs of whole sentences, each about `length` letters, so that it can run on over a page. */
export function paragraphs(text: string, length: number): string[] {
  const parts: string[] = [];
  let from = 0;
  for (const end of text.matchAll(SENTENCE_END)) {
    const [whole, , quoted, next] = end;
    const to = end.index + whole.length;
    const small = next!.toLowerCase() === next && next!.toUpperCase() !== next;
    const caseless = next!.toLowerCase() === next!.toUpperCase();
    if (small || (quoted && caseless) || to - from < length || text.length - to < length / 2) continue;
    parts.push(text.slice(from, to).trimEnd());
    from = to;
  }
  return [...parts, text.slice(from)];
}

/** The page a piece is on; the first when it is no longer there. */
export function pageWith(pages: ReadonlyArray<readonly Placed[]>, id: string | null): number {
  return Math.max(0, id === null ? 0 : pages.findIndex((page) => page.some((p) => p.id === id)));
}
