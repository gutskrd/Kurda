/**
 * The book's catalogues (i18n-check.ts): the list of the book's own English holds every text the book prints that the
 * course does not, each with what of it is Kurdish; and the check passes a catalogue that translates it all, then fails
 * in the one way each change should: a text untranslated, a Kurdish quotation or a name dropped, a mark or `{name}`
 * lost, a label too long, a text no longer printed, a story untranslated.
 */
import { describe, expect, it } from 'vitest';
import { formatProblem } from '../content/road-check.js';
import type { LessonCatalogue } from '../content/lesson-i18n.js';
import { parseBookCatalogue } from './editions.js';
import { bookSourceStrings, checkBookCatalogue, courseEnglish, keptIn, keeps, printedLength, standsAsKurdish, type BookSourceString } from './i18n-check.js';
import { roadBookChapters, type BookStory } from './road-book.js';
import { readRoadBookSources } from './sources.js';
import { BOOK_STRINGS, textKey } from './wording.js';

describe('the book’s own English', () => {
  const sources = readRoadBookSources();
  const course = courseEnglish(sources.docs);
  const list = bookSourceStrings(sources, course);
  const english = new Set(list.map((s) => s.en));

  it('lists every scene, chapter opening and paragraph of the book’s own prose, each once', () => {
    const chapters = roadBookChapters(sources.plan, sources.docs, sources.stories, [...sources.docs.keys()]);
    for (const c of chapters) {
      expect(english.has(c.summary), `${c.number}`).toBe(true);
      for (const l of c.parts.flatMap((p) => p.lessons)) expect(english.has(l.beat), l.key).toBe(true);
    }
    expect(list.filter((s) => s.kind === 'prose')).toHaveLength(12);
    expect(new Set(list.map((s) => textKey(s.en))).size).toBe(list.length);
    expect(new Set(list.map((s) => s.id)).size).toBe(list.length);
  });

  it('lists the reference page’s meanings, where the course has not translated them already', () => {
    for (const w of [...sources.extras.months, ...sources.extras.littleWords]) expect(english.has(w.en) || course.has(textKey(w.en)), w.en).toBe(true);
    expect(list.find((s) => s.en === 'too, also')).toMatchObject({ kind: 'meaning', id: 'little word jî' });
  });

  it('lists each of the book’s labels, but none of the course’s texts, which the course’s catalogues translate', () => {
    for (const s of Object.values(BOOK_STRINGS)) expect(english.has(s.en) || course.has(textKey(s.en)), s.en).toBe(true);
    for (const s of list) expect(course.has(textKey(s.en)), s.en).toBe(false);
    // the course's name is the course's, and its grammar notes and lesson titles too
    expect(english.has('The Kurmanji Road')).toBe(false);
    expect(english.has('Grammar')).toBe(true);
  });

  it('says what of each text is Kurdish or a name, and every piece kept is in its English', () => {
    const scene = list.find((s) => s.id === 'u01s1l2 scene')!;
    expect(scene.keep).toEqual(expect.arrayContaining(['Ez Hamo me', 'Na, spas']));
    expect(list.find((s) => s.id === 'alphabetAbout')!.keep).toEqual(['ê î û', 'ç', 'ş', 'x', 'q']);
    for (const s of list) for (const k of s.keep) expect(s.en, `${s.id}: ${k}`).toContain(k);
  });

  it('keeps a Kurdish word that is an English word too only where it stands in the English as Kurdish', () => {
    const keep = (id: string): string[] => list.find((s) => s.id === id)!.keep;
    // “may your road be open” is English, and a French or Spanish meaning has no “be” to keep
    expect(keep('u12s4l3 Rêya te vekirî be!')).not.toContain('be');
    expect(keep('u02s3l3 Destê te sax be!')).not.toContain('be');
    // beside the rest of its Kurdish, it is Kurdish
    expect(keep('u05s2l3 Pîroz be!')).toEqual(expect.arrayContaining(['Rojbûna', 'pîroz', 'be']));
    expect(keep('u02s1l2 in / ne')).toEqual(expect.arrayContaining(['in', 'ne']));
    const kurdish = new Set(['rojbûna', 'te', 'pîroz', 'be', 'to']);
    expect(standsAsKurdish('Safe journey! (may your road be open)', 'be', kurdish)).toBe(false);
    expect(standsAsKurdish('Congratulations! (Rojbûna te pîroz be! Happy birthday!)', 'be', kurdish)).toBe(true);
    expect(standsAsKurdish('the bi- form of “to be”', 'be', new Set(['be']))).toBe(false);
    expect(standsAsKurdish('say “pîroz be” to them', 'be', kurdish)).toBe(true);
    expect(standsAsKurdish('the ending *be*', 'be', kurdish)).toBe(true);
  });

  it('finds a kept word written with a capital, as German writes its nouns, and the rest of it exact', () => {
    expect(keeps('Das Brot aus dem Tenûr ist warm.', 'tenûr')).toBe(true);
    expect(keeps('Sie tanzen den Govend.', 'govend')).toBe(true);
    expect(keeps('Hamo geht auf die Zozan.', 'Zozan')).toBe(true);
    expect(keeps('Das Brot aus dem Tenür ist warm.', 'tenûr')).toBe(false);
    expect(keeps('Das Brot aus dem TENÛR ist warm.', 'tenûr')).toBe(false);
  });

  it('gives each label and heading room for its English', () => {
    for (const s of list) if (s.max !== undefined) expect(printedLength(s.en), s.id).toBeLessThanOrEqual(s.max);
  });

  it('tells a Kurdish quotation from an English one', () => {
    const kurdish = new Set(['ez', 'hamo', 'me', 'na', 'spas']);
    expect(keptIn('“Ez Hamo me,” says the man; “Na, spas.” means “No, thanks.”', ['Hamo'], kurdish)).toEqual(['Ez Hamo me', 'Na, spas']);
    expect(keptIn('Hamo’s apple from Sêvan', ['Hamo', 'Sêvan'], kurdish)).toEqual(['Sêvan', 'Hamo']);
    // a translation keeps a name inflected, and a single letter only as a word of its own
    expect(keeps('Hamos Apfel aus Sêvan', 'Hamo')).toBe(true);
    expect(keeps('ç ist das tsch', 'c')).toBe(false);
    expect(keeps('c ist das dsch', 'c')).toBe(true);
  });

  it('finds a name written in Arabic or Soranî script in those languages only, and a word of a longer name in it', () => {
    expect(keeps('حكاية حمو', 'Hamo', 'ar')).toBe(true);
    expect(keeps('چیرۆکی حەمۆ', 'Hamo', 'ckb')).toBe(true);
    expect(keeps('حكاية حمو', 'Hamo', 'de')).toBe(false);
    expect(keeps('حكاية حمو', 'Hamo')).toBe(false);
    expect(keeps('لای داپیرە شەمسێ', 'Dapîr', 'ckb')).toBe(true);
    // the Kurdish a text quotes is never written in script
    expect(keeps('يقول: «Ez حمو me»', 'Ez Hamo me', 'ar')).toBe(false);
  });

  it('lets Soranî, being Kurdish, write a kept Kurdish word in its own letters, and no other language', () => {
    expect(keeps('نانی گەرم لە تەنوورەکە دێتە دەرەوە.', 'tenûr', 'ckb')).toBe(true);
    expect(keeps('دەنگبێژێکی پیر', 'dengbêj', 'ckb')).toBe(true);
    expect(keeps('خبز التنوور', 'tenûr', 'ar')).toBe(false);
    expect(keeps('ژووری خوێندنەوە', 'tenûr', 'ckb')).toBe(false);
  });
});

const strings: BookSourceString[] = [
  { id: 'grammar', en: 'Grammar', where: 'a label', kind: 'page', keep: [], max: 20 },
  { id: 'part', en: 'Part {n} of {count}', where: 'a label', kind: 'page', keep: [], max: 16 },
  { id: 'letter 1', en: 'I am **Hamo**, from Sêvan.', where: 'the letter', kind: 'prose', keep: ['Hamo', 'Sêvan'] },
  { id: 'u01s1l2 scene', en: '“Ez Hamo me,” says the man.', where: 'a scene', kind: 'scene', chapter: 1, keep: ['Ez Hamo me'] },
  { id: 'Hamo', en: 'Hamo, from Kobanî', where: 'the people', kind: 'person', keep: ['Kobanî', 'Hamo'] },
];

const full = {
  locale: 'de',
  strings: {
    'Part {n} of {count}': 'Teil {n} von {count}',
    'I am **Hamo**, from Sêvan.': 'Ich bin **Hamo**, aus Sêvan.',
    '“Ez Hamo me,” says the man.': '„Ez Hamo me“, sagt der Mann.',
    'Hamo, from Kobanî': 'Hamo, aus Kobanî',
  },
};
/** "Grammar" is the course's here: its catalogue translates it, and the book takes that. */
const course: LessonCatalogue = { locale: 'de', strings: new Map([['Grammar', 'Grammatik']]), answers: new Map(), glossary: new Map() };

const story: BookStory = {
  slug: 'road-01-test',
  title: 'Sêv tune!',
  body: 'Silav!\n\nEz Hamo me.',
  translations: { en: 'Hello!\n\nI am Hamo.', de: 'Hallo!\n\nIch bin Hamo.' },
  glossary: [{ term: 'sêv', meanings: { en: 'apple', de: 'Apfel' } }],
  questions: [{ prompt: 'Hamo kî ye?', promptEn: 'Who is Hamo?', options: ['a', 'b'], correctIndex: 0, translations: { de: { prompt: 'Wer ist Hamo?' } } }],
};

const check = (catalogue: unknown, stories: BookStory[] = [story], own: LessonCatalogue = course): string[] =>
  checkBookCatalogue(parseBookCatalogue(catalogue), own, strings, stories, [1], ['Hamo', 'Sêvan', 'Kobanî']).map(formatProblem);

/** The same in Arabic, every name written in Arabic script, the one inside the Kurdish quotation as it is. */
const arabic = {
  locale: 'ar',
  strings: {
    'Part {n} of {count}': 'الجزء {n} من {count}',
    'I am **Hamo**, from Sêvan.': 'أنا **حمو**، من سيفان.',
    '“Ez Hamo me,” says the man.': 'يقول الرجل: «Ez Hamo me».',
    'Hamo, from Kobanî': 'حمو، من كوباني',
  },
};
const arabicCourse: LessonCatalogue = { ...course, locale: 'ar', strings: new Map([['Grammar', 'القواعد']]) };
const arabicStory: BookStory = {
  ...story,
  translations: { ...story.translations, ar: 'مرحبًا!\n\nأنا حمو.' },
  glossary: [{ term: 'sêv', meanings: { en: 'apple', ar: 'تفاحة' } }],
  questions: [{ ...story.questions![0]!, translations: { ar: { prompt: 'من هو حمو؟' } } }],
};

describe('checkBookCatalogue', () => {
  it('passes a catalogue with everything translated, the course’s translation counting', () => {
    expect(check(full)).toEqual([]);
  });

  it('names a text with no translation, and an empty one too', () => {
    expect(check({ ...full, strings: { ...full.strings, 'Hamo, from Kobanî': ' ' } })).toEqual(['book Hamo: de: no translation of “Hamo, from Kobanî”']);
  });

  it('names a translation that drops a Kurdish quotation or a name', () => {
    expect(check({ ...full, strings: { ...full.strings, '“Ez Hamo me,” says the man.': '„Ich bin Hamo“, sagt der Mann.' } })).toEqual([
      'book u01s1l2 scene: de: the translation drops “Ez Hamo me”, which stays as it is',
    ]);
    expect(check({ ...full, strings: { ...full.strings, 'Hamo, from Kobanî': 'Hamo, aus Kobane' } })).toEqual(['book Hamo: de: the translation drops “Kobanî”, which stays as it is']);
  });

  it('names a translation that loses its marks or its names to fill in, or runs longer than its place', () => {
    expect(check({ ...full, strings: { ...full.strings, 'I am **Hamo**, from Sêvan.': 'Ich bin Hamo, aus Sêvan.' } })).toEqual(['book letter 1: de: the translation does not set apart with ** what the English does']);
    expect(check({ ...full, strings: { ...full.strings, 'Part {n} of {count}': 'Teil {n}' } })).toEqual(['book part: de: the translation must keep {count}, {n} as written']);
    expect(check({ ...full, strings: { ...full.strings, 'Part {n} of {count}': 'Abschnitt {n} von {count}' } })).toEqual([
      'book part: de: “Abschnitt {n} von {count}” is longer than the 16 characters its place holds',
    ]);
  });

  it('lets Arabic and Soranî write a name in their script, set apart where the English sets it apart, but not inside the Kurdish', () => {
    expect(check(arabic, [arabicStory], arabicCourse)).toEqual([]);
    expect(check({ ...arabic, strings: { ...arabic.strings, 'I am **Hamo**, from Sêvan.': 'أنا **Hamo**، من **سيفان**.' } }, [arabicStory], arabicCourse)).toEqual([
      'book letter 1: ar: the translation does not set apart with ** what the English does',
    ]);
    expect(check({ ...arabic, strings: { ...arabic.strings, '“Ez Hamo me,” says the man.': 'يقول الرجل: «Ez حمو me».' } }, [arabicStory], arabicCourse)).toEqual([
      'book u01s1l2 scene: ar: the translation drops “Ez Hamo me”, which stays as it is',
    ]);
    expect(check(arabic, [{ ...arabicStory, translations: { ...arabicStory.translations, ar: 'مرحبًا!\n\nأنا كاوا.' } }], arabicCourse)).toEqual([
      'story road-01-test: ar: the story’s translation drops the name “Hamo”',
    ]);
    // German keeps its names in Latin letters
    expect(check({ ...full, strings: { ...full.strings, 'Hamo, from Kobanî': 'حمو, aus Kobanî' } })).toEqual(['book Hamo: de: the translation drops “Hamo”, which stays as it is']);
    const sorani = { locale: 'ckb', strings: { ...arabic.strings, 'I am **Hamo**, from Sêvan.': 'من **حەمۆ**م، خەڵکی سێڤان.', 'Hamo, from Kobanî': 'حەمۆ، خەڵکی کۆبانێ' } };
    const soraniStory: BookStory = {
      ...story,
      translations: { ...story.translations, ckb: 'سڵاو!\n\nمن حەمۆم.' },
      glossary: [{ term: 'sêv', meanings: { en: 'apple', ckb: 'سێو' } }],
      questions: [{ ...story.questions![0]!, translations: { ckb: { prompt: 'حەمۆ کێیە؟' } } }],
    };
    expect(check(sorani, [soraniStory], { ...arabicCourse, locale: 'ckb' })).toEqual([]);
  });

  it('names a text the book no longer prints', () => {
    expect(check({ ...full, strings: { ...full.strings, 'An old label': 'Ein altes Etikett' } })).toEqual(['book catalogue: de: “An old label” is not printed by the book: its English has changed or gone']);
  });

  it('names a chapter’s story left untranslated, cut into other paragraphs, or without its words and questions', () => {
    const bare: BookStory = { ...story, translations: { en: story.translations!.en! }, glossary: [{ term: 'sêv', meanings: { en: 'apple' } }], questions: [{ ...story.questions![0]!, translations: {} }] };
    expect(check(full, [bare])).toEqual([
      'story road-01-test: de: the story has no translation in its file',
      'story road-01-test: de: no meaning of the story’s word “sêv”',
      'story road-01-test: de: no translation of question 1, “Who is Hamo?”',
    ]);
    expect(check(full, [{ ...story, translations: { ...story.translations, de: 'Hallo! Ich bin Kawa.' } }])).toEqual([
      'story road-01-test: de: the story’s translation has 1 paragraphs, and the Kurdish 2',
      'story road-01-test: de: the story’s translation drops the name “Hamo”',
    ]);
  });

  it('reads a catalogue only as one of a language other than English', () => {
    expect(() => parseBookCatalogue({ locale: 'en', strings: {} }, 'book/en.json')).toThrow(/book\/en\.json: locale must be a lesson language other than English/);
    expect(() => parseBookCatalogue({ locale: 'de', strings: { Grammar: 3 } })).toThrow(/strings\.Grammar/);
  });
});
