/**
 * Detective cases made on the spot, so a player who has solved every written one still has a new case.
 *
 * A case is a small logic puzzle in ordinary words (who was where, who was seen, who came first, how many lie) dressed
 * as an everyday mystery. Every sentence comes from one reviewed phrase bank (content/games/detective/case-maker.json)
 * that holds it in all the app's languages, so the Kurdish on a card and its meanings always say the same thing. The
 * server only chooses people, places, things and hours, by a seeded draw.
 *
 * Fair by construction: each kind places its facts so that they fit one suspect only, and the two kinds about liars try
 * statements until exactly one suspect makes the count right. The result is a plain case file, checked like a written
 * one, with guiding questions that teach the method and never name the culprit.
 *
 * Kinds climb with the difficulty: one clue for beginners, two clues or a false alibi in the middle, counting lies and
 * putting things in order at the top.
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { DETECTIVE_SUSPECT_ICONS, type CaseFileContent, type GameDialect, type GameDifficulty, type GameLevel, type Meanings } from '@kurda/shared';
import type { Draw } from './draw.js';
import { ofDay, type SeenItem } from './seen.js';

/** The languages of every row in the phrase bank, in the order the rows hold them. */
const LANGUAGES = ['ku', 'ckb', 'en', 'de', 'es', 'fr', 'nl', 'tr', 'ar', 'fa', 'sv'] as const;
const OWN: Readonly<Record<GameDialect, (typeof LANGUAGES)[number]>> = { kmr: 'ku', ckb: 'ckb' };

const PHRASES = [
  'was', 'iWas', 'iWasAtHour', 'nobodyWas', 'shut', 'opens', 'iSaw', 'someone', 'iSawSomeone', 'thatPerson', 'stillThere', 'gone', 'stayed', 'fromTo',
  'atHour', 'notMe', 'itWas', 'itWasNot', 'tellsTruth', 'tellsLies', 'oneLies', 'oneTrue', 'before', 'after', 'personWas', 'person', 'and',
] as const;
const QUESTIONS = [
  'whereThing', 'where', 'whoWasSeen', 'whatElse', 'whatOf', 'firstClueFits', 'says', 'thatDay', 'whenStill', 'whenGone', 'whenThere', 'whoWas', 'howManyLie',
  'ifItWas', 'whichPerson', 'whoFirst', 'whoLast', 'whenOpens',
] as const;
const REASONS = ['where', 'clue', 'alibi', 'seen', 'window', 'taste', 'count', 'order', 'hours', 'did'] as const;
const HINTS = ['where', 'trait', 'carried', 'pair', 'alibi', 'seen', 'window', 'taste', 'oneLies', 'order', 'hours'] as const;

const row = z.array(z.string().min(1)).length(LANGUAGES.length);
type Row = z.infer<typeof row>;
const rows = <K extends string>(names: readonly K[]) => z.strictObject(Object.fromEntries(names.map((n) => [n, row])) as Record<K, typeof row>);
const gender = z.enum(['m', 'f']);
/** A word's grammatical gender by language, where one of the phrases has to agree with it. */
const genders = z.partialRecord(z.enum(LANGUAGES), gender);

const bankSchema = z.strictObject({
  version: z.number().int(),
  languages: z.array(z.string()).refine((l) => l.join() === LANGUAGES.join(), 'the rows are in another order than the code reads'),
  /** `obl`: the name as Kurmancî bends it after a preposition and as the doer of a past deed */
  people: z.array(z.strictObject({ id: z.string(), g: gender, obl: z.string(), name: row, about: row })),
  animals: z.array(z.strictObject({ id: z.string(), icon: z.enum(DETECTIVE_SUSPECT_ICONS), g: genders, obl: z.string(), name: row, about: row })),
  places: z.array(
    z.strictObject({
      id: z.string(),
      /** places it could be part of or hold, never used beside it in one case */
      near: z.array(z.string()).default([]),
      animals: z.boolean().default(false),
      at: row,
      opens: z.strictObject({ g: genders, name: row }).optional(),
    }),
  ),
  /** `alt`: the colour in the other form its phrases need (a feminine or neuter thing, a Soranî ending) */
  colours: z.array(z.strictObject({ id: z.string(), say: row, alt: row })),
  worn: z.array(z.strictObject({ id: z.string(), with: row, has: row })),
  carried: z.array(z.strictObject({ id: z.string(), with: row, has: row })),
  hours: z.array(z.strictObject({ at: z.number().int(), say: row, from: z.strictObject({ tr: z.string() }), to: z.strictObject({ tr: z.string() }) })),
  ordinals: z.array(row).length(4),
  counts: z.array(row).length(4),
  incidents: z.array(
    z.strictObject({
      id: z.string(),
      /** an animal could have done it too */
      animals: z.boolean().default(false),
      g: genders,
      places: z.array(z.string()).min(1),
      thing: row,
      title: row,
      intro: row,
      did: row,
      likes: row.optional(),
      dislikes: row.optional(),
      end: row,
    }),
  ),
  phrases: rows(PHRASES),
  questions: rows(QUESTIONS),
  because: rows(REASONS),
  hints: rows(HINTS),
});
export type CaseBank = z.infer<typeof bankSchema>;
type Place = CaseBank['places'][number];
type Hour = CaseBank['hours'][number];
type Colour = CaseBank['colours'][number];
type Incident = CaseBank['incidents'][number];
type Mark = { with: Row; has: Row; colour?: Colour };

export const CASE_BANK_FILE = new URL('../../content/games/detective/case-maker.json', import.meta.url);

let loaded: CaseBank | null = null;
export function caseBank(): CaseBank {
  loaded ??= bankSchema.parse(JSON.parse(readFileSync(CASE_BANK_FILE, 'utf8')));
  return loaded;
}

/** The kinds of puzzle, each difficulty's from the gentlest up. */
export const MADE_KINDS = {
  beginner: ['where', 'animals', 'trait', 'carry'],
  intermediate: ['pair', 'alibi', 'window', 'taste', 'seen'],
  advanced: ['order', 'hours', 'liar', 'truthful'],
} as const satisfies Record<GameDifficulty, readonly string[]>;
export type MadeKind = (typeof MADE_KINDS)[GameDifficulty][number];

const LEVEL: Readonly<Record<MadeKind, GameLevel>> = {
  where: 1, animals: 1, trait: 2, carry: 2, pair: 3, alibi: 3, window: 3, taste: 3, seen: 3, order: 4, hours: 4, liar: 5, truthful: 5,
};

export interface MadeCase {
  kind: MadeKind;
  incident: string;
  level: GameLevel;
  content: CaseFileContent;
  /** the cards that settle who it was, for the accusation's correction */
  proof: string[];
}

// ---------- saying things in every language ----------

interface Suspect {
  id: string;
  icon?: CaseBank['animals'][number]['icon'];
  obl: string;
  name: Row;
  about: Row;
  g: (language: (typeof LANGUAGES)[number]) => 'm' | 'f';
}

interface Words {
  s?: Suspect;
  t?: Suspect;
  thing?: Incident;
  at?: Place;
  at2?: Place;
  opens?: Place;
  mark?: Mark;
  h?: Hour;
  from?: Hour;
  to?: Hour;
  n?: Row;
  taste?: Row;
  did?: Row;
}

/** A Turkish place phrase as the end of a sentence: pazarda, pazardaydı, and pazardaydım for the speaker. */
function turkishWas(at: string, me: boolean): string {
  const last = [...at].reverse().find((c) => 'aıoueiöü'.includes(c)) ?? 'a';
  return `${at}${'aıou'.includes(last) ? 'ydı' : 'ydi'}${me ? 'm' : ''}`;
}

/** A sentence's first letter as a capital, past any opening quote or question mark. */
export function capital(text: string, language: string): string {
  return text.replace(/\p{L}/u, (c) => c.toLocaleUpperCase(language === 'tr' ? 'tr' : 'en'));
}

/** One phrase with its words put in, in one language. `[m|f]` follows the suspect, `<m|f>` the thing or the place. */
function put(phrase: Row, i: number, w: Words): string {
  const language = LANGUAGES[i]!;
  const of = (r: Row | undefined): string => r?.[i] ?? '';
  const hour = (h: Hour | undefined, end?: 'from' | 'to'): string => (h && end && language === 'tr' ? h[end].tr : of(h?.say));
  const colour = (text: string): string => text.replaceAll('{C}', of(w.mark?.colour?.say)).replaceAll('{D}', of(w.mark?.colour?.alt));
  const at = of(w.at?.at);
  const values: Record<string, string> = {
    S: of(w.s?.name),
    O: language === 'ku' ? (w.s?.obl ?? '') : of(w.s?.name),
    T: of(w.t?.name),
    U: language === 'ku' ? (w.t?.obl ?? '') : of(w.t?.name),
    X: of(w.thing?.thing),
    P: of(w.opens?.opens?.name),
    at,
    at2: of(w.at2?.at),
    atWas: turkishWas(at, false),
    atIWas: turkishWas(at, true),
    with: colour(of(w.mark?.with)),
    h: hour(w.h),
    from: hour(w.from, 'from'),
    to: hour(w.to, 'to'),
    n: of(w.n),
    likes: of(w.taste),
    did: of(w.did),
  };
  const suspect = w.s?.g(language) ?? 'm';
  const other = (w.thing?.g ?? w.opens?.opens?.g)?.[language] ?? 'm';
  return colour(of(phrase).replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole))
    .replace(/\[([^\]|]*)\|([^\]|]*)\]/g, (_, m: string, f: string) => (suspect === 'f' ? f : m))
    .replace(/<([^>|]*)\|([^>|]*)>/g, (_, m: string, f: string) => (other === 'f' ? f : m));
}

/** One or more phrases as one text in every language, each phrase starting with a capital. */
function say(...parts: Array<[Row, Words?]>): Row {
  return LANGUAGES.map((language, i) => parts.map(([phrase, words]) => capital(put(phrase, i, words ?? {}), language)).join(' '));
}

const meaningsOf = (text: Row, without?: string): Meanings =>
  Object.fromEntries(LANGUAGES.flatMap((language, i) => (language === without ? [] : [[language, text[i]!]]))) as Meanings;

// ---------- building a case ----------

interface Card {
  id: string;
  kind: 'message' | 'statement' | 'note';
  text: Row;
  from?: string;
}
interface Step {
  ask: Row;
  /** the answers offered, the right one first: every round shuffles them (games/detective.ts) */
  options: Row[];
  cards: string[];
}
interface Puzzle {
  suspects: Suspect[];
  culprit: Suspect;
  cards: Card[];
  steps: Step[];
  proof: string[];
  because: Row;
  hint: (typeof HINTS)[number];
}

/** What a kind builds with: the bank, the draw, the mystery, and ways to pick people and places that fit together. */
class Maker {
  readonly p: CaseBank['phrases'];
  readonly q: CaseBank['questions'];
  readonly why: CaseBank['because'];

  constructor(
    readonly bank: CaseBank,
    readonly draw: Draw,
    readonly incident: Incident,
    private readonly own: number,
  ) {
    this.p = bank.phrases;
    this.q = bank.questions;
    this.why = bank.because;
  }

  /** People whose names begin differently: the board draws each as an initial. */
  people(n: number): Suspect[] {
    const out: Suspect[] = [];
    for (const { id, g, obl, name, about } of this.draw.order(this.bank.people)) {
      if (out.some((o) => o.name[this.own]![0] === name[this.own]![0])) continue;
      out.push({ id, obl, name, about, g: () => g });
      if (out.length === n) break;
    }
    return out;
  }

  animals(n: number): Suspect[] {
    return this.draw.sample(this.bank.animals, n).map(({ g, ...a }) => ({ ...a, g: (language) => g[language] ?? 'm' }));
  }

  /** A place the mystery can have happened in. */
  scene(fits: (p: Place) => boolean = () => true): Place {
    return this.draw.shuffle(this.bank.places.filter((p) => this.incident.places.includes(p.id) && fits(p)))[0]!;
  }

  /** `n` more places, none part of another or of those `taken`. */
  elsewhere(n: number, taken: Place[], fits: (p: Place) => boolean = () => true): Place[] {
    const out: Place[] = [];
    const apart = (a: Place, b: Place) => a.id !== b.id && !a.near.includes(b.id) && !b.near.includes(a.id);
    for (const p of this.draw.order(this.bank.places.filter(fits))) {
      if (out.length === n) break;
      if ([...taken, ...out].every((o) => apart(o, p))) out.push(p);
    }
    return out;
  }

  /** `n` ways to know someone by what they wear: one garment, another colour each. */
  colours(n: number): Mark[] {
    const garment = this.draw.sample(this.bank.worn, 1)[0]!;
    return this.draw.sample(this.bank.colours, n).map((colour) => ({ with: garment.with, has: garment.has, colour }));
  }

  hour(at: number): Hour {
    return this.bank.hours.find((h) => h.at === at)!;
  }

  /** A whole number from `low` to `high`. */
  between(low: number, high: number): number {
    return low + this.draw.below(high - low + 1);
  }

  /** The right answer first, then `n` wrong ones drawn from the rest. */
  options<T>(right: T, others: readonly T[], n: number): T[] {
    return [right, ...this.draw.sample(others.filter((o) => o !== right), n)];
  }

  names(s: Suspect): Row {
    return say([s.name]);
  }

  /** Which two it is, among pairs of the same four people. */
  pairs(a: Suspect, b: Suspect, c: Suspect, d: Suspect): Row[] {
    const pair = (s: Suspect, t: Suspect) => say([this.p.and, { s, t }]);
    return [pair(a, b), pair(c, d), this.draw.below(2) ? pair(a, c) : pair(b, d)];
  }
}

const thingCard = (m: Maker, at: Place): Card => ({ id: 'thing', kind: 'note', text: say([m.p.was, { s: asSubject(m.incident), at }]) });

/** The missing thing as the subject of "was". */
function asSubject(incident: Incident): Suspect {
  return { id: incident.id, obl: '', name: incident.thing, about: incident.thing, g: (language) => incident.g[language] ?? 'm' };
}

const whereThing = (m: Maker, at: Place, others: Place[]): Step => ({
  ask: say([m.q.whereThing, { thing: m.incident }]),
  options: [at, ...m.draw.sample(others, 2)].map((p) => say([p.at])),
  cards: ['thing'],
});

/** Everyone says or is said to have been somewhere, and one of them was where the thing was. */
function where(m: Maker, animals: boolean): Puzzle {
  const fits = (p: Place) => !animals || p.animals;
  const suspects = animals ? m.animals(3) : m.people(3);
  const culprit = suspects[0]!;
  const scene = m.scene(fits);
  const places = [scene, ...m.elsewhere(2, [scene], fits)];
  const cards = suspects.map((s, i): Card =>
    animals
      ? { id: `at-${s.id}`, kind: 'message', text: say([m.p.was, { s, at: places[i]! }]) }
      : { id: `at-${s.id}`, kind: 'statement', from: s.id, text: say([m.p.iWas, { at: places[i]! }]) },
  );
  return {
    suspects,
    culprit,
    cards: [thingCard(m, scene), ...m.draw.shuffle(cards)],
    steps: [
      whereThing(m, scene, places.slice(1)),
      ...m.draw.sample(suspects, 2).map((s): Step => ({
        ask: say([m.q.where, { s }]),
        options: m.options(places[suspects.indexOf(s)]!, places, 2).map((p) => say([p.at])),
        cards: [`at-${s.id}`],
      })),
    ],
    proof: ['thing', `at-${culprit.id}`],
    because: say([m.why.where, { s: culprit, thing: m.incident, at: scene }]),
    hint: 'where',
  };
}

/** Someone was seen by one mark, and only one suspect has it. */
function mark(m: Maker, marks: Mark[], hint: Puzzle['hint']): Puzzle {
  const suspects = m.people(3);
  const culprit = suspects[0]!;
  return {
    suspects,
    culprit,
    cards: [
      { id: 'seen', kind: 'message', text: say([m.p.iSawSomeone, { mark: marks[0]! }]) },
      ...m.draw.shuffle(suspects.map((s, i): Card => ({ id: `mark-${s.id}`, kind: 'note', text: say([marks[i]!.has, { s, mark: marks[i]! }]) }))),
    ],
    steps: [
      { ask: say([m.q.whoWasSeen]), options: marks.map((k) => say([m.p.someone, { mark: k }])), cards: ['seen'] },
      ...m.draw.sample(suspects, 2).map((s): Step => ({
        ask: say([m.q.whatOf, { s }]),
        options: m.options(marks[suspects.indexOf(s)]!, marks, 2).map((k) => say([k.has, { s, mark: k }])),
        cards: [`mark-${s.id}`],
      })),
    ],
    proof: ['seen', `mark-${culprit.id}`],
    because: say([m.why.clue, { s: culprit }]),
    hint,
  };
}

/** Two marks: each leaves two suspects, both leave one. */
function pair(m: Maker): Puzzle {
  const suspects = m.people(4);
  const [a, b, c, d] = suspects as [Suspect, Suspect, Suspect, Suspect];
  const worn = m.colours(3);
  const carried = m.draw.sample(m.bank.carried, 3);
  const marks = [[0, 0], [0, 1], [1, 0], [1, 1]] as const;
  return {
    suspects,
    culprit: a,
    cards: [
      { id: 'seen', kind: 'message', text: say([m.p.iSawSomeone, { mark: worn[0]! }]) },
      { id: 'seen-too', kind: 'message', text: say([m.p.thatPerson, { mark: carried[0]! }]) },
      ...m.draw.shuffle(
        suspects.map((s, i): Card => {
          const [x, y] = [worn[marks[i]![0]]!, carried[marks[i]![1]]!];
          return { id: `mark-${s.id}`, kind: 'note', text: say([x.has, { s, mark: x }], [y.has, { s, mark: y }]) };
        }),
      ),
    ],
    steps: [
      { ask: say([m.q.whoWasSeen]), options: worn.map((k) => say([m.p.someone, { mark: k }])), cards: ['seen'] },
      { ask: say([m.q.firstClueFits]), options: m.pairs(a, b, c, d), cards: ['seen', ...m.draw.shuffle([a, b]).map((s) => `mark-${s.id}`)] },
      { ask: say([m.q.whatElse]), options: carried.map((k) => say([m.p.thatPerson, { mark: k }])), cards: ['seen-too'] },
    ],
    proof: ['seen', 'seen-too', `mark-${a.id}`],
    because: say([m.why.clue, { s: a }]),
    hint: 'pair',
  };
}

const statement = (m: Maker, s: Suspect, at: Place): Card => ({ id: `says-${s.id}`, kind: 'statement', from: s.id, text: say([m.p.iWas, { at }]) });

const whatTheySay = (m: Maker, s: Suspect, at: Place, places: Place[]): Step => ({
  ask: say([m.q.says, { s }]),
  options: m.options(at, places, 2).map((p) => say([m.p.iWas, { at: p }])),
  cards: [`says-${s.id}`],
});

/** One of them claims to have been where nobody could be. */
function alibi(m: Maker): Puzzle {
  const suspects = m.people(4);
  const culprit = suspects[0]!;
  const shut = m.draw.below(2) === 0;
  const closed = m.elsewhere(1, [], (p) => (shut ? p.opens !== undefined : p.opens === undefined && p.id !== 'home'))[0]!;
  const places = [closed, ...m.elsewhere(3, [closed])];
  const fact = (p: Place): Row => (shut ? say([m.p.shut, { opens: p }]) : say([m.p.nobodyWas, { at: p }]));
  const like = m.bank.places.filter((p) => (shut ? p.opens !== undefined : p.opens === undefined && p.id !== 'home'));
  return {
    suspects,
    culprit,
    cards: [{ id: 'day', kind: 'note', text: fact(closed) }, ...m.draw.shuffle(suspects.map((s, i) => statement(m, s, places[i]!)))],
    steps: [
      { ask: say([m.q.thatDay]), options: m.options(closed, like, 2).map(fact), cards: ['day'] },
      ...m.draw.sample(suspects, 2).map((s) => whatTheySay(m, s, places[suspects.indexOf(s)]!, places)),
    ],
    proof: ['day', `says-${culprit.id}`],
    because: say([m.why.alibi, { s: culprit, at: closed }]),
    hint: 'alibi',
  };
}

/** Everyone was seen where they say, but for one. */
function seen(m: Maker): Puzzle {
  const suspects = m.people(4);
  const culprit = suspects[0]!;
  const scene = m.scene();
  const places = m.elsewhere(4, [scene]);
  const sights = suspects.map((s, i): Card => ({ id: `saw-${s.id}`, kind: 'message', text: say([m.p.iSaw, { s, at: i === 0 ? scene : places[i]! }]) }));
  const [first, second] = m.draw.sample(suspects, 2) as [Suspect, Suspect];
  const honest = m.draw.sample(suspects.slice(1).filter((s) => s !== first && s !== second), 1)[0]!;
  return {
    suspects,
    culprit,
    cards: [...m.draw.shuffle(suspects.map((s, i) => statement(m, s, places[i]!))), ...m.draw.shuffle(sights)],
    steps: [
      ...[first, second].map((s) => whatTheySay(m, s, places[suspects.indexOf(s)]!, places)),
      {
        ask: say([m.q.where, { s: honest }]),
        options: m.options(places[suspects.indexOf(honest)]!, places, 2).map((p) => say([p.at])),
        cards: [`says-${honest.id}`, `saw-${honest.id}`],
      },
    ],
    proof: [`says-${culprit.id}`, `saw-${culprit.id}`],
    because: say([m.why.seen, { s: culprit, at: scene, at2: places[0]! }]),
    hint: 'seen',
  };
}

/** The thing vanished between two hours, and one of them was there through both. */
function window(m: Maker): Puzzle {
  const suspects = m.people(4);
  const culprit = suspects[0]!;
  const still = m.between(6, 8);
  const gone = still + 1;
  const stays: Array<[number, number]> = [];
  for (let from = 4; from < 10; from++) for (let to = from + 1; to <= 10; to++) if (to < still || from > gone) stays.push([from, to]);
  const times: Array<[number, number]> = [[m.between(4, still - 1), m.between(gone + 1, 10)], ...m.draw.sample(stays, 3)];
  const span = (phrase: Row, [from, to]: [number, number], s?: Suspect): Row => say([phrase, { s, from: m.hour(from), to: m.hour(to) }]);
  const third = m.draw.sample(m.bank.hours.filter((h) => h.at !== still && h.at !== gone), 1)[0]!;
  const at = (h: number, other: number): Row[] => [m.hour(h), m.hour(other), third].map((x) => say([m.p.atHour, { h: x }]));
  const other = m.draw.sample(suspects.slice(1), 1)[0]!;
  return {
    suspects,
    culprit,
    cards: [
      { id: 'still', kind: 'note', text: say([m.p.stillThere, { thing: m.incident, h: m.hour(still) }]) },
      { id: 'gone', kind: 'note', text: say([m.p.gone, { thing: m.incident, h: m.hour(gone) }]) },
      ...m.draw.shuffle(suspects.map((s, i): Card => ({ id: `stay-${s.id}`, kind: 'message', text: span(m.p.stayed, times[i]!, s) }))),
    ],
    steps: [
      { ask: say([m.q.whenStill, { thing: m.incident }]), options: at(still, gone), cards: ['still'] },
      { ask: say([m.q.whenGone, { thing: m.incident }]), options: at(gone, still), cards: ['gone'] },
      {
        ask: say([m.q.whenThere, { s: other }]),
        options: m.options(times[suspects.indexOf(other)]!, times, 2).map((t) => span(m.p.fromTo, t)),
        cards: [`stay-${other.id}`],
      },
    ],
    proof: ['still', 'gone', `stay-${culprit.id}`],
    because: say([m.why.window, { s: culprit, thing: m.incident }]),
    hint: 'window',
  };
}

/** Two were there, and only one of them would have eaten it. */
function taste(m: Maker): Puzzle {
  const suspects = m.people(4);
  const [a, b, c, d] = suspects as [Suspect, Suspect, Suspect, Suspect];
  const scene = m.scene();
  const [far, further] = m.elsewhere(2, [scene]) as [Place, Place];
  const places = [scene, scene, far, further];
  const { likes, dislikes } = m.incident as { likes: Row; dislikes: Row };
  const tastes = [likes, dislikes, likes, m.draw.below(2) ? likes : dislikes];
  const about = (s: Suspect, t: Row): [Row, Words] => [LANGUAGES.map(() => '{S} {likes}.'), { s, taste: t }];
  const asked = m.draw.sample([b, c], 1)[0]!;
  const own = tastes[suspects.indexOf(asked)]!;
  return {
    suspects,
    culprit: a,
    cards: [
      thingCard(m, scene),
      ...m.draw.shuffle(suspects.map((s, i): Card => ({ id: `note-${s.id}`, kind: 'note', text: say([m.p.was, { s, at: places[i]! }], about(s, tastes[i]!)) }))),
    ],
    steps: [
      whereThing(m, scene, m.elsewhere(3, [scene])),
      { ask: say([m.q.whoWas, { at: scene }]), options: m.pairs(a, b, c, d), cards: m.draw.shuffle([a, b]).map((s) => `note-${s.id}`) },
      { ask: say([m.q.whatOf, { s: asked }]), options: [own, own === likes ? dislikes : likes].map((t) => say(about(asked, t))), cards: [`note-${asked.id}`] },
    ],
    proof: ['thing', `note-${a.id}`, `note-${b.id}`],
    because: say([m.why.taste, { s: a, taste: likes }]),
    hint: 'taste',
  };
}

/** They came one after another, and it was the second, or the last. */
function order(m: Maker): Puzzle {
  const suspects = m.people(4);
  const place = m.draw.below(4);
  const culprit = suspects[place]!;
  const came = [0, 1, 2].map((i): Card => {
    const [s, t] = [suspects[i]!, suspects[i + 1]!];
    return { id: `came-${i + 1}`, kind: 'message', text: m.draw.below(2) ? say([m.p.before, { s, t }]) : say([m.p.after, { s: t, t: s }]) };
  });
  const all = came.map((c) => c.id);
  const who = (ask: Row, s: Suspect): Step => ({ ask: say([ask]), options: m.options(s, suspects, 3).map((o) => m.names(o)), cards: all });
  return {
    suspects,
    culprit,
    cards: [{ id: 'which', kind: 'note', text: say([m.p.personWas, { n: m.bank.ordinals[place]! }]) }, ...m.draw.shuffle(came)],
    steps: [
      { ask: say([m.q.whichPerson]), options: m.options(m.bank.ordinals[place]!, m.bank.ordinals, 3).map((n) => say([m.p.person, { n }])), cards: ['which'] },
      ...(place === 0 ? [] : [who(m.q.whoFirst, suspects[0]!)]),
      ...(place === 3 ? [] : [who(m.q.whoLast, suspects[3]!)]),
    ],
    proof: ['which', ...all],
    because: say([m.why.order, { s: culprit, n: m.bank.ordinals[place]! }]),
    hint: 'order',
  };
}

/** One of them claims to have been somewhere before it opened. */
function hours(m: Maker): Puzzle {
  const suspects = m.people(4);
  const culprit = suspects[0]!;
  const places = m.draw.shuffle(m.bank.places.filter((p) => p.opens));
  const opening = places.map(() => m.between(7, 9));
  const claimed = opening.map((o, i) => (i === 0 ? m.between(5, o - 1) : m.between(o + 1, 10)));
  const claim = (i: number, h: number): Row => say([m.p.iWasAtHour, { at: places[i]!, h: m.hour(h) }]);
  const otherHours = (h: number): Hour[] => m.options(m.hour(h), m.bank.hours.filter((x) => x.at >= 5), 2);
  const [first, second] = m.draw.sample([0, 1, 2, 3], 2) as [number, number];
  const opens = (i: number): Step => ({
    ask: say([m.q.whenOpens, { opens: places[i]! }]),
    options: otherHours(opening[i]!).map((h) => say([m.p.atHour, { h }])),
    cards: [`opens-${places[i]!.id}`],
  });
  return {
    suspects,
    culprit,
    cards: [
      ...m.draw.shuffle(suspects.map((s, i): Card => ({ id: `says-${s.id}`, kind: 'statement', from: s.id, text: claim(i, claimed[i]!) }))),
      ...m.draw.shuffle(places.map((p, i): Card => ({ id: `opens-${p.id}`, kind: 'note', text: say([m.p.opens, { opens: p, h: m.hour(opening[i]!) }]) }))),
    ],
    steps: [
      opens(first),
      {
        ask: say([m.q.says, { s: suspects[first]! }]),
        options: otherHours(claimed[first]!).map((h) => claim(first, h.at)),
        cards: [`says-${suspects[first]!.id}`],
      },
      opens(second),
    ],
    proof: [`says-${culprit.id}`, `opens-${places[0]!.id}`],
    because: say([m.why.hours, { s: culprit, opens: places[0]! }]),
    hint: 'hours',
  };
}

type Claim = { says: 'notMe' } | { says: 'itWas' | 'itWasNot' | 'tellsTruth' | 'tellsLies'; of: number };

/** How many of the four lie if suspect `who` did it. */
export function liesIf(who: number, claims: readonly Claim[]): number {
  const plain = (c: Claim, i: number): boolean => (c.says === 'notMe' ? who !== i : c.says === 'itWas' ? who === c.of : who !== (c as { of: number }).of);
  const about = (c: Claim): c is Extract<Claim, { of: number }> => c.says === 'tellsTruth' || c.says === 'tellsLies';
  const holds = claims.map((c, i) => (about(c) ? plain(claims[c.of]!, c.of) === (c.says === 'tellsTruth') : plain(c, i)));
  return holds.filter((h) => !h).length;
}

/** Four statements that make the count of lies right for one suspect only, and worth trying for at least two others. */
function claimsFor(m: Maker, lies: number): { claims: Claim[]; culprit: number } {
  for (let tries = 0; tries < 2000; tries++) {
    // at most one speaks about another's honesty, and that other one about the deed itself
    const judge = m.draw.below(3) === 0 ? -1 : m.draw.below(4);
    const claims = [0, 1, 2, 3].map((i): Claim => {
      const of = (i + 1 + m.draw.below(3)) % 4;
      if (i === judge) return { says: m.draw.below(2) ? 'tellsTruth' : 'tellsLies', of };
      const kind = m.draw.below(5);
      return kind < 2 ? { says: 'notMe' } : { says: kind < 4 ? 'itWas' : 'itWasNot', of };
    });
    const said = claims.map((c) => (c.says === 'notMe' ? c.says : `${c.says}:${c.of}`));
    if (said.filter((s) => s === 'notMe').length > 2 || new Set(said).size < 3) continue;
    const counts = claims.map((_, i) => liesIf(i, claims));
    if (counts.filter((n) => n === lies).length === 1 && counts.filter((n) => n !== lies && n > 0).length >= 2) return { claims, culprit: counts.indexOf(lies) };
  }
  throw new Error(`no statements found with ${lies} lies`);
}

/** Each says something, and only so many of them lie. */
function liars(m: Maker, lies: 1 | 3): Puzzle {
  const suspects = m.people(4);
  const { claims, culprit } = claimsFor(m, lies);
  const said = suspects.map((s, i): Card => {
    const c = claims[i]!;
    return { id: `says-${s.id}`, kind: 'statement', from: s.id, text: say([m.p[c.says], c.says === 'notMe' ? {} : { s: suspects[c.of]! }]) };
  });
  const all = said.map((c) => c.id);
  const count = (n: number): Row => m.bank.counts[n - 1]!;
  const worthTrying = [0, 1, 2, 3].filter((i) => i !== culprit && liesIf(i, claims) > 0);
  return {
    suspects,
    culprit: suspects[culprit]!,
    cards: [{ id: 'rule', kind: 'note', text: say([lies === 1 ? m.p.oneLies : m.p.oneTrue]) }, ...said],
    steps: [
      { ask: say([m.q.howManyLie]), options: m.options(count(lies), m.bank.counts, 2), cards: ['rule'] },
      ...m.draw.sample(worthTrying, 2).map((i): Step => {
        const right = count(liesIf(i, claims));
        // the count that would make them guilty is always among the answers
        const rest = m.bank.counts.filter((c) => c !== right && c !== count(lies));
        return { ask: say([m.q.ifItWas, { s: suspects[i]! }]), options: [right, count(lies), ...m.draw.sample(rest, 1)], cards: all };
      }),
    ],
    proof: ['rule', ...all],
    because: say([m.why.count, { s: suspects[culprit]! }]),
    hint: 'oneLies',
  };
}

const BUILD: Readonly<Record<MadeKind, (m: Maker) => Puzzle>> = {
  where: (m) => where(m, false),
  animals: (m) => where(m, true),
  trait: (m) => mark(m, m.colours(3), 'trait'),
  carry: (m) => mark(m, m.draw.sample(m.bank.carried, 3), 'carried'),
  pair,
  alibi,
  window,
  taste,
  seen,
  order,
  hours,
  liar: (m) => liars(m, 1),
  truthful: (m) => liars(m, 3),
};

/** The mysteries a kind can be told with: an animal needs something it would eat, a matter of taste something to taste. */
export function incidentsFor(kind: MadeKind, bank: CaseBank = caseBank()): string[] {
  return bank.incidents.filter((i) => (kind === 'animals' ? i.animals : kind === 'taste' ? i.likes && i.dislikes : true)).map((i) => i.id);
}

export function makeCase(dialect: GameDialect, kind: MadeKind, incidentId: string, draw: Draw, bank: CaseBank = caseBank()): MadeCase {
  const incident = bank.incidents.find((i) => i.id === incidentId)!;
  const own = LANGUAGES.indexOf(OWN[dialect]);
  const m = new Maker(bank, draw, incident, own);
  const puzzle = BUILD[kind](m);
  const { culprit } = puzzle;
  const did: Row = m.why.did;
  const content: CaseFileContent = {
    title: meaningsOf(incident.title),
    intro: meaningsOf(incident.intro),
    // each kind lists its culprit where its rule needs them, so the board gets an order of its own
    suspects: draw.shuffle(puzzle.suspects).map((s) => ({
      id: s.id,
      name: capital(s.name[own]!, OWN[dialect]),
      about: meaningsOf(s.about),
      ...(s.icon ? { icon: s.icon } : {}),
    })),
    evidence: puzzle.cards.map((c) => ({
      id: c.id,
      kind: c.kind,
      ku: c.text[own]!,
      meanings: meaningsOf(c.text, OWN[dialect]),
      ...(c.from ? { from: c.from } : {}),
    })),
    steps: puzzle.steps.map((s) => ({ prompt: meaningsOf(s.ask), options: s.options.map((o) => meaningsOf(o)), correctIndex: 0, evidence: s.cards })),
    culprit: culprit.id,
    solution: meaningsOf(LANGUAGES.map((_, i) => `${puzzle.because[i]!} ${say([did, { s: culprit, did: incident.did }])[i]!} ${incident.end[i]!}`)),
    hints: [meaningsOf(bank.hints[puzzle.hint])],
  };
  return { kind, incident: incident.id, level: LEVEL[kind], content, proof: puzzle.proof };
}

// ---------- which one next ----------

const PREFIX = 'made';
/** What a made case's items are remembered under: its kind and its mystery, so both take turns and the memory stays small. */
export const madeKey = (kind: MadeKind, incident: string): string => `${PREFIX}:${kind}:${incident}`;

/** When a player last met each kind and each mystery of the made cases, from what the game remembers of them. */
function lastMet(seen: ReadonlyMap<string, SeenItem>): { kinds: Map<string, number>; incidents: Map<string, number> } {
  const kinds = new Map<string, number>();
  const incidents = new Map<string, number>();
  for (const [key, item] of seen) {
    const [prefix, kind, incident] = key.split(':');
    if (prefix !== PREFIX || !kind || !incident) continue;
    const at = item.lastSeenAt.getTime();
    kinds.set(kind, Math.max(kinds.get(kind) ?? 0, at));
    incidents.set(incident, Math.max(incidents.get(incident) ?? 0, at));
  }
  return { kinds, incidents };
}

/** When the player last met a made case of this difficulty; 0 when never. */
export function lastMadeAt(difficulty: GameDifficulty, seen: ReadonlyMap<string, SeenItem>): number {
  const { kinds } = lastMet(seen);
  return Math.max(0, ...MADE_KINDS[difficulty].map((k) => kinds.get(k) ?? 0));
}

/** The kind and mystery of a day's shared case: the kinds of a difficulty in turn, and each kind's mysteries in turn. */
export function madeOfDay(difficulty: GameDifficulty, turn: number): { kind: MadeKind; incident: string } {
  const kinds: readonly MadeKind[] = MADE_KINDS[difficulty];
  const kind = kinds[turn % kinds.length]!;
  const [incident] = ofDay(incidentsFor(kind).map((key) => ({ key })), Math.floor(turn / kinds.length), 1, `made-case:${kind}`);
  return { kind, incident: incident!.key };
}

/** The next kind and mystery: the kind met longest ago (new ones from the gentlest up), then the mystery met longest ago. */
export function nextMade(difficulty: GameDifficulty, seen: ReadonlyMap<string, SeenItem>, draw: Draw): { kind: MadeKind; incident: string } {
  const met = lastMet(seen);
  const kinds: readonly MadeKind[] = MADE_KINDS[difficulty];
  const kind = [...kinds].sort((a, b) => (met.kinds.get(a) ?? 0) - (met.kinds.get(b) ?? 0))[0]!;
  const incident = draw.shuffle(incidentsFor(kind)).sort((a, b) => (met.incidents.get(a) ?? 0) - (met.incidents.get(b) ?? 0))[0]!;
  return { kind, incident };
}
