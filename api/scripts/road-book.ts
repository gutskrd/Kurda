/**
 * Prints the Hevalo book from the course files for a look before it goes out, including chapters not yet online
 * (the API serves the online ones, books/routes.ts).
 *
 *   tsx scripts/road-book.ts out.pdf                    every chapter written so far
 *   tsx scripts/road-book.ts out.pdf 1 2                chapters 1 and 2
 *   tsx scripts/road-book.ts --lang de out.pdf 1        chapter 1 in the German edition
 *
 * An edition in a language whose translation is not finished prints English wherever it lacks a translation.
 */
import { writeFile } from 'node:fs/promises';
import { isLessonLang, LESSON_LANGS } from '@kurda/shared';
import { bookWording } from '../src/books/editions.js';
import { loadRoadBookSources } from '../src/books/sources.js';
import { roadBookCast, roadBookChapters } from '../src/books/road-book.js';
import { renderRoadBook } from '../src/books/pdf.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const at = args.indexOf('--lang');
  const lang = at >= 0 ? args[at + 1] : 'en';
  const [out, ...rest] = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
  if (!out || !isLessonLang(lang)) {
    console.error(`usage: tsx scripts/road-book.ts [--lang ${LESSON_LANGS.join('|')}] out.pdf [chapter …]`);
    process.exit(2);
  }
  const sources = await loadRoadBookSources();
  const wanted = rest.length > 0 ? rest.map(Number) : [...sources.docs.keys()];
  const words = bookWording(lang);
  const chapters = roadBookChapters(sources.plan, sources.docs, sources.stories, wanted, words);
  const pdf = await renderRoadBook({ chapters, people: roadBookCast(sources.plan, chapters, words), words, extras: sources.extras });
  await writeFile(out, pdf);
  console.log(`${out}: ${lang}, chapters ${chapters.map((c) => c.number).join(', ')}, ${Math.round(pdf.length / 1024)} KB`);
}

void main();
