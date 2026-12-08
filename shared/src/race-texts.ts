/**
 * The typing race's own texts, drawn from what Hevalo already teaches: its stories cut into passages at sentence ends
 * in the race's three lengths, the road's lesson sentences and dialogues gathered into texts, and the proverbs and
 * riddles. Every text is in the form the race compares (`normalizeTyping`), typeable on its variety's keyboard and key
 * bar, written in that variety's script alone, and unlike any other text of its length.
 *
 * Pure and deterministic: the API seeds these on every start (game/race-texts-seed.ts) and each keeps its key from one
 * start to the next, so a text is found again rather than added twice.
 */
import { findUntypeable, normalizeTyping, scriptDialect, typingLanguage, type RaceLength, type TypingDialect, type TypingLanguage } from './typing.js';

/** What a built-in text was drawn from; an admin's own texts have none. */
export const RACE_TEXT_SOURCES = ['story', 'lesson', 'proverb', 'riddle'] as const;
export type RaceTextSource = (typeof RACE_TEXT_SOURCES)[number];

/** Where a stored text came from, read off its source key (`story:…`); null for a text an admin wrote. */
export function raceTextSource(key: string | null | undefined): RaceTextSource | null {
  const kind = key?.split(':', 1)[0];
  return (RACE_TEXT_SOURCES as readonly string[]).includes(kind ?? '') ? (kind as RaceTextSource) : null;
}

export interface BuiltInRaceText {
  /**
   * Where it came from and a short hash of its words: `story:<slug>:<variety>:<hash>`, `lesson:…`, `proverb:…`,
   * `riddle:…`. The same words keep the same key from one start to the next; changed words are a new text.
   */
  key: string;
  source: RaceTextSource;
  /** the story's or lesson's name, or the proverb itself; in the text's variety where one exists */
  title: string;
  /** normalised, as the race compares it */
  body: string;
  language: TypingLanguage;
  difficulty: RaceLength;
}

/** The characters each length's passages are cut to, after normalising. */
export const RACE_TEXT_BANDS: Readonly<Record<RaceLength, { min: number; max: number }>> = {
  1: { min: 40, max: 120 },
  2: { min: 120, max: 300 },
  3: { min: 300, max: 600 },
};

/** The shortest text anyone races (the table's own floor): a proverb may be shorter than a short passage. */
const FLOOR = 20;

// What the extractor reads: the shapes of the content files, as far as it needs them.

export interface RaceStoryInput {
  slug: string;
  /** 'kurmanci' or 'sorani' */
  dialect: string;
  title: string;
  body: string;
  /** whole tellings in other languages, keyed by locale (`ku`, `ckb`, …) */
  translations?: Readonly<Record<string, unknown>>;
  metaTranslations?: Readonly<Record<string, { title?: string } | undefined>>;
}

export interface RaceLessonExercise {
  type: string;
  payload: unknown;
}

export interface RaceLessonUnit {
  position: number;
  titleKu: string;
  titleEn: string;
  skills: ReadonlyArray<{
    position: number;
    titleKu: string;
    titleEn: string;
    lessons: ReadonlyArray<{ key: string; titleKu: string; titleEn: string; exercises: readonly RaceLessonExercise[] }>;
  }>;
}

interface Retold {
  translation?: string;
  example?: string;
  question?: string;
}

export interface RaceProverbInput {
  slug: string;
  /** 'kmr' or 'ckb' */
  dialect: string;
  text: string;
  /** the proverb in use, in its own variety despite the name */
  exampleKu?: string | null;
  translations?: Readonly<Record<string, Retold | undefined>>;
}

export interface RaceRiddleInput {
  slug: string;
  dialect: string;
  question: string;
  translations?: Readonly<Record<string, Retold | undefined>>;
}

export interface RaceTextInputs {
  stories: readonly RaceStoryInput[];
  /** the Kurmanji Road's units */
  units: readonly RaceLessonUnit[];
  /** the road's Soranî strings, English to Soranî (content/lessons/road/i18n/ckb.json `strings`) */
  sorani: Readonly<Record<string, string>>;
  proverbs: readonly RaceProverbInput[];
  riddles: readonly RaceRiddleInput[];
  /** stories told natively in both varieties: their translations are left out, since the other telling is in already */
  bothVarieties?: ReadonlySet<string>;
}

const DIALECTS: readonly TypingDialect[] = ['kurmanci', 'sorani'];
const code = (d: TypingDialect): 'kmr' | 'ckb' => (d === 'sorani' ? 'ckb' : 'kmr');
/** The locale a whole telling in this variety is filed under in a story's translations. */
const locale = (d: TypingDialect): 'ku' | 'ckb' => (d === 'sorani' ? 'ckb' : 'ku');
const dialectOf = (v: string): TypingDialect => (v === 'sorani' || v === 'ckb' ? 'sorani' : 'kurmanci');

// Sentences.

const END = /[.!?…؟]/;
const OPENING = new Set(['“', '«']);
const CLOSING = new Set(['”', '»']);
const LOWER_LATIN = /^[a-zçêîşû]/;

/**
 * A paragraph's sentences, cut after a full stop, question or exclamation mark (and any closing quote) followed by a
 * space. Never inside a quotation, so a quote of two sentences stays whole and no text has a quote left open; and not
 * before a word in lower case, which carries the sentence on ("Silav!" dibêje Hamo.).
 */
export function raceSentences(paragraph: string): string[] {
  const p = paragraph.replace(/\s+/g, ' ').trim();
  const out: string[] = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < p.length; i++) {
    const c = p[i]!;
    if (OPENING.has(c)) depth++;
    else if (CLOSING.has(c)) depth = Math.max(0, depth - 1);
    else if (c === '"') depth = depth > 0 ? depth - 1 : depth + 1;
    if (!END.test(c)) continue;
    let j = i;
    while (j + 1 < p.length && (END.test(p[j + 1]!) || CLOSING.has(p[j + 1]!) || p[j + 1] === '"')) {
      const q = p[j + 1]!;
      if (CLOSING.has(q)) depth = Math.max(0, depth - 1);
      else if (q === '"') depth = depth > 0 ? depth - 1 : depth + 1;
      j++;
    }
    i = j;
    if (depth > 0 || (j + 1 < p.length && p[j + 1] !== ' ')) continue;
    const next = p.slice(j + 2);
    if (LOWER_LATIN.test(next) || next.startsWith('-') || next.startsWith('—')) continue;
    out.push(p.slice(start, j + 1).trim());
    start = j + 2;
  }
  const rest = p.slice(start).trim();
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/**
 * A story's paragraphs as sentences, headings (`## …`) left out. A paragraph ending in a colon is read with the next,
 * since what it introduces ("…û digot:" and then the words said) belongs to it.
 */
function storySentences(body: string): string[][] {
  const paragraphs: string[] = [];
  for (const para of body.split(/\n\s*\n/)) {
    const text = para.split('\n').filter((line) => !line.trim().startsWith('#')).join(' ').trim();
    if (!text) continue;
    const last = paragraphs[paragraphs.length - 1];
    if (last?.endsWith(':')) paragraphs[paragraphs.length - 1] = `${last} ${text}`;
    else paragraphs.push(text);
  }
  return paragraphs.map(raceSentences);
}

/**
 * Sentences packed into passages of one length, in order and never overlapping: each grows to about the middle of its
 * band and ends at a paragraph's end where it can. A sentence longer than the band is passed over, and what is left at
 * the end joins the passage before it if that still fits.
 */
function pack(paragraphs: readonly string[][], band: { min: number; max: number }): string[] {
  const target = (band.min + band.max) / 2;
  const out: string[] = [];
  let cur: string[] = [];
  const size = (parts: readonly string[]): number => parts.join(' ').length;
  const flush = (): void => {
    if (cur.length > 0 && size(cur) >= band.min) out.push(cur.join(' '));
    else if (cur.length > 0 && out.length > 0 && size([out[out.length - 1]!, ...cur]) <= band.max) out[out.length - 1] = [out[out.length - 1]!, ...cur].join(' ');
    cur = [];
  };
  for (const para of paragraphs) {
    for (const sentence of para) {
      if (sentence.length > band.max) {
        flush();
        continue;
      }
      if (size([...cur, sentence]) > band.max) flush();
      cur.push(sentence);
      if (size(cur) >= target) flush();
    }
    if (size(cur) >= band.min) flush();
  }
  flush();
  return out;
}

// Checks.

const MARKUP = /[{}<>[\]#*_=|\\@~^`]|https?:/;
const ARABIC_LETTER = /[؀-ۿ]/;
const LATIN_LETTER = /[A-Za-zÀ-ɏ]/;

/** The text as the race would hand it out, or null when it cannot be raced in this variety. */
export function raceReady(text: string, dialect: TypingDialect): string | null {
  const body = normalizeTyping(text, dialect);
  if (body.length < FLOOR || body.length > 2000 || MARKUP.test(body)) return null;
  // one script only: switching keyboards mid-race is not a race
  if (dialect === 'sorani' ? LATIN_LETTER.test(body) : ARABIC_LETTER.test(body)) return null;
  if (scriptDialect(body) !== dialect) return null;
  if (findUntypeable(body, dialect).length > 0) return null;
  // a quotation left open or closed twice reads as a mistake
  if ((body.match(/"/g)?.length ?? 0) % 2 !== 0) return null;
  return body;
}

/** The length a finished text races at: by its size, whatever band it was cut for. */
export function raceLengthOf(body: string): RaceLength {
  return body.length <= RACE_TEXT_BANDS[1].max ? 1 : body.length <= RACE_TEXT_BANDS[2].max ? 2 : 3;
}

/** A sentence's words, folded for comparing: lower case, no accents, no punctuation. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / (a.size + b.size - shared);
}

/** How alike two texts of the same length may be before the later one is dropped as a near copy. */
const NEAR = 0.8;

// The texts.

interface Draft {
  /** where it came from: the key without its hash */
  origin: string;
  source: RaceTextSource;
  title: string;
  text: string;
  dialect: TypingDialect;
  /** the length it was cut for; a text that ends up another size races at that size */
  length?: RaceLength;
}

function storyDrafts(inputs: RaceTextInputs): Draft[] {
  const out: Draft[] = [];
  for (const story of inputs.stories) {
    const own = dialectOf(story.dialect);
    const tellings: Array<{ dialect: TypingDialect; title: string; body: string }> = [{ dialect: own, title: story.title, body: story.body }];
    const other: TypingDialect = own === 'sorani' ? 'kurmanci' : 'sorani';
    const retold = story.translations?.[locale(other)];
    if (typeof retold === 'string' && retold.trim() && !inputs.bothVarieties?.has(story.slug)) {
      tellings.push({ dialect: other, title: story.metaTranslations?.[locale(other)]?.title ?? soraniTitle(inputs, story.title, other), body: retold });
    }
    for (const telling of tellings) {
      const paragraphs = storySentences(telling.body);
      for (const length of [1, 2, 3] as const) {
        pack(paragraphs, RACE_TEXT_BANDS[length]).forEach((text) =>
          out.push({ origin: `story:${story.slug}:${code(telling.dialect)}`, source: 'story', title: telling.title, text, dialect: telling.dialect, length }),
        );
      }
    }
  }
  return out;
}

/** A road story's title in Soranî: the lesson it is named after, put into Soranî; else its own. */
function soraniTitle(inputs: RaceTextInputs, title: string, dialect: TypingDialect): string {
  if (dialect !== 'sorani') return title;
  for (const unit of inputs.units) {
    for (const skill of unit.skills) {
      const lesson = skill.lessons.find((l) => l.titleKu === title);
      const named = lesson && inputs.sorani[lesson.titleEn];
      if (named) return named;
    }
  }
  return title;
}

interface Line {
  ku: string;
  en: string | null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const first = (v: unknown): string | null => (Array.isArray(v) ? str(v[0]) : null);
const chosen = (p: Record<string, unknown>): string | null => (Array.isArray(p.options) && typeof p.correctIndex === 'number' ? str(p.options[p.correctIndex]) : null);

/** The Kurmancî sentences an exercise teaches, each with its English where the exercise has one. */
function linesOf(ex: RaceLessonExercise): Line[] {
  const p = ex.payload;
  if (!isObject(p)) return [];
  const one = (ku: string | null, en: string | null): Line[] => (ku ? [{ ku, en }] : []);
  switch (ex.type) {
    case 'translate':
      return p.ask === 'to-kurdish' ? one(first(p.accepted), str(p.prompt)) : one(str(p.say) ?? str(p.prompt), first(p.accepted));
    case 'writing':
      return p.ask === 'to-kurdish' ? one(first(p.accepted), str(p.prompt)) : [];
    case 'multiple_choice':
      if (p.ask === 'meaning') return one(str(p.say), chosen(p));
      if (p.ask === 'choose-kurdish') return one(chosen(p), str(p.prompt));
      if (p.ask === 'missing') return one(str(p.say), null);
      return [];
    case 'speaking':
      return one(str(p.reference), null);
    case 'listening':
      return one(first(p.accepted), null);
    case 'match_pairs':
      return Array.isArray(p.pairs) ? p.pairs.flatMap((pair) => (isObject(pair) ? one(str(pair.left), str(pair.right)) : [])) : [];
    default:
      return [];
  }
}

/** A line that is a sentence worth typing: two words or more, ending as a sentence ends. */
const isSentence = (s: string): boolean => /[.!?؟]["”»]?$/.test(s.trim()) && s.trim().split(/\s+/).length >= 2;

function lessonDrafts(inputs: RaceTextInputs): Draft[] {
  const out: Draft[] = [];
  // a drill sentence comes back lesson after lesson; it is typed once, where it first appears
  const seen: Record<TypingDialect, Set<string>> = { kurmanci: new Set(), sorani: new Set() };
  const fresh = (dialect: TypingDialect, s: string): boolean => {
    const key = words(s).join(' ');
    if (!key || seen[dialect].has(key)) return false;
    seen[dialect].add(key);
    return true;
  };
  for (const unit of inputs.units) {
    for (const skill of unit.skills) {
      const skillKey = `u${String(unit.position).padStart(2, '0')}s${skill.position}`;
      const sentences: Record<TypingDialect, string[]> = { kurmanci: [], sorani: [] };
      for (const lesson of skill.lessons) {
        for (const ex of lesson.exercises) {
          if (ex.type === 'conversation' && isObject(ex.payload)) {
            out.push(...conversationDrafts(inputs, ex.payload, lesson.titleEn));
            continue;
          }
          for (const line of linesOf(ex)) {
            const so = line.en ? inputs.sorani[line.en] : undefined;
            for (const [dialect, said] of [['kurmanci', line.ku], ['sorani', so]] as const) {
              if (!said || !isSentence(said)) continue;
              // a line of two sentences ("Ez Hamo me. Tu çawa yî?") adds only those not typed yet
              for (const s of raceSentences(said)) {
                const before = sentences[dialect][sentences[dialect].length - 1];
                // nor one the sentence before already says ("Hevalo, tu çawa yî?" then "Tu çawa yî?")
                if (before && words(before).join(' ').includes(words(s).join(' '))) continue;
                if (isSentence(s) && fresh(dialect, s)) sentences[dialect].push(s);
              }
            }
          }
        }
      }
      for (const dialect of DIALECTS) {
        const title = dialect === 'sorani' ? (inputs.sorani[skill.titleEn] ?? inputs.sorani[unit.titleEn] ?? skill.titleKu) : skill.titleKu;
        pack([sentences[dialect]], RACE_TEXT_BANDS[1]).forEach((text) =>
          out.push({ origin: `lesson:${skillKey}:${code(dialect)}`, source: 'lesson', title, text, dialect, length: 1 }),
        );
      }
    }
  }
  return out;
}

/** A lesson's dialogue as one text in each variety: its lines in order, a line said twice running typed once. */
function conversationDrafts(inputs: RaceTextInputs, payload: Record<string, unknown>, lessonEn: string): Draft[] {
  const id = str(payload.id);
  const lines = Array.isArray(payload.lines) ? payload.lines.filter(isObject) : [];
  if (!id || lines.length < 2) return [];
  const out: Draft[] = [];
  const kurmanci = lines.map((l) => str(l.text)).filter((t): t is string => t !== null);
  const sorani = lines.map((l) => (str(l.en) ? inputs.sorani[str(l.en)!] : undefined));
  const joined = (parts: readonly string[]): string => parts.filter((t, i) => i === 0 || t !== parts[i - 1]).join(' ');
  if (kurmanci.length === lines.length) out.push({ origin: `lesson:${id}:kmr`, source: 'lesson', title: str(payload.title) ?? lessonEn, text: joined(kurmanci), dialect: 'kurmanci' });
  // in Soranî only when every line has its Soranî, so no line is missing from the dialogue
  if (sorani.every((t): t is string => typeof t === 'string' && t.trim() !== '')) {
    out.push({ origin: `lesson:${id}:ckb`, source: 'lesson', title: inputs.sorani[lessonEn] ?? str(payload.title) ?? lessonEn, text: joined(sorani), dialect: 'sorani' });
  }
  return out;
}

/** The proverbs and riddles in each variety: each in its own, and in the other where the file retells it. */
function loreDrafts(inputs: RaceTextInputs): Draft[] {
  const out: Draft[] = [];
  const proverbTitle: Record<TypingDialect, string> = { kurmanci: 'Gotinên pêşiyan', sorani: 'پەندی پێشینان' };
  for (const p of inputs.proverbs) {
    const own = dialectOf(p.dialect);
    const other: TypingDialect = own === 'sorani' ? 'kurmanci' : 'sorani';
    const retold = p.translations?.[locale(other)];
    const versions: Array<{ dialect: TypingDialect; text: string | null; example: string | null }> = [
      { dialect: own, text: str(p.text), example: str(p.exampleKu) },
      { dialect: other, text: str(retold?.translation), example: str(retold?.example) },
    ];
    for (const v of versions) {
      if (!v.text) continue;
      out.push({ origin: `proverb:${p.slug}:${code(v.dialect)}`, source: 'proverb', title: proverbTitle[v.dialect], text: v.text, dialect: v.dialect, length: 1 });
      // the proverb in use: a few lines of a story that end on it
      if (v.example) out.push({ origin: `proverb:${p.slug}:${code(v.dialect)}:example`, source: 'proverb', title: v.text, text: v.example, dialect: v.dialect });
    }
  }
  const riddleTitle: Record<TypingDialect, string> = { kurmanci: 'Mamik', sorani: 'مەتەڵ' };
  for (const r of inputs.riddles) {
    const own = dialectOf(r.dialect);
    const other: TypingDialect = own === 'sorani' ? 'kurmanci' : 'sorani';
    const versions: Array<[TypingDialect, string | null]> = [
      [own, str(r.question)],
      [other, str(r.translations?.[locale(other)]?.question)],
    ];
    for (const [dialect, text] of versions) {
      if (text) out.push({ origin: `riddle:${r.slug}:${code(dialect)}`, source: 'riddle', title: riddleTitle[dialect], text, dialect });
    }
  }
  return out;
}

/** A short, fixed hash of a text (32-bit FNV-1a, in hex), so a key changes when the words do. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Every built-in race text, in a fixed order: stories, then lessons, then proverbs and riddles. A text that cannot be
 * raced in its variety (`raceReady`) is left out, and so is one too like an earlier text of the same variety and length;
 * keys are unique.
 */
export function raceTextsFrom(inputs: RaceTextInputs): BuiltInRaceText[] {
  const out: BuiltInRaceText[] = [];
  const kept = new Map<string, Array<ReadonlySet<string>>>();
  const keys = new Set<string>();
  for (const d of [...storyDrafts(inputs), ...lessonDrafts(inputs), ...loreDrafts(inputs)]) {
    const body = raceReady(d.text, d.dialect);
    if (!body) continue;
    const key = `${d.origin}:${hash(body)}`;
    if (keys.has(key)) continue;
    const difficulty = d.length && body.length <= RACE_TEXT_BANDS[d.length].max ? d.length : raceLengthOf(body);
    const group = `${d.dialect}:${difficulty}`;
    const mine = new Set(words(body));
    const others = kept.get(group) ?? [];
    if (others.some((o) => likeness(o, mine) >= NEAR)) continue;
    others.push(mine);
    kept.set(group, others);
    keys.add(key);
    out.push({ key, source: d.source, title: normalizeTyping(d.title, d.dialect).slice(0, 120), body, language: typingLanguage(d.dialect), difficulty });
  }
  return out;
}
