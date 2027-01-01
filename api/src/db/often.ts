import { createHash } from 'node:crypto';
import type pg from 'pg';

/** How many different questions a connection is asked to remember: past this a question is asked as any other. */
export const REMEMBERED_MAX = 100;

const names = new Map<string, string>();

/** The same name for the same words, so a connection that knows the question is only sent what is asked about. */
function nameOf(text: string): string | undefined {
  const known = names.get(text);
  if (known !== undefined) return known;
  if (names.size >= REMEMBERED_MAX) return undefined;
  const name = `often_${createHash('sha256').update(text).digest('hex').slice(0, 24)}`;
  names.set(text, name);
  return name;
}

/** The pools that answer the often-asked questions, each by the pool it stands beside. */
const keepers = new WeakMap<object, pg.Pool>();

/** From now on `keeper` answers what `askOften` asks of `pool`, so few connections learn these questions and each learns them all. */
export function answerOftenFrom(pool: pg.Pool, keeper: pg.Pool): void {
  keepers.set(pool, keeper);
}

/**
 * The pool whose connections know the often-asked questions, for a page that reads several of them in one snapshot.
 * Such a page asks only the connection it holds: waiting for a second one, two of them could block each other.
 */
export function oftenPool(pool: pg.Pool): pg.Pool {
  return keepers.get(pool) ?? pool;
}

/**
 * Asks what is asked at nearly every opening of the app, so the database keeps how to answer it. Working that out costs
 * it several times the answer itself, and otherwise it is done again each time. For a statement whose words never hold
 * what differs from reader to reader, and which names its columns: with a `*`, a column added while a connection is open
 * would make the database refuse it there. It is planned once for every reader, so its plan may not hang on who asks.
 */
export function askOften<R extends pg.QueryResultRow>(db: Pick<pg.Pool, 'query'>, text: string, values: unknown[]): Promise<pg.QueryResult<R>> {
  return (keepers.get(db) ?? db).query<R>({ name: nameOf(text), text, values });
}
