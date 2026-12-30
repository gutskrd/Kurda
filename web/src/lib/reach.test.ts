import { describe, expect, it } from 'vitest';
import postcss, { type Declaration, type Root, type Rule } from 'postcss';
import { HAND_TUNED, LARGE_ENOUGH, REACH_CONTROLS, STANDALONE_LINKS } from './reach';

/*
 * Holds every stylesheet to the lists in reach.ts: the reach stylesheet names exactly the listed controls with the
 * right tokens, no listed control has another `::before` (the reach is that pseudo-element), and none clips its own
 * overflow. Stylesheets are read from disk because an imported one arrives empty in tests.
 */
interface FileSystem {
  readFileSync(file: URL, encoding: 'utf8'): string;
  readdirSync(dir: URL, options: { recursive: true }): string[];
}
const fileSystem = 'node:fs';
const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;
// The app's sources wherever the suite runs from; kept in a variable so the build does not treat it as an asset.
const here = import.meta.url;
const src = new URL('../', here);

const read = (path: string): string => readFileSync(new URL(path, src), 'utf8');
const sheets = readdirSync(src, { recursive: true })
  .map((p) => p.replaceAll('\\', '/'))
  .filter((p) => p.endsWith('.css'))
  .sort();
const parsed = new Map<string, Root>(sheets.map((p) => [p, postcss.parse(read(p), { from: p })]));
const reachSheet = parsed.get('styles/reach.css')!;

/** Splits a selector list on its own commas, leaving those inside brackets and parentheses alone. */
function splitList(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      out.push(list.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(list.slice(from).trim());
  return out.filter(Boolean);
}

/** The selectors inside each `:where(…)` of a selector, in order. */
function whereGroups(selector: string): string[][] {
  const groups: string[][] = [];
  for (let at = selector.indexOf(':where('); at !== -1; at = selector.indexOf(':where(', at + 1)) {
    let depth = 0;
    for (let i = at + ':where'.length; i < selector.length; i++) {
      if (selector[i] === '(') depth++;
      else if (selector[i] === ')' && --depth === 0) {
        groups.push(splitList(selector.slice(at + ':where('.length, i)));
        break;
      }
    }
  }
  return groups;
}

/** A selector's compounds between combinators: `.a > .b:hover .c` is `.a`, `.b:hover`, `.c`. */
function compounds(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let part = '';
  for (const c of selector) {
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    if (depth === 0 && /[\s>+~]/.test(c)) {
      if (part) out.push(part);
      part = '';
    } else part += c;
  }
  if (part) out.push(part);
  return out;
}

/** What a compound says of the element itself, without arguments about other elements or attribute values. */
function ownPart(compound: string): string {
  let out = '';
  let skip = 0;
  for (let i = 0; i < compound.length; i++) {
    if (skip === 0 && /^:(not|has)\(/.test(compound.slice(i))) {
      skip = 1;
      i = compound.indexOf('(', i);
      continue;
    }
    const c = compound[i];
    if (skip > 0) {
      if (c === '(') skip++;
      else if (c === ')') skip--;
      continue;
    }
    out += c;
  }
  return out.replace(/\[[^\]]*\]/g, '');
}

interface Compound {
  tag: string | null;
  classes: string[];
  before: boolean;
  after: boolean;
}

function readCompound(compound: string): Compound {
  const own = ownPart(compound);
  return {
    tag: /^[a-z][\w-]*/i.exec(own)?.[0].toLowerCase() ?? null,
    classes: [...own.matchAll(/\.(-?[_a-z][\w-]*)/gi)].map((m) => m[1]!),
    before: /::?before\b/.test(own),
    after: /::?after\b/.test(own),
  };
}

/** Whether a selector stands for an element the entry (`.btn`, `.pc-face.is-link`, `.auth-alt a`) describes. */
function describes(entry: string, selector: string): boolean {
  const want = compounds(entry).map(readCompound);
  const have = compounds(selector).map(readCompound);
  const fits = (w: Compound, h: Compound): boolean => (w.tag === null || w.tag === h.tag) && w.classes.every((c) => h.classes.includes(c));
  const last = have[have.length - 1];
  if (!last || !fits(want[want.length - 1]!, last)) return false;
  // The entry's ancestor parts, found in order among the selector's.
  let at = 0;
  for (const w of want.slice(0, -1)) {
    while (at < have.length - 1 && !fits(w, have[at]!)) at++;
    if (at >= have.length - 1) return false;
    at++;
  }
  return true;
}

/** Every rule of a sheet with the conditions it stands under, keyframes left out. */
function rulesOf(root: Root): Array<{ rule: Rule; media: string[] }> {
  const out: Array<{ rule: Rule; media: string[] }> = [];
  root.walkRules((rule) => {
    const media: string[] = [];
    for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'atrule' && 'name' in p) {
        if (/keyframes$/.test(String(p.name))) return;
        if (p.name === 'media') media.unshift(String(p.params));
      }
    }
    out.push({ rule, media });
  });
  return out;
}

const declarations = (rule: Rule): Declaration[] => (rule.nodes ?? []).filter((n): n is Declaration => n.type === 'decl');
/** Where a rule is written: sheet path and line. */
const where = (rule: Rule, path: string): string => `${path}:${rule.source?.start?.line ?? '?'}`;

const LISTED = [...REACH_CONTROLS, ...STANDALONE_LINKS] as string[];

describe('the helpers these checks read the stylesheets with', () => {
  it('splits a list on its own commas only', () => {
    expect(splitList('.a, .b:is(.c, .d), [x="1,2"]')).toEqual(['.a', '.b:is(.c, .d)', '[x="1,2"]']);
  });

  it('finds the lists inside where', () => {
    expect(whereGroups(':root.x :where(.a, .b)::before')).toEqual([['.a', '.b']]);
  });

  it('knows which element a selector stands for', () => {
    expect(describes('.btn', '.card .btn.btn-sm::before')).toBe(true);
    expect(describes('.btn', '.btn .icon::before')).toBe(false);
    expect(describes('.btn', '.btn-primary::before')).toBe(false);
    expect(describes('.btn', '.row:not(.btn) > .icon')).toBe(false);
    expect(describes('.pick.is-on', '.pick.is-on:hover')).toBe(true);
    expect(describes('.pick.is-on', '.pick')).toBe(false);
    expect(describes('.auth-alt a', '.auth-alt p > a::before')).toBe(true);
    expect(describes('.auth-alt a', '.card a::before')).toBe(false);
    expect(readCompound('.fp-pill::before').before).toBe(true);
    expect(readCompound('.fp-pill::after').before).toBe(false);
  });
});

describe('the lists of what reaches', () => {
  it('name each class once, in one list only', () => {
    const all = [...REACH_CONTROLS, ...STANDALONE_LINKS, ...HAND_TUNED, ...LARGE_ENOUGH] as string[];
    const twice = all.filter((c, i) => all.indexOf(c) !== i);
    expect(twice).toEqual([]);
  });

  it('keep the hand-tuned controls out of the reach altogether', () => {
    const tuned = HAND_TUNED as readonly string[];
    expect(LISTED.filter((c) => tuned.includes(c))).toEqual([]);
    // Nor by a class the hand-tuned control also carries.
    expect(LISTED.filter((c) => HAND_TUNED.some((t) => describes(c, t)))).toEqual([]);
  });
});

describe('the reach, as the stylesheet writes it', () => {
  const top = rulesOf(reachSheet).filter(({ media }) => media.length === 0);
  const coarse = rulesOf(reachSheet).filter(({ media }) => media.join(' ') === '(any-pointer: coarse)');
  const group = (rule: Rule): string[] => whereGroups(rule.selector)[0] ?? [];
  const find = (rules: typeof top, list: readonly string[], before: boolean): Rule | undefined =>
    rules.find(({ rule }) => rule.selector.startsWith(':where(') && /::before$/.test(rule.selector) === before && group(rule).join() === list.join())?.rule;

  it('gives every control in the list, and only those, an anchor and a reach', () => {
    const anchor = find(top, REACH_CONTROLS, false);
    expect(anchor, 'the anchor rule').toBeDefined();
    expect(declarations(anchor!).map((d) => `${d.prop}: ${d.value}`)).toEqual(['position: relative']);
    expect(find(top, REACH_CONTROLS, true), 'the reach rule').toBeDefined();
  });

  it('gives the links on lines of their own a reach only where a finger is about, the same one the controls have', () => {
    expect(find(coarse, STANDALONE_LINKS, false), 'their anchor').toBeDefined();
    const links = find(coarse, STANDALONE_LINKS, true);
    const controls = find(top, REACH_CONTROLS, true);
    expect(links, 'their reach').toBeDefined();
    const said = (rule: Rule): string[] => declarations(rule).map((d) => `${d.prop}: ${d.value}`);
    expect(said(links!)).toEqual(said(controls!));
    // With a mouse there is no reach: outside that condition they are named only where areas are tinted.
    const named = top.filter(({ rule }) => whereGroups(rule.selector).some((g) => g.some((s) => (STANDALONE_LINKS as readonly string[]).includes(s))));
    expect(named.map(({ rule }) => rule.selector.split(/\s/)[0])).toEqual([':root.show-reach']);
  });

  it('reaches to the least area, and never past half the room on either axis', () => {
    const reach = declarations(find(top, REACH_CONTROLS, true)!);
    const value = (prop: string): string | undefined => reach.find((d) => d.prop === prop)?.value;
    expect(value('content')).toBe("''");
    expect(value('position')).toBe('absolute');
    expect(value('inset-block')).toBe('max(calc(var(--reach-room-y, 64px) / -2), min(0px, calc((100% - var(--reach-min)) / 2)))');
    expect(value('inset-inline')).toBe('max(calc(var(--reach-room-x, 64px) / -2), min(0px, calc((100% - var(--reach-min)) / 2)))');
  });

  it('tints exactly what reaches, for whoever is building a page', () => {
    const tint = top.find(({ rule }) => rule.selector.startsWith(':root.show-reach'))?.rule;
    expect(tint).toBeDefined();
    expect(group(tint!)).toEqual(LISTED);
  });

  it('weighs nothing, so that every control keeps its own rules', () => {
    for (const { rule } of rulesOf(reachSheet)) {
      for (const s of rule.selectors) expect(s.replace(/^:root\.show-reach\s+/, ''), s).toMatch(/^:where\(/);
    }
  });
});

describe('the sizes the reach is measured in', () => {
  const tokens = parsed.get('styles/tokens.css')!;
  const rootValue = (prop: string, media: string): string | undefined =>
    rulesOf(tokens)
      .filter(({ rule, media: m }) => rule.selectors.includes(':root') && m.join(' ') === media)
      .flatMap(({ rule }) => declarations(rule))
      .find((d) => d.prop === prop)?.value;

  it('is 44px with a mouse, and 48px where any pointer is a finger', () => {
    expect(rootValue('--reach-min', '')).toBe('44px');
    expect(rootValue('--reach-min', '(any-pointer: coarse)')).toBe('48px');
  });
});

/** Rules elsewhere that give a listed control its own `::before`, which would undo its reach. */
function ownBefores(roots: Iterable<[string, Root]>): string[] {
  const taken: string[] = [];
  for (const [path, root] of roots) {
    for (const { rule } of rulesOf(root)) {
      for (const s of rule.selectors) {
        const parts = compounds(s);
        if (!readCompound(parts[parts.length - 1] ?? '').before) continue;
        for (const entry of LISTED) if (describes(entry, s)) taken.push(`${where(rule, path)} ${s} (${entry})`);
      }
    }
  }
  return taken;
}

/** Rules that make a listed control clip its overflow, by entry. */
function clippers(roots: Iterable<[string, Root]>): Array<{ entry: string; at: string }> {
  const clips = (d: Declaration): boolean =>
    (/^overflow(-x|-y|-inline|-block)?$/.test(d.prop) && /\b(hidden|clip|auto|scroll)\b/.test(d.value)) ||
    (d.prop === 'contain' && /\b(paint|strict|content)\b/.test(d.value)) ||
    (d.prop === 'clip-path' && d.value !== 'none');
  const found: Array<{ entry: string; at: string }> = [];
  for (const [path, root] of roots) {
    for (const { rule } of rulesOf(root)) {
      const clip = declarations(rule).find(clips);
      if (!clip) continue;
      for (const s of rule.selectors) {
        const parts = compounds(s);
        // A rule for a pseudo-element clips that, not the control.
        if (/::/.test(parts[parts.length - 1] ?? '')) continue;
        for (const entry of LISTED) if (describes(entry, s)) found.push({ entry, at: `${where(rule, path)} ${s}: ${clip.prop}: ${clip.value}` });
      }
    }
  }
  return found;
}

/** Rules that give a listed control an `::after` past its edges, a hand-made area from before the reach. */
function afterReaches(roots: Iterable<[string, Root]>): Array<{ entry: string; at: string }> {
  const side = /^(inset(-block|-inline)?(-start|-end)?|top|right|bottom|left)$/;
  const found: Array<{ entry: string; at: string }> = [];
  for (const [path, root] of roots) {
    for (const { rule } of rulesOf(root)) {
      const out = declarations(rule).find((d) => side.test(d.prop) && words(d.value).some(outside));
      if (!out) continue;
      for (const s of rule.selectors) {
        const parts = compounds(s);
        if (!readCompound(parts[parts.length - 1] ?? '').after) continue;
        for (const entry of LISTED) if (describes(entry, s)) found.push({ entry, at: `${where(rule, path)} ${s}: ${out.prop}: ${out.value}` });
      }
    }
  }
  return found;
}

/** Whether a length lies past an edge: a negative number of pixels, by itself or as a sum. */
const outside = (value: string): boolean => {
  const sum = /^calc\((-?[\d.]+)px - ([\d.]+)px\)$/.exec(value);
  return (sum ? Number(sum[1]) - Number(sum[2]) : parseFloat(value)) < 0;
};

/** Splits a value on its own spaces, leaving those inside brackets alone: `calc(2px + 8px) 16px` is two words. */
function words(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let word = '';
  for (const c of value.trim()) {
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (depth === 0 && /\s/.test(c)) {
      if (word) out.push(word);
      word = '';
    } else word += c;
  }
  if (word) out.push(word);
  return out;
}

describe('the rest of the stylesheets', () => {
  const others = [...parsed].filter(([path]) => path !== 'styles/reach.css');
  const sheet = (css: string): Array<[string, Root]> => [['known.css', postcss.parse(css, { from: 'known.css' })]];

  it('leave every listed control’s ::before to the reach', () => {
    expect(ownBefores(others)).toEqual([]);
  });

  it('let no listed control clip what reaches past its own edges', () => {
    expect(clippers(others).map(({ at }) => at)).toEqual([]);
  });

  it('give no listed control a hand-made area of its own past its edges as well', () => {
    expect(afterReaches(others).map(({ at }) => at)).toEqual([]);
  });

  it('are read the way they are written', () => {
    // The reading itself, on known sheets: a check that reads nothing would always pass.
    expect(ownBefores(sheet('.card .fp-pill::before { content: "" } .fp-pill .dot::before, .fp-pill-row::before { content: "" }'))).toEqual([
      'known.css:1 .card .fp-pill::before (.fp-pill)',
    ]);
    const clipped = clippers(sheet('.fp-pill { overflow: hidden }\n.fp-pill::after { overflow: hidden }\n.fp-pill-row { overflow-x: auto }\n.btn.is-shaped { clip-path: circle() }'));
    expect(clipped.map(({ at }) => at)).toEqual(['known.css:1 .fp-pill: overflow: hidden', 'known.css:4 .btn.is-shaped: clip-path: circle()']);
    const reaching = afterReaches(sheet('.fp-pill::after { inset: -6px }\n.fp-pill::after { inset: 0 }\n.fp-pill .dot::after { inset: -2px }\n.btn::after { top: calc(2px - 4px) }'));
    expect(reaching.map(({ at }) => at)).toEqual(['known.css:1 .fp-pill::after: inset: -6px', 'known.css:4 .btn::after: top: calc(2px - 4px)']);
  });
});
