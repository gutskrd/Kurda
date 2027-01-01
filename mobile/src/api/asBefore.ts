/** An object as an answer holds one, not a date, a map or anything else with a life of its own. */
const plain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;

/** What tells one entry of a list from the others, so it is known again when the list has moved on. */
const nameOf = (entry: unknown): unknown => (plain(entry) ? (entry.id ?? entry.key ?? entry.userId) : undefined);

/**
 * `next`, with every part that says just what it said in `was` taken from `was`, and `was` itself when nothing changed.
 * A page read again on coming back to it then draws only what is new: an answer always comes as new objects, and a part of
 * a page is left as it stands only while it is given the same one.
 */
export function asBefore<T>(was: unknown, next: T): T {
  return shared(was, next) as T;
}

function shared(was: unknown, next: unknown): unknown {
  if (Object.is(was, next)) return was;
  if (Array.isArray(was) && Array.isArray(next)) {
    const named = new Map(was.map((entry) => [nameOf(entry), entry]));
    const out = next.map((entry, i) => {
      const name = nameOf(entry);
      return shared(name === undefined ? was[i] : named.get(name), entry);
    });
    if (out.length === was.length && out.every((entry, i) => Object.is(entry, was[i]))) return was;
    return out.every((entry, i) => Object.is(entry, next[i])) ? next : out;
  }
  if (plain(was) && plain(next)) {
    const keys = Object.keys(next);
    const out = Object.fromEntries(keys.map((key) => [key, shared(was[key], next[key])]));
    if (keys.length === Object.keys(was).length && keys.every((key) => key in was && Object.is(out[key], was[key]))) return was;
    return keys.every((key) => Object.is(out[key], next[key])) ? next : out;
  }
  return next;
}
