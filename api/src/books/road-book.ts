/**
 * The Hevalo book, made from the road's own files (content/lessons/road, content/stories/road.json): each chapter's
 * opening, its lessons' tellings, words, lines and conversations, and the story it ends with. No Kurdish is written here;
 * every word and line is the course's. The lines are chosen in English, the course's own language, so every language's
 * book holds the same ones. The files change only with a deploy, so a chapter is made once for each language.
 */
import { readFileSync } from 'node:fs';
import {
  conversationLineKey,
  lessonAudioKey,
  type BookBack,
  type BookChapter,
  type BookContents,
  type BookLesson,
  type BookLine,
  type BookTalkLine,
  type LessonLang,
} from '@kurda/shared';
import { ROAD_DIR } from '../content/road-seed.js';
import { bookText } from './words.js';

interface PlanLesson {
  key: string;
  titleKu: string;
  titleEn: string;
  new: Pair[];
}
interface Plan {
  units: Array<{ number: number; titleKu: string; titleEn: string; skills: Array<{ position: number; titleKu: string; titleEn: string; grammarMd?: string; lessons: PlanLesson[] }> }>;
}
interface Exercise {
  position: number;
  type: string;
  payload: Record<string, unknown>;
}
interface UnitFile {
  units: Array<{ skills: Array<{ lessons: Array<{ key: string; exercises: Exercise[] }> }> }>;
}
interface Story {
  slug: string;
  title: string;
  body: string;
  translations?: Record<string, string>;
  glossary?: Array<{ term: string; meanings: Record<string, string> }>;
}
/** Lines picked by hand for a review step, whose own lines the lessons before it have said. */
interface Picked {
  say: string;
  read: string[];
}
interface Files {
  plan: Plan;
  exercises: Map<string, Exercise[]>;
  stories: Story[];
  /** what happens in each lesson, by its key, and in each chapter, as `u07` */
  tellings: Record<string, string>;
  picked: Record<string, Picked>;
  back: { months: Pair[]; numbers: Array<{ n: number; ku: string }>; littleWords: Pair[] };
  /** what each Kurdish line of the course means, wherever an item says so */
  meanings: Map<string, string>;
}
interface Pair {
  ku: string;
  en: string;
}

/** Lines to read aloud under a lesson's words. */
const LINES = 3;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
const rightOption = (p: Record<string, unknown>): string | null => (typeof p.correctIndex === 'number' ? str(strings(p.options)[p.correctIndex]) : null);

const paragraphsOf = (text: string): string[] => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

const json = <T>(name: string): T => JSON.parse(readFileSync(new URL(name, ROAD_DIR), 'utf8')) as T;

let files: Files | null = null;
function read(): Files {
  if (files) return files;
  const plan = json<Plan>('plan.json');
  const exercises = new Map<string, Exercise[]>();
  for (const unit of plan.units) {
    for (const skill of json<UnitFile>(`unit-${String(unit.number).padStart(2, '0')}.json`).units[0]?.skills ?? []) {
      for (const lesson of skill.lessons) exercises.set(lesson.key, [...lesson.exercises].sort((a, b) => a.position - b.position));
    }
  }
  const meanings = new Map<string, string>();
  const add = (ku: string | null, en: string | null): void => void (ku && en && !meanings.has(ku) && meanings.set(ku, en));
  for (const list of exercises.values()) {
    for (const pair of saidIn(list)) add(pair.ku, pair.en);
    for (const e of list) {
      const p = e.payload;
      if (p.ask === 'to-kurdish') add(str(strings(p.accepted)[0]), str(p.prompt));
      else if (p.ask === 'choose-kurdish') add(rightOption(p), str(p.prompt));
      else if (Array.isArray(p.lines)) for (const l of p.lines) if (isRecord(l)) add(str(l.text), str(l.en));
    }
  }
  files = {
    plan,
    exercises,
    meanings,
    stories: json<{ stories: Story[] }>('../../stories/road.json').stories,
    tellings: json('book-beats.json'),
    picked: json('book-lines.json'),
    back: json('book-extras.json'),
  };
  return files;
}

/** A lesson's Kurdish lines whose English one of its items asks for. */
function saidIn(exercises: readonly Exercise[]): Pair[] {
  const out = new Map<string, string>();
  for (const { type, payload: p } of exercises) {
    const en = type === 'multiple_choice' && p.ask === 'meaning' ? rightOption(p) : type === 'translate' && p.ask === 'to-english' ? str(strings(p.accepted)[0]) : null;
    const ku = str(p.say);
    if (ku && en && !out.has(ku)) out.set(ku, en);
  }
  return [...out].map(([ku, en]) => ({ ku, en }));
}

/** A line as it is compared with a word's card: in lower case, without what it ends on. */
const bare = (text: string): string => text.toLowerCase().trim().replace(/[\s.!?…]+$/u, '');

/** The lines a lesson gives to read aloud: whole sentences no page of the chapter has yet, those with its new words first. */
function linesOf(lesson: PlanLesson, exercises: readonly Exercise[], taken: ReadonlySet<string>, meanings: ReadonlyMap<string, string>): Pair[] {
  const picked = read().picked[lesson.key];
  if (picked) return [picked.say, ...picked.read].flatMap((ku) => (meanings.has(ku) ? [{ ku, en: meanings.get(ku)! }] : []));
  const cards = new Set(lesson.new.map((w) => bare(w.ku)));
  const spoken = exercises.flatMap((e) => (e.type === 'speaking' ? [str(e.payload.reference) ?? str(e.payload.prompt)] : []));
  const said = spoken.flatMap((ku) => (ku && meanings.has(ku) ? [{ ku, en: meanings.get(ku)! }] : []));
  const fresh = [...new Map([...said, ...saidIn(exercises)].map((l) => [l.ku, l])).values()].filter((l) => l.ku.trim().includes(' ') && !taken.has(l.ku) && !cards.has(bare(l.ku)));
  const teaches = (l: Pair): boolean => lesson.new.some((w) => l.ku.toLowerCase().includes(w.ku.toLowerCase().split(/[\s/,(]/)[0]!.replace(/[!?.…]+$/u, '')));
  return [...fresh.filter(teaches), ...fresh.filter((l) => !teaches(l))].slice(0, LINES);
}

/** The recordings a line may be under, the most fitting first; the book sends the first there is. */
type Keyed<T> = T & { keys: string[] };

interface Made {
  chapter: BookChapter;
  /** where each recording belongs, once it is known which there are */
  voices: Array<{ keys: string[]; put: (url: string) => void }>;
}

const line = <T extends BookLine>(made: Pick<Made, 'voices'>, { keys, ...l }: Keyed<T>): T => {
  const out = l as unknown as T;
  made.voices.push({ keys, put: (url) => void (out.audio = url) });
  return out;
};

function make(lang: LessonLang, number: number): Made | null {
  const { plan, exercises, stories, tellings, meanings } = read();
  const unit = plan.units.find((u) => u.number === number);
  if (!unit) return null;
  const t = (en: string): string => bookText(lang, en);
  const made: Pick<Made, 'voices'> = { voices: [] };
  const plain = (ku: string, en: string): BookLine => line(made, { ku, meaning: t(en), keys: [lessonAudioKey(ku)] });
  // a line stands once in a chapter, in its conversation if it is in one; only a review step may say it again
  const taken = new Set<string>();
  const talks = new Map<string, { title: string | null; lines: Array<Keyed<BookTalkLine>> }>();
  for (const lesson of unit.skills.flatMap((s) => s.lessons)) {
    const p = exercises.get(lesson.key)?.find((e) => e.type === 'conversation')?.payload;
    if (!p || !Array.isArray(p.lines)) continue;
    const speakers = Array.isArray(p.speakers) ? p.speakers : [];
    const lines = p.lines.flatMap((l: unknown) => {
      if (!isRecord(l) || typeof l.text !== 'string' || typeof l.speaker !== 'number') return [];
      const part: unknown = speakers[l.speaker];
      const learner = isRecord(part) && part.learner === true;
      taken.add(l.text);
      const en = str(l.en);
      return [{
        ku: l.text,
        meaning: en && t(en),
        speaker: { name: (isRecord(part) && str(part.name)) || '', character: isRecord(part) ? str(part.character) : null, learner },
        keys: [conversationLineKey(str(p.id) ?? '', l.speaker, l.text), lessonAudioKey(l.text)],
      }];
    });
    if (lines.length > 0) talks.set(lesson.key, { title: str(p.title), lines });
  }
  const lessonIn = (lesson: PlanLesson): BookLesson => {
    const own = exercises.get(lesson.key) ?? [];
    const talk = talks.get(lesson.key);
    const pictures = new Map(own.flatMap((e) => (e.payload.ask === 'picture' ? [[str(e.payload.prompt), rightOption(e.payload)] as const] : [])));
    const lines = talk ? [] : linesOf(lesson, own, taken, meanings);
    for (const l of lines) taken.add(l.ku);
    return {
      key: lesson.key,
      titleKu: lesson.titleKu,
      title: t(lesson.titleEn),
      telling: t(tellings[lesson.key] ?? ''),
      words: lesson.new.map((w) => line(made, { ku: w.ku, meaning: t(w.en), picture: pictures.get(w.ku) ?? null, keys: [lessonAudioKey(w.ku)] })),
      lines: lines.map((l) => plain(l.ku, l.en)),
      talk: talk ? { title: talk.title, lines: talk.lines.map((l) => line(made, l)) } : null,
    };
  };
  const parts = unit.skills.map((s) => ({ titleKu: s.titleKu, title: t(s.titleEn), grammarMd: t(s.grammarMd ?? ''), lessons: s.lessons.map(lessonIn) }));
  const story = stories.find((s) => s.slug.startsWith(`road-${String(number).padStart(2, '0')}-`));
  const told = paragraphsOf(story?.translations?.[lang] ?? story?.translations?.en ?? '');
  const tale = story
    ? {
        title: story.title,
        slug: story.slug,
        paragraphs: paragraphsOf(story.body).map((ku, i) => ({ ku, meaning: told[i] ?? null })),
        words: (story.glossary ?? []).map((g) => line(made, { ku: g.term, meaning: g.meanings[lang] ?? g.meanings.en ?? null, keys: [lessonAudioKey(g.term)] })),
      }
    : null;
  return { ...made, chapter: { lang, number, titleKu: unit.titleKu, title: t(unit.titleEn), opening: t(tellings[`u${String(number).padStart(2, '0')}`] ?? ''), parts, tale } };
}

/** Finds which of these recordings there are: their addresses by key. */
export type FindVoices = (keys: string[]) => Promise<ReadonlyMap<string, string>>;

/** One chapter in a language, with the recordings there are of it; null for a chapter the road does not have. */
export async function bookChapter(lang: LessonLang, number: number, find: FindVoices): Promise<BookChapter | null> {
  const made = make(lang, number);
  if (!made) return null;
  const found = await find([...new Set(made.voices.flatMap((v) => v.keys).filter(Boolean))]);
  for (const { keys, put } of made.voices) {
    const url = keys.map((k) => found.get(k)).find((u) => u !== undefined);
    if (url) put(url);
  }
  return made.chapter;
}

/** What stands behind the chapters: the months, the numbers and the little words. */
export async function bookBack(lang: LessonLang, find: FindVoices): Promise<BookBack> {
  const { back } = read();
  const found = await find([...back.months, ...back.numbers, ...back.littleWords].map((w) => lessonAudioKey(w.ku)));
  const voiced = <T extends { ku: string }>(w: T): T & { audio?: string } => {
    const audio = found.get(lessonAudioKey(w.ku));
    return audio ? { ...w, audio } : w;
  };
  const listed = (pairs: readonly Pair[]): BookLine[] => pairs.map((w) => voiced({ ku: w.ku, meaning: bookText(lang, w.en) }));
  return { lang, months: listed(back.months), numbers: back.numbers.map((w) => voiced({ n: w.n, ku: w.ku })), littleWords: listed(back.littleWords) };
}

/** What is in the book, of the chapters that are out. */
export function bookChapters(lang: LessonLang, out: ReadonlySet<number>): BookContents['chapters'] {
  return read()
    .plan.units.filter((u) => out.has(u.number))
    .map((u) => ({ number: u.number, titleKu: u.titleKu, title: bookText(lang, u.titleEn) }));
}

/** The lines picked by hand and what the lessons say each means: null for one no lesson has, which the book would leave out. */
export function handPicked(): Array<{ lesson: string; ku: string; meaning: string | null }> {
  const { picked, meanings } = read();
  return Object.entries(picked).flatMap(([lesson, p]) => [p.say, ...p.read].map((ku) => ({ lesson, ku, meaning: meanings.get(ku) ?? null })));
}

/** Every English text that is the book's own, for the check that each language has it. */
export function bookOwnTexts(): string[] {
  const { tellings, back } = read();
  return [...new Set([...Object.values(tellings), ...back.months.map((m) => m.en), ...back.littleWords.map((w) => w.en)])];
}
