/**
 * Writes the English the Hevalo book prints of its own, for its translators: every text listed with where it prints,
 * the Kurdish and names it keeps, and for a label the room it has; with the chapters' stories, which are translated in
 * their own file. A language's translations go in its book catalogue (content/lessons/road/i18n/book/<locale>.json),
 * keyed by the English exactly as listed; `tsx scripts/road-check.ts` then checks them.
 *
 *   tsx scripts/book-strings.ts out.json
 */
import { writeFile } from 'node:fs/promises';
import { NAMES_IN_SCRIPT } from '@kurda/shared';
import { bookSourceStrings, courseEnglish } from '../src/books/i18n-check.js';
import { readRoadBookSources } from '../src/books/sources.js';

const PARAGRAPH = /\n\s*\n/;

async function main(): Promise<void> {
  const [out] = process.argv.slice(2);
  if (!out) {
    console.error('usage: tsx scripts/book-strings.ts out.json');
    process.exit(2);
  }
  const sources = readRoadBookSources();
  const strings = bookSourceStrings(sources, courseEnglish(sources.docs));
  const chapters = [...sources.docs.keys()];
  const stories = sources.stories
    .map((s) => ({ s, chapter: Number(/^road-(\d{2})-/.exec(s.slug)?.[1] ?? 0) }))
    .filter(({ chapter }) => chapters.includes(chapter))
    .map(({ s, chapter }) => ({
      slug: s.slug,
      chapter,
      title: s.title,
      paragraphs: (s.translations?.en ?? '').split(PARAGRAPH).filter((p) => p.trim() !== '').length,
      glossary: (s.glossary ?? []).filter((g) => g.meanings.en).length,
      questions: (s.questions ?? []).filter((q) => q.promptEn).length,
    }));
  const file = {
    about:
      'The English the Hevalo book prints of its own, for the book in every language lessons are taught in. Everything else it says about the Kurdish is the course’s, translated in the course catalogues (api/content/lessons/road/i18n/<locale>.json); the Kurdish itself is never translated.',
    catalogue: 'api/content/lessons/road/i18n/book/<locale>.json',
    shape: { locale: '<locale>', strings: { '<the English, exactly as listed>': '<its translation>' } },
    rules: [
      'Keep the Kurdish and the names listed under “keep” letter for letter; quotation marks may be the language’s own.',
      'In Arabic and Soranî a name may be written in the language’s script instead, as “namesInScript” spells it, and set apart with ** where the English sets it apart; a name inside Kurdish stays as it is.',
      'Keep each {name} as written: it is filled in when the book is printed.',
      'Keep what stands between ** marks between ** marks: it is set in the semi-bold.',
      'Write a label as a sentence is written: the book prints it in the language’s capitals.',
      'Where the English names English (a meaning, “No English this time”, “its English beside it”), name the edition’s language.',
      '“max” is roughly how many characters fit where the text prints.',
      'A text not translated prints in English, so a catalogue can be filled a part at a time; once it has one translation, the road check holds it to the whole list.',
    ],
    namesInScript: NAMES_IN_SCRIPT,
    count: strings.length,
    strings: strings.map((s) => ({
      id: s.id,
      en: s.en,
      where: s.where,
      kind: s.kind,
      ...(s.chapter === undefined ? {} : { chapter: s.chapter }),
      ...(s.keep.length > 0 ? { keep: s.keep } : {}),
      ...(s.max === undefined ? {} : { max: s.max }),
    })),
    stories: {
      file: 'api/content/stories/road.json',
      how: 'Each chapter ends with Hamo’s story, printed in Kurmanji beside its translation paragraph by paragraph. Translate it in the story itself: translations.<locale> with as many paragraphs as translations.en, separated by a blank line; each glossary entry’s meanings.<locale>; and each question’s translations.<locale>.prompt, the question in the language, printed after the Kurdish one.',
      count: stories.length,
      list: stories,
    },
  };
  await writeFile(out, `${JSON.stringify(file, null, 2)}\n`);
  console.log(`${out}: ${strings.length} strings of the book’s own, and ${stories.length} stories`);
}

void main();
