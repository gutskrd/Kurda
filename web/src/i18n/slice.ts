/**
 * Cuts a catalogue's source down to some of its keys, as source again: the front page's own slice of each language,
 * built as its own small module (vite.config.ts), so a first visit fetches the words it draws rather than the whole
 * catalogue. It reads the catalogue files' one shape, a flat object of quoted keys and string values.
 */

/**
 * The areas (a key's part before its first dot) the front page and the chrome around it draw, and the few keys it
 * borrows from larger areas. The front page's test (slice.test.tsx) renders it on the slice alone and fails on any word
 * outside them.
 */
export const FRONT_AREAS = new Set<string>(['app', 'brand', 'common', 'faq', 'footer', 'landing', 'language', 'nav', 'search']);

export const FRONT_KEYS = new Set<string>([
  'about.makerBody',
  'about.makerTitle',
  'coursemap.unit',
  'games.battle.join',
  'games.battle.name',
  'games.battle.solvedIn',
  'games.detective.meaning',
  'games.detective.name',
  'games.impostor.meaning',
  'games.impostor.name',
  'games.invite.blurb.battle',
  'games.invite.eyebrow',
  'games.invite.join',
  'games.lastLetter.meaning',
  'games.lastLetter.name',
  'games.memory.meaning',
  'games.memory.name',
  'games.race.meaning',
  'games.race.name',
  'games.rhyme.meaning',
  'games.rhyme.name',
  'games.whoAmI.meaning',
  'games.whoAmI.name',
  'games.wordle.name',
  'games.you',
  'garden.daily.gems',
  'lesson.continue',
  'meta.home.title',
]);

export function isFrontKey(key: string): boolean {
  return FRONT_AREAS.has(key.slice(0, key.indexOf('.'))) || FRONT_KEYS.has(key);
}

export interface CatalogueEntry {
  key: string;
  /** The value exactly as written in the file: a string literal, or several joined with `+`. */
  value: string;
}

/** Each entry of the catalogue object in `source`, in order. Throws on anything it does not expect, so a build never ships half a slice. */
export function catalogueEntries(source: string): CatalogueEntry[] {
  const open = /^export const [a-z]+(?:: Catalogue)? = \{$/m.exec(source);
  if (!open) throw new Error('catalogue: no `export const <locale> = {` line');
  let at = open.index + open[0].length;
  const entries: CatalogueEntry[] = [];

  const fail = (what: string): never => {
    const line = source.slice(0, at).split('\n').length;
    throw new Error(`catalogue: ${what} at line ${line}`);
  };
  const skip = (): void => {
    for (;;) {
      while (at < source.length && /\s/.test(source[at]!)) at += 1;
      if (source.startsWith('//', at)) {
        const end = source.indexOf('\n', at);
        at = end === -1 ? source.length : end;
      } else if (source.startsWith('/*', at)) {
        const end = source.indexOf('*/', at + 2);
        if (end === -1) fail('an unclosed comment');
        at = end + 2;
      } else {
        return;
      }
    }
  };
  // One quoted string, its quotes and escapes included; a template literal may not hold an expression.
  const literal = (): string => {
    const quote = source[at];
    if (quote !== "'" && quote !== '"' && quote !== '`') fail('a value that is not a string');
    const start = at;
    at += 1;
    while (at < source.length && source[at] !== quote) {
      if (source[at] === '\\') at += 1;
      else if (quote === '`' && source.startsWith('${', at)) fail('a template with an expression');
      at += 1;
    }
    if (at >= source.length) fail('an unclosed string');
    at += 1;
    return source.slice(start, at);
  };

  for (;;) {
    skip();
    if (source[at] === '}') return entries;
    const rawKey = literal();
    const key = rawKey.slice(1, -1);
    if (!/^[A-Za-z0-9_.-]+$/.test(key)) fail(`an unexpected key ${rawKey}`);
    skip();
    if (source[at] !== ':') fail(`no colon after ${rawKey}`);
    at += 1;
    skip();
    const parts = [literal()];
    for (;;) {
      skip();
      if (source[at] !== '+') break;
      at += 1;
      skip();
      parts.push(literal());
    }
    entries.push({ key, value: parts.join(' + ') });
    if (source[at] === ',') at += 1;
    else if (source[at] !== '}') fail(`no comma after ${rawKey}`);
  }
}

/** A module whose default export is the catalogue in `source` with only the keys `keep` accepts. */
export function sliceModule(source: string, keep: (key: string) => boolean): string {
  const lines = catalogueEntries(source)
    .filter((entry) => keep(entry.key))
    .map((entry) => `  '${entry.key}': ${entry.value},`);
  return `export default {\n${lines.join('\n')}\n};\n`;
}
