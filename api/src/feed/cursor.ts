import { z } from 'zod';
import type { FeedSort } from '@kurda/shared';

/**
 * Where the next page of the wall starts, handed to the apps as an opaque string so the server may change its shape.
 * A cursor names the last post shown rather than a count, so posts arriving meanwhile do not shift the next page:
 *
 * - `t`: in time order, past this post (its time to the microsecond, and its id for posts at the same moment);
 * - `n`: ranked by a count, this many in, since those counts move while the wall is read anyway;
 * - `r`: For you, below this score as scored at `as`, the moment the reader opened the wall. For you goes on to a `t`
 *   cursor once the last days' posts run out.
 */
export type FeedCursor =
  | { k: 't'; at: string; id: string }
  | { k: 'n'; n: number }
  | { k: 'r'; as: string; s: number; id: string };

/** A time as `atKey` writes it, or as a Date's `toISOString` does. */
const instant = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/);

const cursorSchema = z.discriminatedUnion('k', [
  z.object({ k: z.literal('t'), at: instant, id: z.string().uuid() }),
  z.object({ k: z.literal('n'), n: z.number().int().min(0).max(10_000) }),
  z.object({ k: z.literal('r'), as: instant, s: z.number().finite(), id: z.string().uuid() }),
]);

/** Which cursors continue each order. */
const FITS: Record<FeedSort, ReadonlyArray<FeedCursor['k']>> = {
  foryou: ['r', 't'],
  newest: ['t'],
  oldest: ['t'],
  popular: ['n'],
  discussed: ['n'],
};

export function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

/** The cursor in `raw` if it is one this order continues from; null for anything else, which the route refuses. */
export function decodeCursor(raw: string, sort: FeedSort): FeedCursor | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const cursor = cursorSchema.safeParse(parsed);
  if (!cursor.success || !FITS[sort].includes(cursor.data.k)) return null;
  return cursor.data;
}
