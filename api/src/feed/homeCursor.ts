import { z } from 'zod';
import type { FeedSort } from '@kurda/shared';
import { decodeCursor, encodeCursor, type FeedCursor } from './cursor.js';
import { DAYS_PLAN } from './dayOrder.js';
import { HOME_PLAN } from './homeOrder.js';

/**
 * Where the next pages of Home start, handed to the phone as an opaque string that is the whole session: nothing about it
 * is kept on the server, so it neither runs out nor is lost with a restart. A reader whose Home was set in order carries
 * that order with them, as the ids still to come, so hearts arriving and posts being marked seen move nothing. In front of
 * those stand the ids they were sent last, which a new order must leave out though the phone may not have told of them
 * yet; the days that will come between them (dayPlan.ts) follow at the end. Any other Home goes on where the wall's own cursor says (cursor.ts). Every id is checked against the wall's rules
 * again when its page is read (homePlan.ts), so a cursor made up by hand shows nothing the reader may not see.
 */

/** How far the reader is, which decides where a page from Hevalo or a rest comes (homePages.ts). */
export interface Run {
  /** posts so far */
  posts: number;
  /** posts since the last page from Hevalo */
  sinceLearn: number;
  /** and since the last of somebody's day */
  sinceDay: number;
  /** which page from Hevalo is next, counted over the reader's day */
  learn: number;
  /** the page before was a rest, or the start */
  paused: boolean;
}

export type HomeCursor = { run: Run } & (
  | {
      kind: 'list';
      /** sent already, oldest first */
      shown: string[];
      /** still to come, in order */
      ids: string[];
      /** the days still to come between them, in order */
      days: string[];
    }
  | { kind: 'wall'; after: FeedCursor }
);

/** The most ids one cursor holds, 16 bytes each: a whole order, and some of those before it. */
const IDS_MAX = HOME_PLAN + 40;
const ID_BYTES = 16;
/** The longest cursor the route takes: those ids and the days' in base64, and what stands before them. */
export const HOME_CURSOR_MAX = 4000;

const count = z.number().int().min(0).max(1_000_000);
const headSchema = z.object({ p: count, s: count, y: count.default(0), l: count, r: z.boolean(), d: count.optional(), c: z.string().max(400).optional() });

const pack = (ids: readonly string[]): string => Buffer.from(ids.map((id) => id.replaceAll('-', '')).join(''), 'hex').toString('base64url');

function unpack(raw: string, max: number): string[] | null {
  const bytes = Buffer.from(raw, 'base64url');
  if (bytes.length % ID_BYTES !== 0 || bytes.length > max * ID_BYTES) return null;
  const ids: string[] = [];
  for (let at = 0; at < bytes.length; at += ID_BYTES) {
    const hex = bytes.toString('hex', at, at + ID_BYTES);
    ids.push(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`);
  }
  return ids;
}

export function encodeHomeCursor(cursor: HomeCursor): string {
  const { posts: p, sinceLearn: s, sinceDay: y, learn: l, paused: r } = cursor.run;
  const head = (rest: object): string => Buffer.from(JSON.stringify({ p, s, y, l, r, ...rest }), 'utf8').toString('base64url');
  if (cursor.kind === 'wall') return head({ c: encodeCursor(cursor.after) });
  // What was sent longest ago gives way: the phone has told of it by now.
  const room = Math.max(0, IDS_MAX - cursor.ids.length);
  const shown = room === 0 ? [] : cursor.shown.slice(-room);
  const list = `${head({ d: shown.length })}.${pack([...shown, ...cursor.ids])}`;
  return cursor.days.length > 0 ? `${list}.${pack(cursor.days)}` : list;
}

/** The cursor in `raw` if it is of the kind this Home goes on from (`sort` for the wall's own orders, null for a list); null for anything else. */
export function decodeHomeCursor(raw: string, sort: FeedSort | null): HomeCursor | null {
  const [head = '', packed, later, ...more] = raw.split('.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const h = headSchema.safeParse(parsed);
  if (!h.success || more.length > 0) return null;
  const { p: posts, s: sinceLearn, y: sinceDay, l: learn, r: paused, d, c } = h.data;
  const run: Run = { posts, sinceLearn, sinceDay, learn, paused };
  if (sort) {
    const after = c === undefined || packed !== undefined ? null : decodeCursor(c, sort);
    return after && { kind: 'wall', run, after };
  }
  const ids = d === undefined || packed === undefined ? null : unpack(packed, IDS_MAX);
  const days = later === undefined ? [] : unpack(later, DAYS_PLAN);
  if (!ids || !days || (later !== undefined && days.length === 0) || d === undefined || d > ids.length) return null;
  return { kind: 'list', run, shown: ids.slice(0, d), ids: ids.slice(d), days };
}
