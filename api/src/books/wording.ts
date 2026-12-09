/**
 * The language a book is printed in: Kurdish stays Kurmanji in Latin script in every edition, and everything said about
 * it comes from the edition's language. A course text (a title, a grammar note, a word's or a line's meaning) is the
 * course's own translation (content/lessons/road/i18n/<locale>.json); everything else the book says is its own and comes
 * from the book's catalogue (i18n/book/<locale>.json). Both are keyed by the exact English, and a text neither has is
 * printed in English, so a book whose translation is not finished still prints whole. A name the press sets as a label
 * of its own (a speaker, a person on the people pages) is written as the language writes it: in Arabic and Soranî script.
 *
 * The book's own words are listed here by name (`BOOK_STRINGS`), each with where it prints and how much room it has, so
 * the translators' source list and the check read them from one place. Pure: the catalogues are read elsewhere.
 */
import { lessonLangDir, nameIn, type LessonLang } from '@kurda/shared';
import type { FontKey, Span } from './sheet.js';

/** One of the book's own texts: its English, where it prints, and for a label or a heading roughly how many characters fit. */
export interface BookString {
  en: string;
  where: string;
  max?: number;
  /** Kurdish the text quotes, which every translation keeps letter for letter */
  kurdish?: readonly string[];
}

/**
 * Every text the pages around the course's words print, by name. A text with `{name}` has that filled in when it is
 * printed; a text with `**…**` sets what is between the marks in the semi-bold, as Kurdish or a name. Labels are written
 * here as a sentence is and printed in the language's capitals.
 */
export const BOOK_STRINGS = {
  // the cover, the file and the last page
  bookLabel: { en: 'Hevalo’s book', where: 'cover, a small capitals label over the title; also the PDF file’s title', max: 24 },
  subtitle: { en: 'The Kurmanji Path', where: 'cover, under the Kurdish title Rêya Kurmancî, in large italics', max: 26 },
  coverAbout: { en: 'Every lesson of the path with Hamo, Xezo and Hevalo, in words and pictures.', where: 'cover, a short paragraph under the title, at most four short lines', max: 110 },
  coverChapter: { en: 'Chapter {n} · {title}', where: 'cover, a pill at the foot for a book of one chapter: {n} its number, {title} its Kurdish name', max: 40 },
  coverChapters: { en: 'Chapters {from} to {to}', where: 'cover, a pill at the foot for a book of several chapters', max: 30 },
  subject: { en: 'Learning Kurmancî', where: 'the PDF file’s subject, not printed', kurdish: ['Kurmancî'] },
  lastAbout: {
    en: 'Rêya Kurmancî, the Kurmanji Path: every word, line and story as the lessons have them, with Hamo’s voice in the app at {site}. The drawings were made for the Hevalo app and for this book.',
    where: 'last page, a centred paragraph; {site} is the app’s address',
    kurdish: ['Rêya Kurmancî'],
  },
  lastFonts: { en: 'Set in Fraunces and Literata, both under the SIL Open Font Licence.', where: 'last page, after the paragraph above, in every edition but Arabic and Soranî' },
  lastFontsArabic: {
    en: 'Set in Fraunces, Literata and Scheherazade New, all under the SIL Open Font Licence.',
    where: 'last page, after the paragraph above, in the Arabic and Soranî editions',
  },
  lastGrowing: { en: 'New chapters arrive in the book as they go online.', where: 'last page, after the paragraph above, while the book has fewer than twelve chapters' },
  lastApples: { en: 'No apples were left over in the making of this book.', where: 'last page, a joke line under three apple cores', max: 70 },

  // Hamo's letter and how to read the book
  letterSection: { en: 'A letter from Hamo', where: 'running head of the letter page (not shown on it), and its name in the export', max: 30 },
  hello: { en: 'Hello!', where: 'letter page, the large greeting, only in a book that does not teach Silav! yet', max: 14 },
  welcome: { en: 'Welcome!', where: 'letter page, small italics after the Kurdish greeting Bi xêr hatî!', max: 24 },
  howTo: { en: 'How to read this book', where: 'letter page, small capitals label over the five notes below', max: 36 },
  howScene: { en: 'Every lesson opens with its little scene. Read it first: it tells you where you are and who is up to what.', where: 'letter page, a note beside a drawing of Hevalo' },
  howBubble: {
    en: 'The line in the speech bubble is the one to say out loud, with its meaning under it. In the app Hamo says it first; say it after him until it comes out by itself.',
    where: 'letter page, a note beside a drawn speech bubble',
  },
  howWords: {
    en: 'New words come with a picture where there is one. A small m or f marks a masculine or a feminine noun, and m/f one that can be either: it changes the endings.',
    where: 'letter page, a note beside the m and f marks; use the edition’s own marks (see genderM, genderF, genderMF)',
  },
  howPairs: { en: 'Kurdish comes first, and its English beside it or under it. Cover the English with your hand and see how far you get.', where: 'letter page, a note; “English” means the edition’s language' },
  howEnd: { en: 'Each chapter ends with a story, pencil practice, and a stamp for your passport. The answers wait at the back.', where: 'letter page, a note beside a drawn notebook' },

  // the contents and the pages before the chapters
  contentsSection: { en: 'Contents', where: 'running head of the contents page (not shown on it)', max: 30 },
  contents: { en: 'What is in the book', where: 'contents page, its large heading', max: 28 },
  passport: { en: 'The passport of the path', where: 'contents entry and the large heading of the passport page', max: 28 },
  passportAbout: {
    en: 'Letters in Sêvan travel by bird, and every chapter of the path has a stamp of its own. Finish a chapter, then come back here and stamp it: draw the postmark in the ring and write the date under it. Colour it in, if you like. Twelve stamps, and the path is yours.',
    where: 'passport page, the paragraph under its heading',
    kurdish: ['Sêvan'],
  },
  passportPage: { en: 'page {page}', where: 'passport page, small under each stamp: the page its chapter opens on', max: 12 },
  passportLater: { en: 'further along the path', where: 'passport page, small under the stamp of a chapter the book does not have yet', max: 22 },
  alphabet: { en: 'The alphabet', where: 'contents entry and the large heading of the alphabet pages', max: 24 },
  alphabetAbout: {
    en: 'Kurmanji is written as it is said: one letter, one sound, nearly always. The letters with a hat are long, **ê î û**; **ç** and **ş** are English ch and sh; **x** is the ch of Scottish loch, and **q** is a k made deep in the throat. Each letter is shown in a word of this book.',
    where: 'alphabet page, the paragraph under its heading; the Kurdish letters between ** are kept and set in the semi-bold; compare the sounds with the edition’s own language',
  },
  asIn: { en: 'as in', where: 'alphabet, before a word of the reader’s language that has the letter’s sound: “as in [f]ather”', max: 10 },
  alphabetAside: {
    en: 'Two letters to watch: c is the j of jam, and j is the s of measure.',
    where: 'alphabet, a note beside Hevalo after the last letter; keep the Kurdish letters c and j, and compare them with the edition’s own language',
    kurdish: ['c', 'j'],
  },
  people: { en: 'The people of the path', where: 'contents entry and the large heading of the people pages', max: 28 },
  alongTheWay: { en: 'And along the way', where: 'people pages, small capitals label over everyone besides the three friends', max: 30 },

  // a chapter
  inThisChapter: { en: 'In this chapter', where: 'chapter opening page, small capitals label over the list of its parts', max: 36 },
  hamosStory: { en: 'Hamo’s story', where: 'the story at a chapter’s end: its label (in capitals), its running head, its line in the chapter’s list and in the answers', max: 24 },
  part: { en: 'Part {n} of {count}', where: 'small capitals at the right of each part’s band', max: 16 },
  grammar: { en: 'Grammar', where: 'small capitals label over each part’s grammar note', max: 20 },
  meet: { en: 'Meet', where: 'small capitals at the right of a lesson’s title: a lesson that brings in new words', max: 10 },
  build: { en: 'Build', where: 'small capitals at the right of a lesson’s title: a lesson that builds sentences', max: 10 },
  talk: { en: 'Talk', where: 'small capitals at the right of a lesson’s title: a lesson that is a conversation', max: 10 },
  review: { en: 'Review', where: 'small capitals at the right of a lesson’s title: a lesson that goes over the part', max: 10 },
  genderM: { en: 'm', where: 'the small mark beside a masculine noun, and in the word list', max: 2 },
  genderF: { en: 'f', where: 'the small mark beside a feminine noun, and in the word list', max: 2 },
  genderMF: { en: 'm/f', where: 'the small mark beside a noun that can be either', max: 5 },
  conversation: { en: 'Conversation', where: 'small capitals label over a lesson’s conversation', max: 20 },
  you: { en: 'You', where: 'small capitals naming the learner’s lines in a conversation, and over the line to write an answer on', max: 6 },
  question: { en: '?', where: 'the mark in a small round before a conversation’s question', max: 1 },
  optionLetters: { en: 'a b c d e f', where: 'the letters a question’s options are named by, in order, a space between each', max: 17 },
  taskLetters: { en: 'A B C D E F', where: 'the letters a chapter’s practice tasks are named by, in order, a space between each', max: 17 },
  words: { en: 'Words', where: 'small capitals label before the story’s word list', max: 14 },
  storyQuestions: { en: 'Questions about the story', where: 'small capitals label over the story’s questions', max: 40 },
  pencil: { en: 'With a pencil', where: 'the large heading of a chapter’s practice, and its running head', max: 22 },
  answersBack: { en: 'The answers are at the back.', where: 'practice band, under its heading, in a book without answer pages', max: 60 },
  answersOn: { en: 'Try these without looking back. The answers are on page {page}.', where: 'practice band, under its heading', max: 75 },
  joinUp: { en: 'Join them up', where: 'practice, a task’s heading, followed on its line by the hint below', max: 26 },
  joinUpHint: { en: 'draw a line from each word to its meaning', where: 'practice, the hint after “Join them up”', max: 50 },
  fillGap: { en: 'Fill the gap', where: 'practice, a task’s heading', max: 26 },
  fillGapHint: { en: 'each word in the box goes in one line', where: 'practice, the hint after “Fill the gap”', max: 50 },
  whatSay: { en: 'What do you say?', where: 'practice, a task’s heading', max: 26 },
  whatSayHint: { en: 'Hamo speaks; write your answer', where: 'practice, the hint after “What do you say?”', max: 50 },
  intoKurdish: { en: 'Put it into Kurdish', where: 'practice, a task’s heading', max: 26 },
  intoKurdishHint: { en: 'write it, then say it', where: 'practice, the hint after “Put it into Kurdish”', max: 50 },
  namePictures: { en: 'Name the pictures', where: 'practice, a task’s heading', max: 26 },
  namePicturesHint: { en: 'write the Kurdish word under each', where: 'practice, the hint after “Name the pictures”', max: 50 },
  noEnglish: { en: 'No English this time', where: 'practice, a task’s heading: lines to read with no meaning beside them; name the edition’s language', max: 26 },
  noEnglishHint: { en: 'read each one aloud and work out what it means', where: 'practice, the hint after “No English this time”', max: 50 },
  chapterYours: { en: 'Chapter {n} is yours', where: 'small capitals over the cancelled stamp at a chapter’s end', max: 36 },
  stampItOn: { en: 'Stamp it in your passport on page {page}.', where: 'a chapter’s end, beside its stamp', max: 70 },
  stampIt: { en: 'Stamp it in your passport.', where: 'a chapter’s end, beside its stamp, when the passport has no page number', max: 60 },
  inPictures: { en: 'Chapter {n} in pictures', where: 'small capitals over the row of the chapter’s pictures on its last page', max: 32 },
  inPicturesHint: { en: 'cover the words, then name them', where: 'after the label above, small italics on its line', max: 40 },

  // the end of the road, after its last chapter
  closing: {
    en: 'You have walked the whole path, and the blue gate in Sêvan stays open for you.',
    where: 'the closing page after the last chapter, under Hevalo’s last words and what they mean',
    max: 110,
  },

  // the answers, the word list and the author
  answers: { en: 'Answers', where: 'contents entry, the heading of the answer pages and their running head', max: 24 },
  answersFirst: { en: 'Try every task in a chapter before you check it here.', where: 'answers, a line under the heading', max: 80 },
  answersKey: { en: 'The conversation questions are listed by part and step: 2.3 is part 2, step 3.', where: 'answers, a line under the one above; keep 2.3', max: 90 },
  answersTalks: { en: 'Conversations', where: 'answers, small capitals naming a chapter’s row of conversation answers', max: 20 },
  answersJoin: { en: 'Join them up', where: 'answers, small capitals naming the row for the task “Join them up”', max: 20 },
  answersGaps: { en: 'Fill the gap', where: 'answers, small capitals naming the row for “Fill the gap”', max: 20 },
  answersSay: { en: 'What you might say', where: 'answers, small capitals naming the row for “What do you say?”', max: 20 },
  answersInto: { en: 'Into Kurdish', where: 'answers, small capitals naming the row for “Put it into Kurdish”', max: 20 },
  answersPictures: { en: 'The pictures', where: 'answers, small capitals naming the row for “Name the pictures”', max: 20 },
  answersAlone: { en: 'No English', where: 'answers, small capitals naming the row for “No English this time”: what each of its lines means', max: 20 },
  answersExample: {
    en: 'for example',
    where: 'answers, small italics opening the row of “What you might say”: its answers are examples, and others are right too',
    max: 20,
  },
  reference: { en: 'Numbers, months and little words', where: 'contents entry, the large heading of the page before the word list, and its running head', max: 34 },
  numbers: { en: 'Numbers', where: 'the reference page before the word list, small capitals over the table of numbers', max: 24 },
  numbersAbout: {
    en: 'Past twenty, the tens and the ones are joined with **û** (and): 21 is **bîst û yek**.',
    where: 'the reference page before the word list, a line under the table of numbers; the Kurdish between ** is kept and set in the semi-bold',
    max: 100,
  },
  months: { en: 'The months', where: 'the reference page before the word list, small capitals over the twelve months', max: 24 },
  littleWords: { en: 'Little words', where: 'the reference page before the word list, small capitals over a box of small words', max: 24 },
  littleWordsAbout: {
    en: 'They hold a sentence together, and you meet them on every page.',
    where: 'the reference page before the word list, a line in the little words box, under its label',
    max: 80,
  },
  monthsOn: { en: 'All twelve months are on page {page}.', where: 'chapter 5, a small line after the lesson that teaches the first months', max: 50 },
  wordList: { en: 'The word list', where: 'contents entry and the running head of the word list', max: 28 },
  wordListTitle: { en: 'Every word of the path', where: 'the large heading of the word list', max: 28 },
  wordListAbout: {
    en: 'In the order of the Kurdish alphabet, each with the chapter it is first met in. m and f mark masculine and feminine nouns.',
    where: 'word list, two short lines under its heading; use the edition’s own gender marks',
    max: 150,
  },
  wordCount: { en: '{count} words.', where: 'under the word list, beside Hevalo asleep', max: 20 },
  favourite: { en: 'His favourite is still {word}.', where: 'after the count above: {word} is the Kurdish for apple', max: 50 },
  author: { en: 'About the author', where: 'contents entry, the heading of the author’s page and its running head', max: 24 },
} as const satisfies Record<string, BookString>;

export type BookStringName = keyof typeof BOOK_STRINGS;

/** What the book's own texts and the course's texts are in one language: translations by their exact English. */
export interface EditionTexts {
  /** the course's translations of its own English (`strings`, and a to-English item's first answer by its English) */
  course?: { strings: ReadonlyMap<string, string>; answers: ReadonlyMap<string, readonly string[]>; glossary: ReadonlyMap<string, readonly string[]> };
  /** the book's catalogue */
  book?: ReadonlyMap<string, string>;
  /** how a word form is looked up in the course's word list */
  glossaryKey?: (form: string) => string;
}

/** A key as texts are matched by: composed letters, and a no-break space read as a space. */
export const textKey = (text: string): string => text.normalize('NFC').replace(/ /g, ' ');

/** The edition's language and its words: what the outline and the pages are translated with. */
export interface Wording {
  readonly lang: LessonLang;
  readonly dir: 'ltr' | 'rtl';
  /** a text of the course's or of the book's own, by its English: its translation, else the English */
  text(en: string): string;
  /** a name as a label in the language: in Arabic and Soranî in their script, elsewhere as Kurmanji writes it */
  name(name: string): string;
  /** a word's meaning: as `text`, else the course's word list for its Kurdish form, else the English */
  meaning(ku: string, en: string): string;
  /** one of the book's own texts, its `{names}` filled in */
  say(name: BookStringName, values?: Readonly<Record<string, string | number>>): string;
  /** the same in the language's capitals, as a label is set */
  caps(name: BookStringName, values?: Readonly<Record<string, string | number>>): string;
  /** text in the language's capitals */
  upper(text: string): string;
  /** the letters `optionLetters` or `taskLetters` gives, by place */
  letter(name: 'optionLetters' | 'taskLetters', index: number): string;
}

/** A text with each `{name}` replaced by its value; a name with no value is left as it is. */
export function fill(text: string, values: Readonly<Record<string, string | number>> = {}): string {
  return text.replace(/\{(\w+)\}/g, (all, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : all));
}

/** The words of one edition, from what its language has translated. */
export function wordingFor(lang: LessonLang, texts: EditionTexts = {}): Wording {
  const found = (value: string | undefined): string | null => (value !== undefined && value.trim() !== '' ? value : null);
  const text = (en: string): string => {
    if (lang === 'en' || en.trim() === '') return en;
    const key = textKey(en);
    return found(texts.course?.strings.get(key)) ?? found(texts.course?.answers.get(key)?.[0]) ?? found(texts.book?.get(key)) ?? en;
  };
  const say = (name: BookStringName, values?: Readonly<Record<string, string | number>>): string => fill(text(BOOK_STRINGS[name].en), values);
  const upper = (s: string): string => s.toLocaleUpperCase(lang);
  return {
    lang,
    dir: lessonLangDir(lang),
    text,
    name: (name) => nameIn(name, lang),
    meaning: (ku, en) => {
      const own = text(en);
      if (own !== en || lang === 'en') return own;
      const listed = texts.course?.glossary.get(texts.glossaryKey ? texts.glossaryKey(ku) : ku);
      return listed && listed.length > 0 ? listed.join('; ') : en;
    },
    say,
    caps: (name, values) => upper(say(name, values)),
    upper,
    letter: (name, index) => {
      const letters = say(name).split(/\s+/).filter(Boolean);
      const english = BOOK_STRINGS[name].en.split(' ');
      return letters[index] ?? english[index] ?? '?';
    },
  };
}

/** The English edition: the book as it is written. */
export const ENGLISH: Wording = wordingFor('en');

/** A text marked with `**…**` as spans, the marked pieces in `font`. */
export function markedSpans(text: string, font: FontKey = 'semi'): Span[] {
  const spans: Span[] = [];
  text.split('**').forEach((piece, i) => {
    if (piece === '') return;
    spans.push(i % 2 === 1 ? { text: piece, font } : { text: piece });
  });
  return spans;
}

/** Spans written as a marked text: what a translator is given for a paragraph set in two faces. */
export function markedText(spans: readonly Span[]): string {
  return spans.map((s) => (s.font === 'semi' ? `**${s.text}**` : s.text)).join('');
}

/** What a marked text sets apart: the pieces between `**` marks. */
export const markedPieces = (text: string): string[] => text.split('**').filter((_, i) => i % 2 === 1);
