/**
 * Made detective cases: every kind, mystery and dialect gives a valid case file with every language filled in, and each
 * can be solved. The solver here reads only a case's English sentences, so it shares nothing with the maker: it must
 * find exactly one suspect the facts fit, and the culprit must be that one.
 */
import { describe, expect, it } from 'vitest';
import { APP_LOCALE_CODES, GAME_DIALECTS, GAME_DIFFICULTIES, DIFFICULTY_LEVELS, checkGameContent, type Meanings } from '@kurda/shared';
import { MADE_KINDS, capital, caseBank, incidentsFor, lastMadeAt, liesIf, madeKey, makeCase, nextMade, type MadeCase, type MadeKind } from './case-maker.js';
import { drawFor } from './draw.js';

const KINDS = Object.values(MADE_KINDS).flat() as MadeKind[];
const SEEDS = 8;

const cases: MadeCase[] = KINDS.flatMap((kind) =>
  GAME_DIALECTS.flatMap((dialect) => incidentsFor(kind).flatMap((incident) => Array.from({ length: SEEDS }, (_, i) => makeCase(dialect, kind, incident, drawFor(`${kind}:${incident}:${dialect}:${i}`))))),
);
const name = (c: MadeCase): string => `${c.kind}/${c.incident}: ${c.content.evidence.map((e) => e.meanings.en).join(' ')}`;
const HOURS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** The suspects a case's English facts leave, by name. */
function solve(c: MadeCase): string[] {
  const { evidence, suspects } = c.content;
  const names = new Map(suspects.map((s) => [s.id, caseBank().people.find((p) => p.id === s.id)?.name[2] ?? caseBank().animals.find((a) => a.id === s.id)!.name[2]!]));
  const cards = evidence.map((e) => ({ id: e.id, who: e.from ? names.get(e.from)! : null, en: e.meanings.en }));
  const find = (re: RegExp) => cards.flatMap((x) => [...x.en.matchAll(new RegExp(re, 'gi'))].map((m) => ({ who: x.who, id: x.id, m })));
  const all = [...names.values()];
  const low = (s: string) => s.toLowerCase();
  const about = (n: string) => cards.filter((x) => low(x.en).includes(low(n))).map((x) => x.en);

  switch (c.kind) {
    case 'where': {
      const scene = cards.find((x) => x.id === 'thing')!.en.match(/ (was .*)\.$/)![1]!;
      return find(/^I (was .*)\.$/).filter((x) => x.m[1] === scene).map((x) => x.who!);
    }
    case 'animals': {
      const scene = cards.find((x) => x.id === 'thing')!.en.match(/ (was .*)\.$/)![1]!;
      return all.filter((n) => about(n).some((t) => t.endsWith(`${scene}.`)));
    }
    case 'trait':
    case 'carry':
    case 'pair': {
      const marks = cards.filter((x) => x.id.startsWith('seen')).map((x) => x.en.match(/ (?:in|with) an? (.*)\.$/)![1]!);
      return all.filter((n) => marks.every((k) => about(n).some((t) => t.includes(` ${k}.`))));
    }
    case 'alibi': {
      const day = cards.find((x) => x.id === 'day')!.en;
      const nowhere = day.match(/^Nobody was (.*) that day\.$/)?.[1] ?? day.match(/^(.*) was closed that day\.$/)![1]!.toLowerCase().replace('the ', '');
      return find(/^I was (.*)\.$/).filter((x) => x.m[1]!.includes(nowhere)).map((x) => x.who!);
    }
    case 'seen': {
      const saw = new Map(find(/^I saw (\S+) (.*)\.$/).map((x) => [x.m[1]!, x.m[2]!]));
      return find(/^I was (.*)\.$/).filter((x) => saw.get(x.who!) !== x.m[1]).map((x) => x.who!);
    }
    case 'window': {
      const still = HOURS.indexOf(find(/^At (\w+) o’clock .* still there\.$/)[0]!.m[1]!);
      const gone = HOURS.indexOf(find(/^At (\w+) o’clock .* gone\.$/)[0]!.m[1]!);
      return find(/^(\S+) was there from (\w+) to (\w+)\.$/).filter((x) => HOURS.indexOf(x.m[2]!) < gone && HOURS.indexOf(x.m[3]!) > still).map((x) => x.m[1]!);
    }
    case 'taste': {
      const scene = cards.find((x) => x.id === 'thing')!.en.match(/ (was .*)\.$/)![1]!;
      return find(/^(\S+) (was .*?)\. \S+ (loves|does not like) .*\.$/).filter((x) => x.m[2] === scene && x.m[3] === 'loves').map((x) => x.m[1]!);
    }
    case 'order': {
      const pairs = find(/^(\S+) came (before|after) (\S+)\.$/).map(({ m }) => (m[2] === 'before' ? [m[1]!, m[3]!] : [m[3]!, m[1]!]));
      const row = [...all].sort((a, b) => pairs.filter(([, late]) => reach(pairs, late!, b)).length - pairs.filter(([, late]) => reach(pairs, late!, a)).length);
      const place = ['first', 'second', 'third', 'last'].indexOf(cards.find((x) => x.id === 'which')!.en.match(/the (\w+) person/)![1]!);
      const orders = permutations(row).filter((o) => pairs.every(([a, b]) => o.indexOf(a!) < o.indexOf(b!)));
      return [...new Set(orders.map((o) => o[place]!))];
    }
    case 'hours': {
      const opens = new Map(find(/^The (\w+) opens at (\w+) in the morning\.$/).map((x) => [x.m[1]!, HOURS.indexOf(x.m[2]!)]));
      return find(/^At (\w+) in the morning I was at (?:the )?(\w+)\.$/).filter((x) => HOURS.indexOf(x.m[1]!) < opens.get(x.m[2]!)!).map((x) => x.who!);
    }
    case 'liar':
    case 'truthful': {
      const said = cards.filter((x) => x.who).map((x) => ({ who: x.who!, en: x.en }));
      const holds = (who: string, s: { who: string; en: string }): boolean => {
        const of = (re: RegExp) => s.en.match(re)?.[1];
        if (/^It wasn’t me!$/.test(s.en)) return s.who !== who;
        const no = of(/^It wasn’t (\S+)\.$/);
        if (no) return no !== who;
        const yes = of(/^It was (\S+)\.$/);
        if (yes) return yes === who;
        const honest = of(/^(\S+) is telling the truth\.$/);
        if (honest) return holds(who, said.find((x) => x.who === honest)!);
        return !holds(who, said.find((x) => x.who === of(/^(\S+) is lying\.$/))!);
      };
      return all.filter((n) => said.filter((s) => !holds(n, s)).length === (c.kind === 'liar' ? 1 : 3));
    }
  }
}
function reach(pairs: string[][], from: string, to: string): boolean {
  return from === to || pairs.some(([a, b]) => a === from && reach(pairs, b!, to));
}
function permutations(xs: string[]): string[][] {
  return xs.length < 2 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r]));
}

describe('a made case', () => {
  it('is a valid case file in both dialects, whatever the draw', () => {
    expect(cases.length).toBeGreaterThan(2000);
    const refused = cases.flatMap((c) => {
      const checked = checkGameContent('case_file', dialectOf(c), c.content);
      return checked.ok ? [] : [`${name(c)} ${JSON.stringify(checked.issues)}`];
    });
    expect(refused).toEqual([]);
  });

  it('can be solved, and by the facts alone only one suspect fits', () => {
    for (const c of cases) {
      const culprit = c.content.culprit;
      const english = caseBank().people.find((p) => p.id === culprit)?.name[2] ?? caseBank().animals.find((a) => a.id === culprit)!.name[2];
      expect(solve(c), name(c)).toEqual([english]);
    }
  });

  it('says everything in every language, with no gap left in a sentence', () => {
    const every = [...APP_LOCALE_CODES].sort().join();
    const missing: string[] = [];
    const said = new Set<string>();
    for (const c of cases) {
      const shown: Meanings[] = [c.content.title, c.content.intro, c.content.solution, ...c.content.hints, ...c.content.suspects.map((s) => s.about)];
      for (const m of [...shown, ...c.content.steps.flatMap((s) => [s.prompt, ...s.options])]) {
        if (Object.keys(m).sort().join() !== every) missing.push(m.en);
        for (const t of Object.values(m)) said.add(t);
      }
      for (const e of c.content.evidence) {
        // a card's own Kurdish is on its face, so its meanings leave that language out
        if (Object.keys(e.meanings).length !== APP_LOCALE_CODES.length - 1) missing.push(e.meanings.en);
        for (const t of [e.ku, ...Object.values(e.meanings)]) said.add(t);
      }
    }
    expect(missing).toEqual([]);
    expect([...said].filter((t) => /[{}[\]<>|]|undefined|\s{2}|\s[.,،]|^\s|\s$/.test(t))).toEqual([]);
  });

  it('offers no answer twice in any language, and proves its culprit with cards on the board', () => {
    const twice: string[] = [];
    const unproved: string[] = [];
    for (const c of cases) {
      for (const s of c.content.steps) {
        if (APP_LOCALE_CODES.some((language) => new Set(s.options.map((o) => o[language])).size !== s.options.length)) twice.push(`${name(c)} ${s.prompt.en}`);
      }
      if (!c.proof.every((id) => c.content.evidence.some((e) => e.id === id))) unproved.push(name(c));
    }
    expect(twice).toEqual([]);
    expect(unproved).toEqual([]);
  });

  it('hides its culprit among the suspects, and everyone gets their turn', () => {
    const places = new Map<number, number>();
    for (const c of cases) {
      const at = c.content.suspects.findIndex((s) => s.id === c.content.culprit);
      places.set(at, (places.get(at) ?? 0) + 1);
    }
    for (const at of [0, 1, 2]) expect(places.get(at)! / cases.length).toBeGreaterThan(0.2);
    const names = new Set(cases.map((c) => c.content.culprit));
    expect(names.size).toBe(caseBank().people.length + caseBank().animals.length);
  });

  it('draws people whose names begin differently, since a person is drawn as an initial', () => {
    for (const c of cases.filter((x) => x.kind !== 'animals')) expect(new Set(c.content.suspects.map((s) => s.name[0])).size).toBe(c.content.suspects.length);
  });
});

/** The dialect of a made case, read off its first card: Soranî is written in the Arabic script. */
function dialectOf(c: MadeCase): 'kmr' | 'ckb' {
  return /\p{Script=Arabic}/u.test(c.content.evidence[0]!.ku) ? 'ckb' : 'kmr';
}

describe('counting lies', () => {
  it('follows a statement about another’s honesty', () => {
    const claims = [{ says: 'notMe' }, { says: 'itWas', of: 2 }, { says: 'itWasNot', of: 0 }, { says: 'tellsLies', of: 1 }] as const;
    // the first did it: the denial, the accusation and the defence are false, and the last is right that the second lies
    expect(liesIf(0, claims)).toBe(3);
    expect(liesIf(2, claims)).toBe(1);
  });
});

describe('capitals', () => {
  it('follow the language: a Turkish i keeps its dot', () => {
    expect(capital('inek avludaydı.', 'tr')).toBe('İnek avludaydı.');
    expect(capital('inek', 'en')).toBe('Inek');
    expect(capital('¿dónde?', 'es')).toBe('¿Dónde?');
  });
});

describe('what comes next', () => {
  const day = (n: number) => ({ lastSeenAt: new Date(Date.UTC(2026, 0, n)), recent: true });

  it('goes through a difficulty’s kinds from the gentlest up, then the one met longest ago', () => {
    for (const difficulty of GAME_DIFFICULTIES) {
      const seen = new Map<string, ReturnType<typeof day>>();
      const kinds: MadeKind[] = [];
      const incidents: string[] = [];
      for (let n = 1; n <= 10; n++) {
        const next = nextMade(difficulty, seen, drawFor(`${difficulty}:${n}`));
        kinds.push(next.kind);
        incidents.push(next.incident);
        seen.set(`${madeKey(next.kind, next.incident)}:accuse`, day(n));
        expect(lastMadeAt(difficulty, seen)).toBe(day(n).lastSeenAt.getTime());
      }
      const order = MADE_KINDS[difficulty] as readonly MadeKind[];
      expect(kinds).toEqual(Array.from({ length: 10 }, (_, i) => order[i % order.length]));
      // no story again until the others have been told
      expect(new Set(incidents.slice(0, 5)).size).toBe(5);
    }
  });

  it('is of its difficulty’s levels', () => {
    for (const difficulty of GAME_DIFFICULTIES) {
      for (const kind of MADE_KINDS[difficulty]) expect(DIFFICULTY_LEVELS[difficulty]).toContain(cases.find((c) => c.kind === kind)!.level);
    }
  });
});
