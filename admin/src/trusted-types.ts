/**
 * Trusted Types for the console. The response headers require them for every sink that turns text into code or
 * markup, so a string from the network can never become a script or a script address. React writes markup as a plain
 * string, so the default policy decides: markup passes only as a plain drawing from the shared art builders, as the
 * empty string React clears a drawing with, or when the human check's own script writes it; script addresses only
 * from this origin and the human check's host; script text never. The human check's script address goes through a
 * named policy of its own.
 */

/** Where the human check's script and frames come from (src/challenge.tsx). */
export const CHALLENGE_ORIGIN = 'https://challenges.cloudflare.com';

/** A policy as the browser hands it back; a script address it makes is what a script element's `src` takes. */
interface Policy {
  createScriptURL(input: string): string;
}

interface PolicyRules {
  createHTML?: (input: string, sink?: string) => string | null;
  createScript?: (input: string, sink?: string) => string | null;
  createScriptURL?: (input: string, sink?: string) => string | null;
}

interface TrustedTypesFactory {
  createPolicy(name: string, rules: PolicyRules): Policy;
}

const factory = (): TrustedTypesFactory | undefined => (globalThis as { trustedTypes?: TrustedTypesFactory }).trustedTypes;

/** Refused text, named so the console's log says which rule stopped it. */
class Refused extends TypeError {
  constructor(what: string) {
    super(`Trusted Types refused ${what}`);
    this.name = 'TrustedTypesRefused';
  }
}

/** The elements a drawing may hold: shapes, paint and grouping, and nothing that runs code, loads a file or links out. */
const DRAWING_ELEMENTS = new Set(
  [
    'svg', 'g', 'defs', 'symbol', 'use', 'title', 'desc', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'text',
    'tspan', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'filter', 'fegaussianblur', 'feoffset', 'feflood',
    'fecomposite', 'femerge', 'femergenode', 'fecolormatrix', 'feblend', 'fedropshadow',
  ],
);

/**
 * Markup the shared art builders make: one SVG drawing of allowed elements, with no event or style attribute, no
 * file address and no link outside the drawing. Anything else is refused, so user text routed here fails loudly.
 */
export function isPlainDrawing(markup: string): boolean {
  const text = markup.trim();
  if (!/^<svg[\s>]/i.test(text) || !/<\/svg>$/i.test(text)) return false;
  for (const tag of text.matchAll(/<\s*([a-z][^\s/>]*)/gi)) if (!DRAWING_ELEMENTS.has(tag[1]!.toLowerCase())) return false;
  return (
    !/(?:^|[^\w:-])(?:on[a-z]+|style|src)\s*=/i.test(text) &&
    !/href\s*=\s*(?:"(?!#)|'(?!#)|(?!["'#]))/i.test(text)
  );
}

/** Script addresses the console may load: its own files and the human check's scripts. */
export function isAllowedScriptUrl(url: string, origin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url, origin);
  } catch {
    return false;
  }
  return parsed.origin === origin || parsed.origin === CHALLENGE_ORIGIN;
}

/** Whether the code writing this markup is the human check's own script, read from the call stack. */
function writtenByHumanCheck(): boolean {
  return (new Error().stack ?? '').includes(`${CHALLENGE_ORIGIN}/`);
}

let scripts: Policy | null = null;

/** Creates the policies once, before anything renders (main.tsx). Without Trusted Types in the browser it does nothing. */
export function installTrustedTypes(origin: string = globalThis.location?.origin ?? ''): void {
  const tt = factory();
  if (!tt || scripts) return;
  scripts = tt.createPolicy('hevalo-script', {
    createScriptURL: (input) => {
      if (!isAllowedScriptUrl(input, origin)) throw new Refused(`the script address ${input}`);
      return input;
    },
  });
  tt.createPolicy('default', {
    createHTML: (input) => (input === '' || isPlainDrawing(input) || writtenByHumanCheck() ? input : null),
    createScript: () => null,
    createScriptURL: (input) => (isAllowedScriptUrl(input, origin) ? input : null),
  });
}

/** A drawing from the shared art builders, checked here too for browsers without Trusted Types. */
export function drawing(svg: string): { __html: string } {
  if (!isPlainDrawing(svg)) throw new Refused('markup that is not a plain drawing');
  return { __html: svg };
}

/** The human check's script address, ready for a script element's `src`. */
export function scriptUrl(url: string): string {
  if (!scripts) {
    if (!isAllowedScriptUrl(url, globalThis.location?.origin ?? '')) throw new Refused(`the script address ${url}`);
    return url;
  }
  return scripts.createScriptURL(url);
}
