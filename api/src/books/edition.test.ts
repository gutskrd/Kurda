/**
 * An edition in another language (wording.ts, and road-book.ts's `chaptersIn`) on a tiny catalogue: the book's own words
 * and the course's texts come from the language, a text it lacks stays English, the Kurdish never changes, every edition
 * holds the same lessons and tasks, and the drawings still go by the English.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { roadBookCast, roadBookChapters, roadBookWordList, type BookChapter } from './road-book.js';
import { loadRoadBookSources, type RoadBookSources } from './sources.js';
import { pictureForWord } from './pictures.js';
import { ENGLISH, markedSpans, markedText, textKey, wordingFor, type EditionTexts } from './wording.js';
import { LETTER } from './prose.js';

let sources: RoadBookSources;
let english: BookChapter[];

beforeAll(async () => {
  sources = await loadRoadBookSources();
  english = roadBookChapters(sources.plan, sources.docs, sources.stories, [1, 2]);
});

const map = (entries: Record<string, string>): Map<string, string> => new Map(Object.entries(entries).map(([en, t]) => [textKey(en), t]));

/** A German catalogue of a few texts: one of each kind the book reads. */
function fixture(c: BookChapter): EditionTexts {
  const lesson = c.parts[0]!.lessons[0]!;
  const word = lesson.words.find((w) => w.ku === 'sêv')!;
  const glossed = c.parts.flatMap((p) => p.lessons.flatMap((l) => l.words)).find((w) => w.ku === 'tu')!;
  return {
    course: {
      strings: map({ [c.titleEn]: 'Hallo', [lesson.titleEn]: 'Hallo!', [word.en]: 'Apfel', [c.parts[0]!.grammarMd]: '**Ez baş im.** Mir geht’s gut.' }),
      answers: new Map(),
      glossary: new Map([['tu', ['du']]]),
    },
    book: map({ [lesson.beat]: 'Hevalo führt dich zu einem blauen Tor.', Grammar: 'Grammatik', You: 'Du', 'Part {n} of {count}': 'Teil {n} von {count}', [glossed.en]: '' }),
  };
}

describe('the words of an edition', () => {
  it('takes a text from the course’s catalogue, then the book’s, and leaves one neither has in English', () => {
    const words = wordingFor('de', { course: { strings: map({ Hello: 'Hallo' }), answers: new Map([['I’m well.', ['Mir geht’s gut.']]]), glossary: new Map() }, book: map({ Grammar: 'Grammatik' }) });
    expect(words.text('Hello')).toBe('Hallo');
    expect(words.text('I’m well.')).toBe('Mir geht’s gut.');
    expect(words.text('Grammar')).toBe('Grammatik');
    expect(words.text('Not yet translated')).toBe('Not yet translated');
    // a no-break space or a decomposed letter in the English finds the same translation
    expect(wordingFor('de', { book: map({ 'His name means “O friend!”': 'Sein Name' }) }).text('His name means “O friend!”')).toBe('Sein Name');
  });

  it('fills a text’s names in, and sets a label in the language’s own capitals', () => {
    const words = wordingFor('tr', { book: map({ 'Part {n} of {count}': 'Bölüm {n} / {count}', Grammar: 'Dilbilgisi', 'In this chapter': 'Bu bölümde' }) });
    expect(words.say('part', { n: 1, count: 4 })).toBe('Bölüm 1 / 4');
    expect(words.caps('grammar')).toBe('DİLBİLGİSİ');
    expect(words.caps('inThisChapter')).toBe('BU BÖLÜMDE');
    expect(ENGLISH.caps('part', { n: 2, count: 4 })).toBe('PART 2 OF 4');
  });

  it('names options and tasks by the language’s own letters, falling back to the English ones', () => {
    const words = wordingFor('ar', { book: map({ 'a b c d e f': 'أ ب ج د هـ و' }) });
    expect([0, 1, 4].map((i) => words.letter('optionLetters', i))).toEqual(['أ', 'ب', 'هـ']);
    expect(words.letter('taskLetters', 2)).toBe('C');
  });

  it('gives a word its meaning from the course’s word list where no catalogue has its card', () => {
    const words = wordingFor('de', { course: { strings: new Map(), answers: new Map(), glossary: new Map([['te', ['dein', 'dich, dir']]]) } });
    expect(words.meaning('te', 'your (one person); you')).toBe('dein; dich, dir');
    expect(words.meaning('nû', 'new')).toBe('new');
    expect(ENGLISH.meaning('te', 'your (one person); you')).toBe('your (one person); you');
  });

  it('writes a paragraph in two faces as a marked text, and reads it back the same', () => {
    for (const spans of LETTER) expect(markedSpans(markedText(spans))).toEqual(spans.map((s) => (s.font ? { text: s.text, font: s.font } : { text: s.text })));
  });

  it('names someone as Arabic and Soranî write the name, and leaves the names in a translation as its translator wrote them', () => {
    expect([wordingFor('ar').name('Xezo'), wordingFor('ckb').name('Xezo'), wordingFor('tr').name('Xezo'), ENGLISH.name('Xezo')]).toEqual(['خيزو', 'خەزۆ', 'Xezo', 'Xezo']);
    expect(wordingFor('ar').name('Rojda')).toBe('Rojda');
    const ar = wordingFor('ar', { book: map({ 'Hamo’s story': 'حكاية حمو', 'Hevalo’s book': 'كتاب Hevalo' }) });
    expect([ar.say('hamosStory'), ar.say('bookLabel'), ar.say('letterSection')]).toEqual(['حكاية حمو', 'كتاب Hevalo', 'A letter from Hamo']);
  });

  it('is written right to left in Arabic and Soranî only', () => {
    expect(['en', 'de', 'tr', 'ar', 'ckb'].map((l) => wordingFor(l as 'en').dir)).toEqual(['ltr', 'ltr', 'ltr', 'rtl', 'rtl']);
  });
});

describe('the outline in another language', () => {
  it('translates what the course and the book have, and leaves the rest English', () => {
    const c = english[0]!;
    const words = wordingFor('de', fixture(c));
    const [de] = roadBookChapters(sources.plan, sources.docs, sources.stories, [1], words);
    const lesson = de!.parts[0]!.lessons[0]!;
    expect(de!.titleEn).toBe('Hallo');
    expect(lesson.titleEn).toBe('Hallo!');
    expect(lesson.beat).toBe('Hevalo führt dich zu einem blauen Tor.');
    expect(de!.parts[0]!.grammarMd).toBe('**Ez baş im.** Mir geht’s gut.');
    expect(lesson.words.find((w) => w.ku === 'sêv')!.en).toBe('Apfel');
    // an empty translation is none: the word list's meaning is used, and a text with neither stays English
    expect(de!.parts.flatMap((p) => p.lessons.flatMap((l) => l.words)).find((w) => w.ku === 'tu')!.en).toBe('du');
    expect(de!.parts[1]!.titleEn).toBe(c.parts[1]!.titleEn);
    expect(de!.summary).toBe(c.summary);
    // the learner is named in the language
    const talk = de!.parts.flatMap((p) => p.lessons).find((l) => l.dialogue?.lines.some((d) => d.learner))!;
    expect(talk.dialogue!.lines.find((d) => d.learner)!.who).toBe('Du');
  });

  it('holds the same Kurdish, lessons and tasks as the English, and keeps the English its drawings go by', () => {
    const c = english[0]!;
    const [de] = roadBookChapters(sources.plan, sources.docs, sources.stories, [1], wordingFor('de', fixture(c)));
    const kurdish = (x: BookChapter): unknown => ({
      title: x.titleKu,
      parts: x.parts.map((p) => [p.titleKu, p.lessons.map((l) => [l.key, l.titleKu, l.say, l.words.map((w) => w.ku), l.sentences.map((s) => s.ku), l.dialogue?.lines.map((d) => d.text)])]),
      tale: x.tale && [x.tale.title, x.tale.paragraphs, x.tale.questions.map((q) => [q.prompt, q.options, q.answer])],
      practice: [x.practice.match.map((m) => m.ku), x.practice.gaps, x.practice.replies.map((r) => [r.say, r.answer]), x.practice.toKurdish.map((t) => t.ku), x.practice.pictures, x.practice.alone.map((l) => l.ku)],
      gag: x.gag?.ku,
    });
    expect(kurdish(de!)).toEqual(kurdish(c));
    const lesson = de!.parts[0]!.lessons[0]!;
    expect(lesson.beatEn).toBe(c.parts[0]!.lessons[0]!.beat);
    for (const [w, e] of de!.parts.flatMap((p, i) => p.lessons.flatMap((l, j) => l.words.map((x, k) => [x, c.parts[i]!.lessons[j]!.words[k]!] as const)))) {
      expect(w.english).toBe(e.en);
      expect(pictureForWord(w)).toEqual(pictureForWord(e));
    }
    // and the word list is the same list of words
    expect(roadBookWordList([de!]).map((w) => w.ku)).toEqual(roadBookWordList([c]).map((w) => w.ku));
  });

  it('prints a story’s translation from the story file, paragraph by paragraph, with its words and questions', () => {
    const c = english.find((x) => x.tale && x.tale.glossary.length > 0) ?? english[1]!;
    const stories = sources.stories.map((s) =>
      s.slug.startsWith(`road-${String(c.number).padStart(2, '0')}-`)
        ? {
            ...s,
            translations: { ...s.translations, de: c.tale!.english.map((_, i) => `Absatz ${i + 1}.`).join('\n\n') },
            glossary: (s.glossary ?? []).map((g) => ({ ...g, meanings: { ...g.meanings, de: `${g.term} auf Deutsch` } })),
            questions: (s.questions ?? []).map((q, i) => ({ ...q, translations: { de: { prompt: `Frage ${i + 1}?` } } })),
          }
        : s,
    );
    const [de] = roadBookChapters(sources.plan, sources.docs, stories, [c.number], wordingFor('de'));
    expect(de!.tale!.english).toEqual(c.tale!.english.map((_, i) => `Absatz ${i + 1}.`));
    expect(de!.tale!.paragraphs).toEqual(c.tale!.paragraphs);
    expect(de!.tale!.glossary.map((g) => g.en)).toEqual(c.tale!.glossary.map((g) => `${g.term} auf Deutsch`));
    expect(de!.tale!.questions.map((q) => q.promptEn)).toEqual(c.tale!.questions.map((_, i) => `Frage ${i + 1}?`));
  });

  it('names a conversation’s speakers as Arabic and Soranî write them, and leaves its Kurmanji as it is', () => {
    const said = (lang: 'ar' | 'ckb' | 'de'): Array<[string, string]> =>
      roadBookChapters(sources.plan, sources.docs, sources.stories, [1], wordingFor(lang))[0]!.parts.flatMap((p) => p.lessons.flatMap((l) => (l.dialogue?.lines ?? []).map((d): [string, string] => [d.who, d.text])));
    const de = said('de');
    expect(new Set(de.map(([who]) => who))).toEqual(new Set(['Hamo', 'You']));
    expect(new Set(said('ar').map(([who]) => who))).toEqual(new Set(['حمو', 'You']));
    expect(new Set(said('ckb').map(([who]) => who))).toEqual(new Set(['حەمۆ', 'You']));
    for (const lang of ['ar', 'ckb'] as const) expect(said(lang).map(([, text]) => text)).toEqual(de.map(([, text]) => text));
    expect(de.map(([, text]) => text)).toContain('Hevalo sêvê dixwe.');
  });

  it('names the same people in any language, with the plan’s words on them translated where the book has them', () => {
    const people = roadBookCast(sources.plan, english);
    const nazê = people.find((p) => p.name === 'Nazê')!;
    const words = wordingFor('de', { book: map({ [nazê.en]: 'Hamos Nachbarin' }) });
    const de = roadBookChapters(sources.plan, sources.docs, sources.stories, [1, 2], words);
    const cast = roadBookCast(sources.plan, de, words);
    expect(cast.map((p) => p.name)).toEqual(people.map((p) => p.name));
    expect(cast.find((p) => p.name === 'Nazê')!.en).toBe('Hamos Nachbarin');
  });
});
