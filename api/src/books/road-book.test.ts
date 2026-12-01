/**
 * The book from the road's own files: what a chapter holds lesson by lesson; that every exercise kind contributes and
 * nothing Kurdish is invented; that every scene is told in the book's words beside its drawing; the word list's Kurdish
 * order, the alphabet and the people; and a valid PDF of exactly the chapters asked for, small and quick.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dealt, givesAway, kurdishCompare, roadBookAlphabet, roadBookCast, roadBookChapters, roadBookWordList, spread, withBookBeats, type BookChapter, type BookPlan } from './road-book.js';
import { renderRoadBook } from './pdf.js';
import { T } from './page.js';
import { PANEL, tellBeat } from './pictures.js';
import { Press, TEXT } from './sheet.js';
import { BOOK_BEATS_FILE, BOOK_LINES_FILE, loadRoadBookSources } from './sources.js';

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const pagesOf = (pdf: Buffer): number => pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length ?? 0;

const ROAD = new URL('../../content/lessons/road/', import.meta.url);
/** The course's own files, as the book's lines would be found in them (JSON's own escapes undone): the plan, the unit files and the stories, and not the book's own tellings beside them. */
const COURSE = [...readdirSync(ROAD).filter((name) => name === 'plan.json' || /^unit-\d{2}\.json$/.test(name)).map((name) => new URL(name, ROAD)), new URL('../../content/stories/road.json', import.meta.url)]
  .map((f) => readFileSync(f, 'utf8').replace(/\\n/g, '\n').replace(/\\"/g, '"'))
  .join('\n');

/** The lines beside a lesson's drawing, and the most a lesson strip tells of a beat before it starts cutting it shorter (chapter.ts). */
const BEAT_LINES = 4;
const STRIP_TELLS = 240;

/** Every Kurdish line an outline would have the book print, with where it is from. */
function kurdishOf(chapters: readonly BookChapter[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const c of chapters) {
    out.push([`${c.number}`, c.titleKu]);
    if (c.gag) out.push([`${c.number} gag`, c.gag.ku]);
    for (const p of c.parts) {
      out.push([`${c.number}.${p.position}`, p.titleKu]);
      for (const l of p.lessons) {
        out.push([l.key, l.titleKu]);
        if (l.say) out.push([`${l.key} say`, l.say]);
        for (const w of l.words) out.push([`${l.key} word`, w.ku]);
        for (const s of l.sentences) out.push([`${l.key} line`, s.ku]);
        for (const d of l.dialogue?.lines ?? []) out.push([`${l.key} talk`, d.text]);
      }
    }
    for (const text of c.tale ? [c.tale.title, ...c.tale.paragraphs, ...c.tale.questions.flatMap((q) => [q.prompt, ...q.options]), ...c.tale.glossary.map((g) => g.term)] : []) out.push([`${c.number} tale`, text]);
    const pr = c.practice;
    for (const text of [...pr.match.map((m) => m.ku), ...pr.gaps.flatMap((g) => [g.text, g.answer]), ...pr.replies.flatMap((r) => [r.say, r.answer]), ...pr.toKurdish.map((t) => t.ku), ...pr.pictures.map((x) => x.ku), ...pr.alone.map((l) => l.ku)]) {
      out.push([`${c.number} practice`, text]);
    }
  }
  return out;
}

describe('the Hevalo book', () => {
  it('gathers a chapter lesson by lesson: its scene, its words, the line to say, lines to read, its conversation', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const [one] = roadBookChapters(plan, docs, stories, [1]);
    expect(one).toMatchObject({ number: 1, titleKu: 'Silav', cefr: 'A1', land: { landmark: 'gate' } });
    expect(one!.parts.map((p) => p.titleKu)).toEqual(plan.units[0]!.skills.map((s) => s.titleKu));
    expect(one!.parts[0]!.grammarMd).toContain('**Ez baş ==im==.**');
    const lessons = one!.parts[0]!.lessons;
    expect(lessons.map((l) => [l.key, l.position, l.focus])).toEqual([
      ['u01s1l1', 1, 'meet'],
      ['u01s1l2', 2, 'build'],
      ['u01s1l3', 3, 'talk'],
      ['u01s1l4', 4, 'review'],
    ]);
    const first = lessons[0]!;
    expect(first.words.map((w) => w.ku)).toEqual(plan.units[0]!.skills[0]!.lessons[0]!.new.map((w) => w.ku));
    // its scene as the book tells it, in words of its own, and not the app's longer beat
    expect(first.beat).toBe(plan.units[0]!.skills[0]!.lessons[0]!.bookBeat);
    expect(first.beat).not.toBe(plan.units[0]!.skills[0]!.lessons[0]!.beat);
    expect(first.beat).toMatch(/^Hevalo, the deer who is your guide/);
    // the lesson's "pick the picture" ties the apple to its drawing; the line to say is one of its own, with its English,
    // and not the grammar note's example, which is on the page already
    expect(first.words.find((w) => w.ku === 'sêv')).toMatchObject({ gender: 'f', pos: 'noun', picture: 'apple' });
    expect(first.say).toBe('Hevalo sêvê dixwe!');
    expect(first.sayEn).toBe('Hevalo is eating the apple!');
    // its lines to read aloud with what they mean, never the line already in its bubble
    expect(first.sentences).toEqual([{ ku: 'Ez sêvê dixwim.', en: 'I’m eating the apple.' }]);
    // a lesson with a conversation is read as that: Hamo talking with the learner, who is "You" in the book
    const talk = lessons[2]!;
    expect(talk.sentences).toEqual([]);
    expect(talk.dialogue!.lines.slice(0, 2).map((l) => [l.who, l.learner, l.text, l.en])).toEqual([
      ['Hamo', false, 'Silav!', 'Hello!'],
      ['You', true, 'Silav!', 'Hello!'],
    ]);
    expect(talk.dialogue!.title).toBe('Tu çawa yî?');
    expect(one!.tale).toMatchObject({ title: 'Sêv tune!' });
    expect(one!.tale!.paragraphs).toHaveLength(one!.tale!.english.length);
    // the story's first question, as the stories file asks it, with its right answer
    const asked = stories.find((s) => s.slug.startsWith('road-01-'))!.questions![0]!;
    const q = one!.tale!.questions[0]!;
    expect(q).toMatchObject({ prompt: asked.prompt, promptEn: asked.promptEn });
    expect(q.options[q.answer]).toBe(asked.options[asked.correctIndex]);
    // the chapter's own line about Hevalo, for the page it ends on: one the chapter has not printed already
    expect(one!.gag).toEqual({ ku: 'Hevalo birçî ye.', en: 'Hevalo is hungry.' });
  });

  it('takes something from every kind of exercise the lessons set', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const chapters = roadBookChapters(plan, docs, stories, ALL);
    expect(chapters).toHaveLength(12);
    for (const c of chapters) {
      const lessons = c.parts.flatMap((p) => p.lessons);
      expect(lessons, `chapter ${c.number}`).toHaveLength(16);
      // speaking: a line to say, with its English, in every lesson that brings new words; meaning and translation: lines to
      // read; conversation: one in every "talk" lesson, whose lines are not said again in a bubble above it
      expect(lessons.every((l) => l.beat !== '' && (l.say === null || l.sayEn !== null))).toBe(true);
      expect(lessons.filter((l) => l.focus === 'meet').every((l) => l.say !== null)).toBe(true);
      expect(lessons.filter((l) => l.dialogue && l.say).every((l) => !l.dialogue!.lines.some((d) => d.text === l.say))).toBe(true);
      // no bubble says what the chapter has printed before, nor what the lesson prints again below it
      const bubbles = lessons.flatMap((l) => (l.say ? [l.say] : []));
      expect(new Set(bubbles).size, `chapter ${c.number}`).toBe(bubbles.length);
      expect(lessons.filter((l) => l.say && l.sentences.some((x) => x.ku === l.say)).map((l) => l.key)).toEqual([]);
      expect(lessons.filter((l) => l.focus === 'talk').every((l) => l.dialogue !== null && l.dialogue.question !== null)).toBe(true);
      // a lesson works on a few lines: at most two to read, and most new lessons have two
      expect(lessons.filter((l) => !l.dialogue).every((l) => l.sentences.length <= 2)).toBe(true);
      expect(lessons.filter((l) => !l.dialogue && l.focus !== 'review' && l.sentences.length < 2).length, `chapter ${c.number}`).toBeLessThanOrEqual(3);
      // each line the book chooses is printed once in its chapter: never read aloud twice, nor read aloud as well as said in a
      // conversation; a review step's lines picked by hand go back over the part on purpose
      const picks = JSON.parse(readFileSync(BOOK_LINES_FILE, 'utf8')) as Record<string, unknown>;
      const read = lessons.filter((l) => !Object.hasOwn(picks, l.key)).flatMap((l) => l.sentences.map((x) => x.ku));
      expect(new Set(read).size, `chapter ${c.number}`).toBe(read.length);
      const said = new Set(lessons.flatMap((l) => l.dialogue?.lines.map((x) => x.text) ?? []));
      expect(read.filter((ku) => said.has(ku)), `chapter ${c.number}`).toEqual([]);
      // matching pairs, missing words, replies, translating and writing, and listening: the chapter's practice
      expect(c.practice.match, `chapter ${c.number}`).toHaveLength(8);
      expect(c.practice.replies.length).toBeLessThanOrEqual(4);
      expect(c.practice.alone.length).toBeLessThanOrEqual(3);
      expect(c.practice.gaps.every((g) => g.text.includes('___') && !g.answer.includes(' '))).toBe(true);
      if (c.gag) expect(c.gag.ku).toContain('Hevalo');
    }
    expect(chapters.filter((c) => c.gag).length).toBeGreaterThanOrEqual(8);
    // every chapter sets six gaps and four lines to put into Kurdish; each word in a gap task's box goes in one line only
    expect(chapters.map((c) => c.practice.gaps.length)).toEqual([6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6]);
    for (const c of chapters) expect(new Set(c.practice.gaps.map((g) => g.answer.toLocaleLowerCase('ku'))).size, `chapter ${c.number}`).toBe(6);
    // the hint under a gap is what the whole line means, not the missing word's meaning, which gives it away
    expect(chapters[2]!.practice.gaps.find((g) => g.answer === 'maseyê')?.cue).toBe('The bread and tea are here, on the table.');
    expect(chapters.flatMap((c) => c.practice.gaps).filter((g) => !/[.!?]$/u.test(g.cue ?? '')).map((g) => `${g.text} (${g.cue})`)).toEqual([]);
    expect(chapters.map((c) => c.practice.toKurdish.length)).toEqual([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
    // "pick the picture": the pictures to name, in the chapters that have enough of them
    expect(chapters[0]!.practice.pictures.map((p) => [p.picture, p.ku])).toEqual([['apple', 'sêv'], ['tea', 'çay'], ['water', 'av'], ['bread', 'nan'], ['milk', 'şîr'], ['house', 'mal']]);
    // practice brings back what the chapter taught, and never prints one task's answer in another
    for (const c of chapters) {
      const lines = [
        ...c.practice.gaps.map((g) => g.text.replace('___', g.answer)),
        ...c.practice.replies.flatMap((r) => [r.say, r.answer]),
        ...c.practice.toKurdish.map((t) => t.ku),
        ...c.practice.alone.map((l) => l.ku),
      ];
      expect(new Set(lines).size, `chapter ${c.number}`).toBe(lines.length);
    }
    // a line read alone, without its English, is never one an earlier chapter printed with it
    const seen = new Set<string>();
    for (const c of chapters) {
      expect(c.practice.alone.filter((l) => seen.has(l.ku)), `chapter ${c.number}`).toEqual([]);
      // and its meaning waits at the back
      for (const l of c.practice.alone) expect(l.en, l.ku).not.toBe('');
      for (const l of c.parts.flatMap((p) => p.lessons.flatMap((x) => [...x.sentences.map((s) => s.ku), ...(x.dialogue?.lines.map((d) => d.text) ?? [])]))) seen.add(l);
    }
  });

  it('prints no Kurdish of its own: every word and line is in the course files as written', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const strangers = kurdishOf(roadBookChapters(plan, docs, stories, ALL)).filter(([, text]) => !COURSE.includes(text));
    expect(strangers).toEqual([]);
    // and the few Kurdish words the pages themselves are set with are the road's own: its name, its greeting, its two places, and the lines looked up for the first and last pages
    for (const own of ['Rêya Kurmancî', 'Silav!', 'Sêvan', 'Kobanî', 'Bi xêr hatî!', 'Rêya te vekirî be!', 'Bi xêr biçî!', 'sêv', 'Tu hatî, tu kurdî fêr bûyî, tu yê vegerî, û tu yê dîsa bêyî!']) {
      expect(COURSE, own).toContain(own);
    }
  });

  it('tells every lesson’s scene in the book’s own words, whole, in the lines beside its drawing', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const own = JSON.parse(readFileSync(BOOK_BEATS_FILE, 'utf8')) as Record<string, unknown>;
    const lessons = roadBookChapters(plan, docs, stories, ALL).flatMap((c) => c.parts.flatMap((p) => p.lessons));
    expect(lessons).toHaveLength(192);
    // a telling for every lesson of the road, and for nothing else
    expect(Object.keys(own).filter((k) => !/^u\d{2}$/.test(k)).sort()).toEqual(lessons.map((l) => l.key).sort());
    // and an opening paragraph of the book's own for each chapter
    expect(Object.keys(own).filter((k) => /^u\d{2}$/.test(k))).toHaveLength(12);
    const press = new Press('beats');
    const width = TEXT.w - PANEL.w - 11;
    for (const l of lessons) {
      expect(l.beat, l.key).toBe(own[l.key]);
      // written whole, with no ellipsis and set with the book's own quotation marks
      expect(l.beat, l.key).not.toMatch(/…|\.\.\.|['"]/);
      expect(l.beat.trim(), l.key).toBe(l.beat);
      expect(l.beat, l.key).toMatch(/[.!?]”?$/);
      // and short enough that the strip prints it as it is, never cut by machine
      expect(press.para(l.beat, width, T.caption).lines.length, l.key).toBeLessThanOrEqual(BEAT_LINES);
      expect(tellBeat(l.beat, STRIP_TELLS), l.key).toBe(l.beat);
    }
  });

  it('prints a review step’s hand-picked lines as they are, each a sentence of its own lesson with its meaning', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const picks = JSON.parse(readFileSync(BOOK_LINES_FILE, 'utf8')) as Record<string, { say: string; read: string[] }>;
    expect(Object.keys(picks).length).toBeGreaterThan(40);
    const lessons = roadBookChapters(plan, docs, stories, ALL).flatMap((c) => c.parts.flatMap((p) => p.lessons));
    /** Every text of a lesson's exercises, however deep in an item it is. */
    const textsOf = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(textsOf) : v && typeof v === 'object' ? Object.values(v).flatMap(textsOf) : []);
    const words = (t: string): number => t.trim().split(/\s+/).length;
    for (const [key, pick] of Object.entries(picks)) {
      const files = docs.get(Number(key.slice(1, 3)))!.units[0]!.skills.flatMap((s) => s.lessons);
      const own = new Set(textsOf(files.find((l) => l.key === key)?.exercises));
      const lesson = lessons.find((l) => l.key === key);
      expect(lesson, key).toBeDefined();
      expect(pick.read.length, key).toBeLessThanOrEqual(2);
      for (const line of [pick.say, ...pick.read]) {
        expect(own.has(line), `${key}: ${line}`).toBe(true);
        expect(words(line), `${key}: ${line}`).toBeGreaterThan(1);
      }
      expect(pick.read, key).not.toContain(pick.say);
      // printed as picked, with the course's meaning of each, and nothing put in their place
      expect(lesson!.say, key).toBe(pick.say);
      expect(lesson!.sayEn, key).toBeTruthy();
      expect(lesson!.sentences.map((s) => s.ku), key).toEqual(pick.read);
      for (const s of lesson!.sentences) expect(s.en, `${key}: ${s.ku}`).toBeTruthy();
    }
    // and where the book picks a lesson's lines itself, it never reads a word on its own as a sentence
    for (const l of lessons) for (const s of l.sentences) expect(words(s.ku), `${l.key}: ${s.ku}`).toBeGreaterThan(1);
  });

  it('quotes no Kurdish in its tellings that the course does not have', () => {
    const own = Object.entries(JSON.parse(readFileSync(BOOK_BEATS_FILE, 'utf8')) as Record<string, string>);
    // what a telling quotes is a line the lessons teach or words of the plan's own beat; a word with a Kurdish letter is the course's too
    const quoted = own.flatMap(([key, text]) => [...text.matchAll(/“([^”]+)”/g)].map((m) => [key, m[1]!.replace(/[,.]$/, '')] as const));
    expect(quoted.length).toBeGreaterThan(40);
    expect(quoted.filter(([, q]) => !COURSE.includes(q))).toEqual([]);
    const words = own.flatMap(([key, text]) => (text.match(/[\p{L}-]*[çêîşûÇÊÎŞÛ][\p{L}-]*/gu) ?? []).map((w) => [key, w] as const));
    expect(words.filter(([, w]) => !COURSE.includes(w))).toEqual([]);
  });

  it('sets the book’s own telling beside the plan’s beat, and leaves the plan as it was', () => {
    const lesson = (key: string, beat: string): BookPlan['units'][number]['skills'][number]['lessons'][number] => ({ key, titleKu: key, titleEn: key, focus: 'meet', beat, new: [] });
    const plan: BookPlan = {
      units: [{ number: 1, cefr: 'A1', titleKu: 'Silav', titleEn: 'Hello', story: '', skills: [{ position: 1, titleKu: 'Silav', titleEn: 'Hello', lessons: [lesson('a', 'The app’s long beat.'), lesson('b', 'Another beat.')] }] }],
    };
    const told = withBookBeats(plan, { a: 'The book’s own.', b: '  ', nobody: 'A key that names no lesson.' });
    expect(told.units[0]!.skills[0]!.lessons.map((l) => [l.key, l.bookBeat])).toEqual([
      ['a', 'The book’s own.'],
      ['b', undefined],
    ]);
    expect(plan.units[0]!.skills[0]!.lessons[0]).not.toHaveProperty('bookBeat');
    // the book prints its own telling where it has one, and the plan's beat where it has none
    const docs = new Map([[1, { units: [{ position: 1, skills: [{ position: 1, lessons: [] }] }] }]]);
    const [one] = roadBookChapters(told, docs, [], [1]);
    expect(one!.parts[0]!.lessons.map((l) => l.beat)).toEqual(['The book’s own.', 'Another beat.']);
  });

  it('deals a question’s options once, so the answers at the back are not all the first', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    expect(dealt(['right', 'wrong', 'worse'], 0, 'a')).toEqual(dealt(['right', 'wrong', 'worse'], 0, 'a'));
    for (const by of ['a', 'b', 'c', 'roadu01s1l3a|Why?']) {
      const hand = dealt(['right', 'wrong', 'worse'], 0, by);
      expect(hand.options[hand.answer]).toBe('right');
      expect([...hand.options].sort()).toEqual(['right', 'worse', 'wrong']);
    }
    // in the files the right answer to a conversation's question is always the first
    const questions = roadBookChapters(plan, docs, stories, ALL).flatMap((c) => c.parts.flatMap((p) => p.lessons.flatMap((l) => (l.dialogue?.question ? [{ key: l.key, ...l.dialogue.question }] : []))));
    expect(questions).toHaveLength(54);
    const first = docs.get(1)!.units[0]!.skills[0]!.lessons[2]!.exercises.find((e) => e.type === 'conversation')!.payload as { options: string[]; correctIndex: number };
    expect(questions[0]!.options[questions[0]!.answer]).toBe(first.options[first.correctIndex]);
    const places = new Set(questions.map((q) => q.answer));
    expect(places.size).toBeGreaterThan(1);
    expect(questions.filter((q) => q.answer === 0).length).toBeLessThan(questions.length * 0.6);
  });

  it('spreads a choice fairly through a list, the same every time', () => {
    expect(spread([1, 2, 3], 5)).toEqual([1, 2, 3]);
    expect(spread([1, 2, 3, 4, 5, 6, 7, 8, 9], 3)).toEqual([1, 4, 7]);
    expect(spread([1, 2, 3], 0)).toEqual([]);
  });

  it('lists a phrase by its first word, as a dictionary does', () => {
    expect(['bizin', 'bi lez', 'bira', 'Bi xêr hatî!'].sort(kurdishCompare)).toEqual(['bi lez', 'Bi xêr hatî!', 'bira', 'bizin']);
    expect(['Ez … vedixwim.', 'ez', 'e / ye', 'eşkere'].sort(kurdishCompare)).toEqual(['e / ye', 'eşkere', 'ez', 'Ez … vedixwim.']);
  });

  it('lists a word met twice once, the first time, but keeps two words that only look alike', () => {
    const word = (ku: string, en: string): unknown => ({ ku, en, gender: null, pos: null, picture: null });
    const list = roadBookWordList([
      { parts: [{ lessons: [{ words: [word('Were!', 'Come! (to one person)'), word('wî', 'his; him'), word('na', 'no')] }] }], number: 1 },
      { parts: [{ lessons: [{ words: [word('were / werin', 'come!'), word('wî / wê / wan (ew)', 'that, those'), word('na-', 'not (the negative present)')] }] }], number: 6 },
    ] as never);
    expect(list.map((w) => [w.ku, w.chapter])).toEqual([
      ['na', 1],
      ['na-', 6],
      ['Were!', 1],
      ['wî', 1],
      ['wî / wê / wan (ew)', 6],
    ]);
  });

  it('joins no word to a meaning spelt nearly the same, and reads aloud no line that is already a word card', async () => {
    expect(givesAway({ ku: 'doktor', en: 'doctor' })).toBe(true);
    expect(givesAway({ ku: 'plan', en: 'plan' })).toBe(true);
    expect(givesAway({ ku: 'trên', en: 'train' })).toBe(true);
    expect(givesAway({ ku: 'bername', en: 'programme, plan' })).toBe(false);
    // too short to judge by: ez is not I
    expect(givesAway({ ku: 'ez', en: 'I' })).toBe(false);
    const { plan, docs, stories } = await loadRoadBookSources();
    const chapters = roadBookChapters(plan, docs, stories, ALL);
    for (const c of chapters) {
      for (const m of c.practice.match) expect(givesAway(m), `${c.number}: ${m.ku}`).toBe(false);
      for (const l of c.parts.flatMap((p) => p.lessons)) {
        const cards = new Set(l.words.map((w) => w.ku.toLowerCase().replace(/[.!?…\s]+$/u, '')));
        for (const s of l.sentences) expect(cards.has(s.ku.toLowerCase().replace(/[.!?…\s]+$/u, '')), `${l.key}: ${s.ku}`).toBe(false);
      }
    }
  });

  it('lists every word once, in the Kurdish alphabet’s order', () => {
    expect(['ç', 'c', 'ê', 'e', 'z', 'a'].sort(kurdishCompare)).toEqual(['a', 'c', 'ç', 'e', 'ê', 'z']);
    const word = (ku: string, en: string): unknown => ({ ku, en, gender: 'f', pos: 'noun', picture: null });
    const list = roadBookWordList([
      { parts: [{ lessons: [{ words: [word('çay', 'tea'), word('cîran', 'neighbour')] }] }], number: 1 },
      { parts: [{ lessons: [{ words: [word('Çay', 'tea again')] }, { words: [word('av', 'water')] }] }], number: 2 },
    ] as never);
    expect(list.map((w) => [w.ku, w.chapter])).toEqual([
      ['av', 2],
      ['cîran', 1],
      ['çay', 1],
    ]);
  });

  it('shows each letter in a word the chapters teach, a pictured one first, and no word twice where it can help it', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const pictured = (w: { picture: string | null }): boolean => w.picture !== null;
    const one = roadBookAlphabet(roadBookChapters(plan, docs, stories, [1]), pictured);
    expect(one).toHaveLength(31);
    const taught = new Set(plan.units[0]!.skills.flatMap((s) => s.lessons.flatMap((l) => l.new.map((w) => w.ku))));
    for (const l of one) {
      if (!l.word) continue;
      // only words of the chapters asked for, and the letter is where the book will mark it
      expect(taught.has(l.word.ku), l.id).toBe(true);
      expect(l.word.ku.toLowerCase().slice(l.at, l.at + l.id.length)).toBe(l.id);
    }
    const by = new Map(one.map((l) => [l.id, l.word?.ku ?? null]));
    // "s" has silav before sêv, but the apple has a picture; "c" begins no word of chapter 1 and is in none
    expect(by.get('s')).toBe('sêv');
    expect(by.get('a')).toBe('av');
    expect(by.get('c')).toBeNull();
    // a letter no word begins with is shown inside one: the apple is s's already, so ê takes another word, and so does v
    expect(by.get('ê')).toBe('erê');
    expect(by.get('v')).toBe('ev');
    // and only where every word with the letter is taken does one show two letters
    expect(by.get('z')).toBe('ez');
    const all = roadBookAlphabet(roadBookChapters(plan, docs, stories, ALL), pictured);
    expect(all.every((l) => l.word !== null)).toBe(true);
    expect(new Set(all.map((l) => l.word!.ku)).size).toBe(31);
  });

  it('names the people of the chapters asked for, and nobody from further up the road', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const cast = (chapters: number[]): string[] => roadBookCast(plan, roadBookChapters(plan, docs, stories, chapters)).map((p) => p.name);
    expect(cast([1])).toEqual(['Hamo', 'Hevalo']);
    expect(cast([1, 2])).toEqual(expect.arrayContaining(['Nazê', 'Baran', 'Hêvî', 'Şemsê', 'Bozo', 'Şêro']));
    expect(cast([1, 2])).not.toContain('Zerê');
    const all = cast(ALL);
    expect(all).toEqual(expect.arrayContaining(['Xezo', 'Mîrza', 'Azad', 'Bişar', 'Zerê']));
    // places are not people
    expect(all).not.toContain('Kobanî');
  });

  it('prints a PDF of the chapters asked for, and only those', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const chapters = roadBookChapters(plan, docs, stories, [3]);
    const pdf = await renderRoadBook({ chapters, people: roadBookCast(plan, chapters) });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    // the pages before the chapters, one chapter of thirteen or so pages, the answers and the word list
    expect(pagesOf(pdf)).toBeGreaterThan(20);
    expect(pagesOf(pdf)).toBeLessThan(34);
    expect(pdf.length).toBeLessThan(1_500_000);
    expect(pdf.toString('latin1')).toMatch(/\/Title \d+ 0 R/);
  }, 30_000);

  it('prints the whole road in under 250 pages, small enough to send and quick to make', async () => {
    const { plan, docs, stories } = await loadRoadBookSources();
    const chapters = roadBookChapters(plan, docs, stories, ALL);
    const started = performance.now();
    const pdf = await renderRoadBook({ chapters, people: roadBookCast(plan, chapters) });
    const took = performance.now() - started;
    expect(pagesOf(pdf)).toBeGreaterThan(150);
    // type large enough for a child to read at arm's length costs some thirty pages over the smaller type's 213
    expect(pagesOf(pdf)).toBeLessThan(250);
    expect(pdf.length).toBeLessThan(8_000_000);
    // a few seconds on a server; the limit is loose because test machines are not
    expect(took).toBeLessThan(30_000);
  }, 60_000);
});
